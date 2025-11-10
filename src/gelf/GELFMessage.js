import { gunzipSync } from 'zlib';

/**
 * GELF message parser and builder
 * GELF is a JSON-based log format standard
 */
export class GELFMessage {
  /**
   * Parse GELF message from JSON or chunked GELF
   */
  static async parse(data) {
    // Handle chunked GELF (starts with 0x1e 0x0f)
    if (Buffer.isBuffer(data) && data[0] === 0x1e && data[1] === 0x0f) {
      return this._parseChunked(data);
    }

    // Handle compressed GELF
    if (Buffer.isBuffer(data) && (data[0] === 0x1f && data[1] === 0x8b)) {
      const decompressed = gunzipSync(data);
      return JSON.parse(decompressed.toString());
    }

    // Handle plain JSON
    if (typeof data === 'string') {
      return JSON.parse(data);
    }

    if (typeof data === 'object') {
      return data;
    }

    throw new Error('Invalid GELF message format');
  }

  /**
   * Build GELF message from log entry
   */
  static build(logEntry, options = {}) {
    const {
      host = options.host || 'localhost',
      facility = options.facility || 'log-engine',
      version = '1.1'
    } = options;

    const gelf = {
      version,
      host,
      short_message: logEntry.message || logEntry.functionName || 'Log entry',
      full_message: logEntry.error?.stack || logEntry.stackTrace || '',
      timestamp: logEntry.timestamp instanceof Date 
        ? logEntry.timestamp.getTime() / 1000 
        : new Date(logEntry.timestamp).getTime() / 1000,
      level: this._mapLogLevel(logEntry.level || logEntry.levelName),
      _function_name: logEntry.functionName,
      _level_name: logEntry.levelName || 'INFO',
      _duration: logEntry.duration,
      _has_error: logEntry.error ? 'true' : 'false'
    };

    // Add error details if present
    if (logEntry.error) {
      gelf._error_message = logEntry.error.message;
      gelf._error_name = logEntry.error.name;
      gelf._error_stack = logEntry.error.stack;
    }

    // Add metadata as additional fields (prefixed with _)
    if (logEntry.metadata) {
      for (const [key, value] of Object.entries(logEntry.metadata)) {
        gelf[`_${key}`] = String(value);
      }
    }

    // Add args if present
    if (logEntry.args && logEntry.args.length > 0) {
      gelf._args = JSON.stringify(logEntry.args);
      gelf._args_count = logEntry.args.length;
    }

    // Add result if present
    if (logEntry.result !== null && logEntry.result !== undefined) {
      const resultStr = typeof logEntry.result === 'object' 
        ? JSON.stringify(logEntry.result) 
        : String(logEntry.result);
      if (resultStr.length < 1000) {
        gelf._result = resultStr;
      }
    }

    return gelf;
  }

  /**
   * Convert GELF message to log entry
   */
  static toLogEntry(gelf) {
    // Determine function name with better fallback logic
    let functionName = gelf._function_name;
    if (!functionName) {
      // Try to get from metadata
      functionName = gelf._function || gelf._method || gelf._service;
      // If still not found, use host + short_message or just host
      if (!functionName) {
        const host = gelf.host || 'unknown-host';
        const message = gelf.short_message || 'log-entry';
        // Use host as prefix if short_message is generic
        if (gelf.short_message && gelf.short_message.length < 50) {
          functionName = `${host}.${gelf.short_message.substring(0, 30)}`;
        } else {
          functionName = host;
        }
      }
    }
    
    // Extract source from GELF message
    // Priority: _source > _service > _api > host > _site
    let source = gelf._source || 
                 gelf._service || 
                 gelf._api || 
                 gelf._site ||
                 (gelf.host && gelf.host !== 'unknown-host' ? gelf.host : null) ||
                 null;
    
    const logEntry = {
      id: gelf._id || this._generateId(),
      functionName: functionName || 'unknown',
      level: this._mapGelfLevel(gelf.level),
      levelName: gelf._level_name || this._getLevelName(gelf.level),
      timestamp: new Date(gelf.timestamp * 1000),
      source: source, // Source identifier for multi-site/API tracking
      message: gelf.short_message || '',
      fullMessage: gelf.full_message || '',
      duration: gelf._duration ? parseFloat(gelf._duration) : null,
      metadata: {},
      error: null
    };

    // Extract metadata (fields starting with _)
    for (const [key, value] of Object.entries(gelf)) {
      if (key.startsWith('_') && !key.startsWith('__')) {
        const cleanKey = key.substring(1);
        if (!['id', 'function_name', 'level_name', 'duration', 'has_error', 
              'error_message', 'error_name', 'error_stack', 'args', 'args_count', 'result'].includes(cleanKey)) {
          logEntry.metadata[cleanKey] = value;
        }
      }
    }

    // Parse error if present
    if (gelf._error_message) {
      logEntry.error = {
        message: gelf._error_message,
        name: gelf._error_name || 'Error',
        stack: gelf._error_stack || ''
      };
    }

    // Parse args if present
    if (gelf._args) {
      try {
        const parsed = JSON.parse(gelf._args);
        // Ensure args is always an array
        logEntry.args = Array.isArray(parsed) ? parsed : [parsed];
      } catch (e) {
        logEntry.args = [];
      }
    } else {
      logEntry.args = [];
    }

    // Parse result if present
    if (gelf._result) {
      try {
        logEntry.result = JSON.parse(gelf._result);
      } catch (e) {
        logEntry.result = gelf._result;
      }
    }

    return logEntry;
  }

  /**
   * Map log level to GELF level (Syslog levels)
   */
  static _mapLogLevel(level) {
    if (typeof level === 'string') {
      const levelMap = {
        'DEBUG': 7,
        'INFO': 6,
        'WARN': 4,
        'ERROR': 3,
        'FATAL': 2
      };
      return levelMap[level.toUpperCase()] || 6;
    }
    
    // Numeric level mapping
    const map = { 0: 7, 1: 6, 2: 4, 3: 3, 4: 2 };
    return map[level] || 6;
  }

  /**
   * Map GELF level to internal log level
   */
  static _mapGelfLevel(gelfLevel) {
    const map = { 7: 0, 6: 1, 5: 1, 4: 2, 3: 3, 2: 2, 1: 3, 0: 3 };
    return map[gelfLevel] || 1;
  }

  /**
   * Get level name from GELF level
   */
  static _getLevelName(gelfLevel) {
    const map = { 7: 'DEBUG', 6: 'INFO', 5: 'NOTICE', 4: 'WARN', 3: 'ERROR', 2: 'CRITICAL', 1: 'ALERT', 0: 'EMERGENCY' };
    return map[gelfLevel] || 'INFO';
  }

  /**
   * Parse chunked GELF (simplified - full implementation would handle reassembly)
   */
  static _parseChunked(data) {
    // This is a simplified version - full chunked GELF requires reassembly
    throw new Error('Chunked GELF parsing not fully implemented');
  }

  /**
   * Generate ID
   */
  static _generateId() {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}

