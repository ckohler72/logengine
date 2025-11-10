import { StorageAdapter } from './StorageAdapter.js';
import { join } from 'path';
import { promises as fs } from 'fs';
import { createRequire } from 'module';
import { LogLevel } from '../LogLevel.js';

const require = createRequire(import.meta.url);
const Datastore = require('@seald-io/nedb');

/**
 * NeDB storage adapter for log entries
 */
export class NeDBStorage extends StorageAdapter {
  constructor(options = {}) {
    super();
    const dataDir = options.dataDir || join(process.cwd(), 'data');
    this.dbPath = join(dataDir, 'logs.db');
    this.db = new Datastore({ 
      filename: this.dbPath, 
      autoload: true,
      timestampData: true
    });
    
    // Enable automatic compaction to prevent file bloat
    // Compacts every 5 minutes (300,000ms) to remove deleted/updated entries
    if (this.db.persistence) {
      this.db.persistence.setAutocompactionInterval(300000); // 5 minutes
    }
    
    // Ensure data directory exists
    fs.mkdir(dataDir, { recursive: true }).catch(() => {});
    this._initialized = false;
  }

  async _ensureInitialized() {
    if (this._initialized) return;
    
    try {
      // Create indexes for better query performance
      this.db.ensureIndex({ fieldName: 'timestamp' });
      this.db.ensureIndex({ fieldName: 'functionName' });
      this.db.ensureIndex({ fieldName: 'level' });
      this.db.ensureIndex({ fieldName: 'levelName' });
      this.db.ensureIndex({ fieldName: 'source' }); // Index for source filtering
      this.db.ensureIndex({ fieldName: 'id', unique: true });
      
      this._initialized = true;
      console.log(`[NeDBStorage] Initialized with database at ${this.dbPath}`);
    } catch (error) {
      console.error(`[NeDBStorage] Failed to initialize:`, error);
      throw new Error(`Failed to initialize NeDB storage: ${error.message}`);
    }
  }

  async store(logEntry) {
    await this._ensureInitialized();
    
    return new Promise((resolve, reject) => {
      // Ensure levelName is set correctly
      if (logEntry.level !== undefined && logEntry.level !== null) {
        if (typeof logEntry.level === 'string') {
          logEntry.level = LogLevel.fromName(logEntry.level);
        }
        logEntry.levelName = LogLevel.getName(logEntry.level);
      } else if (logEntry.levelName) {
        logEntry.level = LogLevel.fromName(logEntry.levelName);
      } else {
        logEntry.level = LogLevel.INFO;
        logEntry.levelName = 'INFO';
      }
      
      // Ensure timestamp is a Date object
      if (logEntry.timestamp && !(logEntry.timestamp instanceof Date)) {
        logEntry.timestamp = new Date(logEntry.timestamp);
      }
      
      // Ensure args is an array
      if (logEntry.args && !Array.isArray(logEntry.args)) {
        logEntry.args = [logEntry.args];
      }
      
      this.db.insert(logEntry, (err, doc) => {
        if (err) {
          console.error('[NeDBStorage] Error storing log:', err);
          reject(err);
        } else {
          resolve(logEntry);
        }
      });
    });
  }

  async get(id) {
    await this._ensureInitialized();
    
    return new Promise((resolve, reject) => {
      this.db.findOne({ id }, (err, doc) => {
        if (err) {
          reject(err);
        } else {
          if (doc) {
            resolve(this._normalizeDoc(doc));
          } else {
            resolve(null);
          }
        }
      });
    });
  }

  async getAll() {
    await this._ensureInitialized();
    
    return new Promise((resolve, reject) => {
      this.db.find({}, (err, docs) => {
        if (err) {
          reject(err);
        } else {
          const normalized = docs.map(doc => this._normalizeDoc(doc));
          resolve(normalized);
        }
      });
    });
  }

  async remove(id) {
    await this._ensureInitialized();
    
    return new Promise((resolve, reject) => {
      this.db.remove({ id }, {}, (err, numRemoved) => {
        if (err) {
          reject(err);
        } else {
          resolve(numRemoved > 0);
        }
      });
    });
  }

  async clear() {
    await this._ensureInitialized();
    
    return new Promise((resolve, reject) => {
      this.db.remove({}, { multi: true }, (err, numRemoved) => {
        if (err) {
          reject(err);
        } else {
          console.log(`[NeDBStorage] Cleared ${numRemoved} log entries`);
          resolve(numRemoved);
        }
      });
    });
  }

  async count() {
    await this._ensureInitialized();
    
    return new Promise((resolve, reject) => {
      this.db.count({}, (err, count) => {
        if (err) {
          reject(err);
        } else {
          resolve(count);
        }
      });
    });
  }

  async find(filter) {
    await this._ensureInitialized();
    
    return new Promise((resolve, reject) => {
      this.db.find({}, (err, docs) => {
        if (err) {
          reject(err);
        } else {
          const normalized = docs.map(doc => this._normalizeDoc(doc));
          const filtered = normalized.filter(filter);
          resolve(filtered);
        }
      });
    });
  }

  /**
   * Normalize NeDB document
   */
  _normalizeDoc(doc) {
    const { _id, createdAt, updatedAt, ...rest } = doc;
    
    // Ensure timestamp is a Date object
    if (rest.timestamp && !(rest.timestamp instanceof Date)) {
      rest.timestamp = new Date(rest.timestamp);
    }
    
    // Ensure levelName is set correctly
    if (rest.level !== undefined && rest.level !== null) {
      if (typeof rest.level === 'string') {
        rest.level = LogLevel.fromName(rest.level);
      }
      rest.levelName = LogLevel.getName(rest.level);
    } else if (rest.levelName) {
      rest.level = LogLevel.fromName(rest.levelName);
    } else {
      rest.level = LogLevel.INFO;
      rest.levelName = 'INFO';
    }
    
    // Ensure args is an array
    if (rest.args && !Array.isArray(rest.args)) {
      rest.args = [rest.args];
    }
    
    return rest;
  }
}

