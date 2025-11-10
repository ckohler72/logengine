import { join } from 'path';
import { promises as fs } from 'fs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const Datastore = require('@seald-io/nedb');

/**
 * Preferences Manager using NeDB for system-level data storage
 */
export class PreferencesManager {
  constructor(options = {}) {
    const dataDir = options.dataDir || join(process.cwd(), 'data');
    this.dbPath = join(dataDir, 'preferences.db');
    this.db = new Datastore({ filename: this.dbPath, autoload: true });
    
    // Ensure data directory exists
    fs.mkdir(dataDir, { recursive: true }).catch(() => {});
  }

  /**
   * Get a preference value
   */
  async get(key, defaultValue = null) {
    return new Promise((resolve, reject) => {
      this.db.findOne({ key }, (err, doc) => {
        if (err) {
          reject(err);
        } else {
          resolve(doc ? doc.value : defaultValue);
        }
      });
    });
  }

  /**
   * Set a preference value
   */
  async set(key, value) {
    return new Promise((resolve, reject) => {
      this.db.update(
        { key },
        { key, value, updatedAt: new Date() },
        { upsert: true },
        (err, numReplaced, upsert) => {
          if (err) {
            reject(err);
          } else {
            resolve({ key, value, updated: true });
          }
        }
      );
    });
  }

  /**
   * Get all preferences
   */
  async getAll() {
    return new Promise((resolve, reject) => {
      this.db.find({}, (err, docs) => {
        if (err) {
          reject(err);
        } else {
          const prefs = {};
          docs.forEach(doc => {
            prefs[doc.key] = doc.value;
          });
          resolve(prefs);
        }
      });
    });
  }

  /**
   * Delete a preference
   */
  async delete(key) {
    return new Promise((resolve, reject) => {
      this.db.remove({ key }, {}, (err, numRemoved) => {
        if (err) {
          reject(err);
        } else {
          resolve({ key, deleted: numRemoved > 0 });
        }
      });
    });
  }

  /**
   * Get default preferences
   */
  getDefaults() {
    return {
      storageType: 'nedb',
      maxEntries: 100000,
      minLevel: 'DEBUG',
      enablePerformanceTracking: true,
      enableStackTrace: true,
      enableStreaming: true,
      forwardUrl: '',
      alertWebhookUrl: ''
    };
  }

  /**
   * Initialize with default preferences if they don't exist
   */
  async initializeDefaults() {
    const defaults = this.getDefaults();
    for (const [key, value] of Object.entries(defaults)) {
      const existing = await this.get(key);
      if (existing === null) {
        await this.set(key, value);
      }
    }
  }
}

