import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import { gunzipSync } from 'zlib';
import { GELFMessage } from '../gelf/GELFMessage.js';
import { LogLevel } from '../LogLevel.js';

/**
 * HTTP Server for receiving logs
 */
export class LogServer {
  constructor(engine, options = {}) {
    this.engine = engine;
    this.preferences = options.preferences || null;
    this.storage = options.storage || null;
    this.getStorage = options.getStorage || (() => this.storage);
    this.getEngine = options.getEngine || (() => this.engine);
    this.forwarder = options.forwarder || null;
    this.alertManager = options.alertManager || null;
    this.getForwarder = options.getForwarder || (() => this.forwarder);
    this.getAlertManager = options.getAlertManager || (() => this.alertManager);
    this.app = express();
    this.port = options.port || 12201;
    this.host = options.host || '0.0.0.0';
    
    this._setupMiddleware();
    this._setupRoutes();
  }

  _setupMiddleware() {
    this.app.use(cors());
    this.app.use(bodyParser.json({ limit: '10mb' }));
    this.app.use(bodyParser.text({ type: '*/*', limit: '10mb' }));
    this.app.use(express.raw({ type: 'application/x-gzip', limit: '10mb' }));
  }

  _setupRoutes() {
    // GELF HTTP input endpoint
    this.app.post('/gelf', async (req, res) => {
      try {
        await this._handleGELFInput(req, res);
      } catch (error) {
        console.error('Error handling GELF input:', error);
        res.status(500).json({ error: error.message });
      }
    });

    // Batch GELF input
    this.app.post('/gelf/batch', async (req, res) => {
      try {
        await this._handleGELFBatch(req, res);
      } catch (error) {
        console.error('Error handling GELF batch:', error);
        res.status(500).json({ error: error.message });
      }
    });

    // Standard log input endpoint
    this.app.post('/logs', async (req, res) => {
      try {
        await this._handleLogInput(req, res);
      } catch (error) {
        console.error('Error handling log input:', error);
        res.status(500).json({ error: error.message });
      }
    });

    // Query API
    this.app.get('/api/search', async (req, res) => {
      try {
        await this._handleSearch(req, res);
      } catch (error) {
        console.error('Error handling search:', error);
        res.status(500).json({ error: error.message });
      }
    });

    // Stats API
    this.app.get('/api/stats', async (req, res) => {
      try {
        const stats = await this.engine.getPerformanceStats();
        const count = await this.engine.getCount();
        res.json({ count, stats });
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    });

    // Health check
    this.app.get('/health', (req, res) => {
      res.json({ status: 'ok', timestamp: new Date().toISOString() });
    });

    // Preferences API
    if (this.preferences) {
      // Get all preferences
      this.app.get('/api/preferences', async (req, res) => {
        try {
          const prefs = await this.preferences.getAll();
          res.json(prefs);
        } catch (error) {
          res.status(500).json({ error: error.message });
        }
      });

      // Get a specific preference
      this.app.get('/api/preferences/:key', async (req, res) => {
        try {
          const value = await this.preferences.get(req.params.key);
          res.json({ key: req.params.key, value });
        } catch (error) {
          res.status(500).json({ error: error.message });
        }
      });

      // Set a preference
      this.app.post('/api/preferences', async (req, res) => {
        try {
          const { key, value } = req.body;
          if (!key) {
            return res.status(400).json({ error: 'key is required' });
          }
          await this.preferences.set(key, value);
          res.json({ key, value, success: true });
        } catch (error) {
          res.status(500).json({ error: error.message });
        }
      });

      // Update multiple preferences
      this.app.put('/api/preferences', async (req, res) => {
        try {
          const updates = req.body;
          const results = {};
          const oldStorageType = await this.preferences.get('storageType', 'nedb');
          const oldForwardUrl = await this.preferences.get('forwardUrl', '');
          const oldAlertWebhookUrl = await this.preferences.get('alertWebhookUrl', '');
          
          for (const [key, value] of Object.entries(updates)) {
            await this.preferences.set(key, value);
            results[key] = value;
          }
          
          // Check if storage settings changed
          const newStorageType = updates.storageType || oldStorageType;
          const storageChanged = newStorageType !== oldStorageType;
          
          // Check if forward/webhook URLs changed
          const newForwardUrl = updates.forwardUrl !== undefined ? updates.forwardUrl : oldForwardUrl;
          const newAlertWebhookUrl = updates.alertWebhookUrl !== undefined ? updates.alertWebhookUrl : oldAlertWebhookUrl;
          const forwardUrlChanged = newForwardUrl !== oldForwardUrl;
          const webhookUrlChanged = newAlertWebhookUrl !== oldAlertWebhookUrl;
          
          // If storage type changed, need restart
          if (storageChanged) {
            res.json({ 
              success: true, 
              preferences: results,
              requiresRestart: true,
              message: 'Storage type changed. Server restart required to apply changes.'
            });
            return;
          }
          
          // Update forwarder if URL changed
          if (forwardUrlChanged) {
            try {
              await this._updateForwarder(newForwardUrl);
            } catch (error) {
              console.error('Error updating forwarder:', error);
            }
          }
          
          // Update alert webhook if URL changed
          if (webhookUrlChanged) {
            try {
              await this._updateAlertWebhook(newAlertWebhookUrl);
            } catch (error) {
              console.error('Error updating alert webhook:', error);
            }
          }
          
          res.json({ success: true, preferences: results });
        } catch (error) {
          res.status(500).json({ error: error.message });
        }
      });

      // Reload storage endpoint
        this.app.post('/api/storage/reload', async (req, res) => {
          try {
            const storageType = await this.preferences.get('storageType', 'nedb');
            
            await this._reloadStorage(storageType);
            res.json({ success: true, message: 'Storage reloaded successfully' });
          } catch (error) {
            res.status(500).json({ error: error.message });
          }
        });

      // Custom Log Levels API
      // Get all log levels (standard + custom)
      this.app.get('/api/log-levels', async (req, res) => {
        try {
          const { getAllLevels } = await import('../LogLevel.js');
          const levels = getAllLevels();
          res.json({ levels });
        } catch (error) {
          res.status(500).json({ error: error.message });
        }
      });

      // Create a new custom log level
      this.app.post('/api/log-levels', async (req, res) => {
        try {
          const { name, value, description, color, riskLevel } = req.body;
          
          if (!name || typeof value !== 'number') {
            return res.status(400).json({ error: 'name and value (number) are required' });
          }
          
          // Validate risk level
          const validRiskLevels = ['low', 'med', 'high'];
          const risk = validRiskLevels.includes(riskLevel) ? riskLevel : 'low';
          
          // Get existing custom levels
          const customLevels = await this.preferences.get('customLogLevels', []);
          
          // Check for conflicts
          const upperName = name.toUpperCase();
          const standardLevels = ['DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL'];
          if (standardLevels.includes(upperName)) {
            return res.status(400).json({ error: `Cannot override standard level: ${upperName}` });
          }
          
          // Check if level with same name exists
          if (customLevels.find(l => l.name.toUpperCase() === upperName)) {
            return res.status(400).json({ error: `Log level "${name}" already exists` });
          }
          
          // Check if level with same value exists
          if (customLevels.find(l => l.value === value)) {
            return res.status(400).json({ error: `Log level with value ${value} already exists` });
          }
          
          // Add new level
          const newLevel = {
            name: name.trim(),
            value,
            description: description || '',
            color: color || '#8b949e',
            riskLevel: risk
          };
          
          customLevels.push(newLevel);
          await this.preferences.set('customLogLevels', customLevels);
          
          // Reload custom levels
          const { initializeCustomLevels } = await import('../LogLevel.js');
          await initializeCustomLevels(this.preferences);
          
          res.json({ success: true, level: newLevel });
        } catch (error) {
          res.status(500).json({ error: error.message });
        }
      });

      // Update a custom log level
      this.app.put('/api/log-levels/:name', async (req, res) => {
        try {
          const { name } = req.params;
          const { value, description, color, riskLevel } = req.body;
          
          const customLevels = await this.preferences.get('customLogLevels', []);
          const levelIndex = customLevels.findIndex(l => l.name.toUpperCase() === name.toUpperCase());
          
          if (levelIndex === -1) {
            return res.status(404).json({ error: `Custom log level "${name}" not found` });
          }
          
          // Update level
          if (value !== undefined) {
            // Check if new value conflicts with another level
            if (customLevels.find((l, i) => i !== levelIndex && l.value === value)) {
              return res.status(400).json({ error: `Log level with value ${value} already exists` });
            }
            customLevels[levelIndex].value = value;
          }
          if (description !== undefined) {
            customLevels[levelIndex].description = description;
          }
          if (color !== undefined) {
            customLevels[levelIndex].color = color;
          }
          if (riskLevel !== undefined) {
            const validRiskLevels = ['low', 'med', 'high'];
            if (validRiskLevels.includes(riskLevel)) {
              customLevels[levelIndex].riskLevel = riskLevel;
            }
          }
          
          await this.preferences.set('customLogLevels', customLevels);
          
          // Reload custom levels
          const { initializeCustomLevels } = await import('../LogLevel.js');
          await initializeCustomLevels(this.preferences);
          
          res.json({ success: true, level: customLevels[levelIndex] });
        } catch (error) {
          res.status(500).json({ error: error.message });
        }
      });

      // Delete a custom log level
      this.app.delete('/api/log-levels/:name', async (req, res) => {
        try {
          const { name } = req.params;
          
          const customLevels = await this.preferences.get('customLogLevels', []);
          const filtered = customLevels.filter(l => l.name.toUpperCase() !== name.toUpperCase());
          
          if (filtered.length === customLevels.length) {
            return res.status(404).json({ error: `Custom log level "${name}" not found` });
          }
          
          await this.preferences.set('customLogLevels', filtered);
          
          // Reload custom levels
          const { initializeCustomLevels } = await import('../LogLevel.js');
          await initializeCustomLevels(this.preferences);
          
          res.json({ success: true, message: `Log level "${name}" deleted` });
        } catch (error) {
          res.status(500).json({ error: error.message });
        }
      });
    }

    // Serve web interface
    this.app.use('/web', express.static('public'));
    this.app.get('/', (req, res) => {
      res.redirect('/web');
    });
  }

  async _handleGELFInput(req, res) {
    let gelfData;

    // Handle compressed GELF
    if (req.headers['content-encoding'] === 'gzip' || 
        (Buffer.isBuffer(req.body) && req.body[0] === 0x1f && req.body[1] === 0x8b)) {
      const decompressed = gunzipSync(req.body);
      gelfData = JSON.parse(decompressed.toString());
    } else {
      gelfData = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    }

    // Handle array of GELF messages
    if (Array.isArray(gelfData)) {
      for (const gelf of gelfData) {
        await this._processGELFMessage(gelf);
      }
    } else {
      await this._processGELFMessage(gelfData);
    }

    res.json({ success: true, received: Array.isArray(gelfData) ? gelfData.length : 1 });
  }

  async _handleGELFBatch(req, res) {
    const messages = Array.isArray(req.body) ? req.body : [req.body];
    let processed = 0;

    for (const message of messages) {
      try {
        await this._processGELFMessage(message);
        processed++;
      } catch (error) {
        console.error('Error processing GELF message:', error);
      }
    }

    res.json({ success: true, received: messages.length, processed });
  }

  async _handleLogInput(req, res) {
    const logData = req.body;
    
    // Normalize level - handle both string and number
    let level = logData.level || LogLevel.INFO;
    if (typeof level === 'string') {
      level = LogLevel.fromName(level);
    } else if (typeof level !== 'number') {
      level = LogLevel.INFO; // Default fallback
    }
    
    // Extract source from logData, metadata, or request headers
    let source = logData.source || logData.metadata?.source || null;
    // Also check for common source identifiers in headers
    if (!source) {
      source = req.headers['x-log-source'] || 
               req.headers['x-service-name'] || 
               req.headers['x-api-name'] || 
               null;
    }
    
    const logEntry = await this.engine.log(
      logData.functionName || logData.name || 'unknown',
      {
        level: level,
        args: logData.args || [],
        result: logData.result,
        error: logData.error,
        duration: logData.duration,
        metadata: logData.metadata || {},
        source: source,
        timestamp: logData.timestamp ? new Date(logData.timestamp) : new Date()
      }
    );

    res.json({ success: true, id: logEntry.id });
  }

  async _handleSearch(req, res) {
    try {
      const query = this.engine.query();
      
      // Apply filters from query params
      if (req.query.function) {
        query.functionName(req.query.function);
      }
      
      if (req.query.source) {
        query.source(req.query.source);
      }
      
      if (req.query.searchSource) {
        query.searchSource(req.query.searchSource);
      }
      
      if (req.query.level) {
        query.level(LogLevel.fromName(req.query.level));
      }
      
      // Only apply minLevel if explicitly provided - don't use default
      if (req.query.minLevel) {
        query.minLevel(LogLevel.fromName(req.query.minLevel));
      }
      
      if (req.query.from && req.query.to) {
        query.timeRange(new Date(req.query.from), new Date(req.query.to));
      }
      
      if (req.query.errors === 'true') {
        query.errorsOnly();
      }
      
      if (req.query.search) {
        query.searchFunctionName(req.query.search);
      }

      // Search in arguments
      if (req.query.searchArgs) {
        query.searchArgs(req.query.searchArgs);
      }

      // Search in metadata
      if (req.query.searchMetadata) {
        query.searchMetadata(req.query.searchMetadata);
      }

      // Search in both args and metadata
      if (req.query.searchData) {
        query.searchData(req.query.searchData);
      }

      // Metadata key-value filter
      if (req.query.metadataKey && req.query.metadataValue) {
        query.metadata(req.query.metadataKey, req.query.metadataValue);
      }

      // Sorting
      const sort = req.query.sort || 'timestamp';
      const order = req.query.order || 'desc';
      query.sort(sort, order);

      // Limit
      const limit = parseInt(req.query.limit) || 100;
      query.limit(limit);

      let results;
      try {
        results = await query.execute();
      } catch (queryError) {
        // If MongoDB connection fails, provide helpful error
        if (queryError.message && queryError.message.includes('MongoDB')) {
          return res.status(503).json({ 
            error: 'Storage unavailable',
            message: queryError.message,
            suggestion: 'Please check your MongoDB connection or switch to NeDB storage in settings.'
          });
        }
        throw queryError;
      }
      
      // Get total count before limit for accurate reporting
      const totalQuery = this.engine.query();
      if (req.query.function) totalQuery.functionName(req.query.function);
      if (req.query.source) totalQuery.source(req.query.source);
      if (req.query.searchSource) totalQuery.searchSource(req.query.searchSource);
      if (req.query.level) totalQuery.level(LogLevel.fromName(req.query.level));
      if (req.query.minLevel) totalQuery.minLevel(LogLevel.fromName(req.query.minLevel));
      if (req.query.from && req.query.to) {
        totalQuery.timeRange(new Date(req.query.from), new Date(req.query.to));
      }
      if (req.query.errors === 'true') totalQuery.errorsOnly();
      if (req.query.search) totalQuery.searchFunctionName(req.query.search);
      if (req.query.searchArgs) totalQuery.searchArgs(req.query.searchArgs);
      if (req.query.searchMetadata) totalQuery.searchMetadata(req.query.searchMetadata);
      if (req.query.searchData) totalQuery.searchData(req.query.searchData);
      if (req.query.metadataKey && req.query.metadataValue) {
        totalQuery.metadata(req.query.metadataKey, req.query.metadataValue);
      }
      
      let allResults;
      try {
        allResults = await totalQuery.execute();
      } catch (queryError) {
        // If MongoDB connection fails, provide helpful error
        if (queryError.message && queryError.message.includes('MongoDB')) {
          return res.status(503).json({ 
            error: 'Storage unavailable',
            message: queryError.message,
            suggestion: 'Please check your MongoDB connection or switch to NeDB storage in settings.'
          });
        }
        throw queryError;
      }
      const totalCount = allResults.length;
      
      // Ensure timestamps are properly serialized (Date objects become ISO strings)
      const serializedResults = results.map(log => ({
        ...log,
        timestamp: log.timestamp instanceof Date 
          ? log.timestamp.toISOString() 
          : log.timestamp
      }));
      
      res.json({
        total: totalCount,
        results: serializedResults,
        query: req.query
      });
    } catch (error) {
      console.error('Search error:', error);
      res.status(500).json({ 
        error: error.message,
        stack: error.stack 
      });
    }
  }

  async _processGELFMessage(gelf) {
    const logEntry = GELFMessage.toLogEntry(gelf);
    await this.engine.log(logEntry.functionName, {
      level: logEntry.level,
      args: logEntry.args || [],
      result: logEntry.result,
      error: logEntry.error,
      duration: logEntry.duration,
      metadata: logEntry.metadata,
      timestamp: logEntry.timestamp
    });
  }

  /**
   * Reload storage based on preferences
   */
  async _reloadStorage(storageType) {
    const engine = this.getEngine();
    const currentStorage = this.getStorage();
    
    // Save current logs
    const currentLogs = await currentStorage.getAll();
    
    // Create new storage
    let newStorage;
    switch (storageType) {
      case 'mongodb':
        const { MongoDBStorage } = await import('../storage/MongoDBStorage.js');
        newStorage = new MongoDBStorage({
          connectionString: process.env.MONGO_URL || 'mongodb://localhost:27017',
          databaseName: process.env.MONGO_DB || 'logengine'
        });
        break;
      case 'nedb':
        const { NeDBStorage } = await import('../storage/NeDBStorage.js');
        newStorage = new NeDBStorage();
        await newStorage._ensureInitialized();
        break;
      case 'memory':
      default:
        const { InMemoryStorage } = await import('../storage/InMemoryStorage.js');
        newStorage = new InMemoryStorage();
    }
    
    // Migrate logs
    for (const log of currentLogs) {
      await newStorage.store(log);
    }
    
    // Update engine storage
    engine.storage = newStorage;
    this.storage = newStorage;
    
    console.log(`Storage reloaded: Type=${storageType}`);
  }

  /**
   * Update forwarder with new URL
   */
  async _updateForwarder(forwardUrl) {
    const forwarder = this.getForwarder();
    const engine = this.getEngine();
    
    // Stop existing forwarder
    if (forwarder) {
      await forwarder.stop();
    }
    
    // If new URL is provided, create new forwarder
    if (forwardUrl && forwardUrl.trim()) {
      const { LogForwarder } = await import('../forwarder/LogForwarder.js');
      const newForwarder = new LogForwarder(engine, {
        enabled: true,
        batchSize: 100,
        batchInterval: 5000
      });

      newForwarder.addTarget({
        name: 'primary-forward',
        url: forwardUrl.trim(),
        format: 'gelf',
        compress: true
      });

      newForwarder.start();
      this.forwarder = newForwarder;
      console.log('Log forwarding updated to:', forwardUrl);
    } else {
      this.forwarder = null;
      console.log('Log forwarding disabled');
    }
  }

  /**
   * Update alert webhook URL
   */
  async _updateAlertWebhook(webhookUrl) {
    const alertManager = this.getAlertManager();
    
    if (!alertManager) {
      return;
    }
    
    // Remove existing error alert rule
    const errorRule = alertManager.rules.find(r => r.name === 'Error Alert');
    if (errorRule) {
      alertManager.removeRule(errorRule.id);
    }
    
    // Add new rule if webhook URL is provided
    if (webhookUrl && webhookUrl.trim()) {
      alertManager.addRule({
        name: 'Error Alert',
        condition: {
          field: 'error',
          operator: '!=',
          value: null
        },
        action: {
          type: 'webhook',
          url: webhookUrl.trim()
        },
        cooldown: 60000 // 1 minute
      });
      console.log('Alert webhook updated to:', webhookUrl);
    } else {
      console.log('Alert webhook disabled');
    }
  }

  start() {
    return new Promise((resolve, reject) => {
      this.server = this.app.listen(this.port, this.host, () => {
        console.log(`LogEngine server listening on http://${this.host}:${this.port}`);
        console.log(`GELF endpoint: http://${this.host}:${this.port}/gelf`);
        console.log(`Web interface: http://${this.host}:${this.port}/web`);
        resolve();
      });

      this.server.on('error', reject);
    });
  }

  stop() {
    return new Promise((resolve) => {
      if (this.server) {
        this.server.close(resolve);
      } else {
        resolve();
      }
    });
  }
}

