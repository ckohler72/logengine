import axios from 'axios';
import { gzipSync } from 'zlib';
import { GELFMessage } from '../gelf/GELFMessage.js';

/**
 * Log forwarder - forward logs to other systems
 */
export class LogForwarder {
  constructor(engine, options = {}) {
    this.engine = engine;
    this.targets = options.targets || [];
    this.enabled = options.enabled !== false;
    this.batchSize = options.batchSize || 100;
    this.batchInterval = options.batchInterval || 5000; // 5 seconds
    this.batch = [];
    this.intervalId = null;
    this.stream = null; // Store stream reference for cleanup

    if (this.enabled) {
      this._setupStreaming();
    }
  }

  /**
   * Add a forwarding target
   */
  addTarget(target) {
    if (!target.url && !target.callback) {
      throw new Error('Target must have either url or callback');
    }
    this.targets.push(target);
  }

  /**
   * Remove a forwarding target
   */
  removeTarget(index) {
    this.targets.splice(index, 1);
  }

  /**
   * Setup streaming to forward logs in real-time
   */
  _setupStreaming() {
    if (!this.engine.streamManager) {
      return;
    }

    // Clean up existing stream if any
    if (this.stream) {
      this.stream.removeAllListeners();
      this.stream.emit('close');
      this.stream = null;
    }

    this.stream = this.engine.createStream();
    this.stream.on('data', (logEntry) => {
      this._forwardLog(logEntry);
    });
  }

  /**
   * Forward a single log entry
   */
  async _forwardLog(logEntry) {
    if (!this.enabled || this.targets.length === 0) {
      return;
    }

    // Add to batch
    this.batch.push(logEntry);

    // Flush if batch is full
    if (this.batch.length >= this.batchSize) {
      await this.flush();
    }
  }

  /**
   * Flush batch to all targets
   */
  async flush() {
    if (this.batch.length === 0) {
      return;
    }

    const batch = [...this.batch];
    this.batch = [];

    for (const target of this.targets) {
      try {
        await this._sendToTarget(batch, target);
      } catch (error) {
        console.error(`Error forwarding to ${target.name || target.url}:`, error);
        // Optionally re-add to batch for retry
        if (target.retryOnError) {
          this.batch.push(...batch);
        }
      }
    }
  }

  /**
   * Send logs to a specific target
   */
  async _sendToTarget(logs, target) {
    if (target.callback) {
      // Custom callback
      await target.callback(logs);
      return;
    }

    if (!target.url) {
      throw new Error('Target must have url or callback');
    }

    // Convert logs to target format
    const format = target.format || 'gelf';
    let payload;

    switch (format) {
      case 'gelf':
        payload = logs.map(log => GELFMessage.build(log, target.options));
        break;
      case 'json':
        payload = logs;
        break;
      default:
        payload = logs;
    }

    // Send HTTP request
    const config = {
      method: target.method || 'POST',
      url: target.url,
      data: payload,
      headers: {
        'Content-Type': 'application/json',
        ...target.headers
      },
      timeout: target.timeout || 5000
    };

    // Handle compression
    if (target.compress) {
      const compressed = gzipSync(JSON.stringify(payload));
      config.data = compressed;
      config.headers['Content-Encoding'] = 'gzip';
    }

    await axios(config);
  }

  /**
   * Start periodic batch flushing
   */
  start() {
    if (this.intervalId) {
      return;
    }

    this.intervalId = setInterval(() => {
      this.flush().catch(err => {
        console.error('Error flushing log batch:', err);
      });
    }, this.batchInterval);
  }

  /**
   * Stop periodic batch flushing
   */
  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    
    // Clean up stream
    if (this.stream) {
      this.stream.removeAllListeners();
      this.stream.emit('close');
      this.stream = null;
    }
    
    // Flush remaining logs
    return this.flush();
  }

  /**
   * Enable forwarding
   */
  enable() {
    this.enabled = true;
    this._setupStreaming();
  }

  /**
   * Disable forwarding
   */
  disable() {
    this.enabled = false;
    this.stop();
  }
}

