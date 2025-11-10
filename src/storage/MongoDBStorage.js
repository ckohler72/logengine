import { StorageAdapter } from './StorageAdapter.js';
import { MongoClient } from 'mongodb';
import { LogLevel } from '../LogLevel.js';

/**
 * MongoDB storage adapter
 */
export class MongoDBStorage extends StorageAdapter {
  constructor(options = {}) {
    super();
    this.connectionString = options.connectionString || 'mongodb://localhost:27017';
    this.databaseName = options.databaseName || 'logengine';
    this.collectionName = options.collectionName || 'logs';
    this.client = null;
    this.db = null;
    this.collection = null;
    this._initialized = false;
  }

  async _ensureInitialized() {
    if (this._initialized) return;

    try {
      this.client = new MongoClient(this.connectionString);
      await this.client.connect();
      this.db = this.client.db(this.databaseName);
      this.collection = this.db.collection(this.collectionName);

      // Create indexes for better query performance
      await this.collection.createIndex({ timestamp: -1 });
      await this.collection.createIndex({ functionName: 1 });
      await this.collection.createIndex({ level: 1 });
      await this.collection.createIndex({ source: 1 }); // Index for source filtering
      await this.collection.createIndex({ 'error': 1 });
      await this.collection.createIndex({ timestamp: -1, functionName: 1 });

      this._initialized = true;
    } catch (error) {
      const errorMessage = error.message || 'Unknown error';
      const isConnectionError = errorMessage.includes('ECONNREFUSED') || 
                                errorMessage.includes('ENOTFOUND') ||
                                errorMessage.includes('timeout');
      
      if (isConnectionError) {
        throw new Error(
          `Failed to connect to MongoDB at ${this.connectionString}. ` +
          `Please ensure MongoDB is running and the connection string is correct. ` +
          `Error: ${errorMessage}`
        );
      }
      throw new Error(`Failed to initialize MongoDB storage: ${errorMessage}`);
    }
  }

  async store(logEntry) {
    await this._ensureInitialized();
    
    // Convert Date objects to ISO strings for MongoDB
    const doc = {
      ...logEntry,
      timestamp: logEntry.timestamp instanceof Date 
        ? logEntry.timestamp 
        : new Date(logEntry.timestamp),
      createdAt: new Date()
    };

    await this.collection.insertOne(doc);
    return logEntry;
  }

  async get(id) {
    await this._ensureInitialized();
    const doc = await this.collection.findOne({ id });
    return doc ? this._normalizeDoc(doc) : null;
  }

  async getAll() {
    await this._ensureInitialized();
    const docs = await this.collection.find({}).toArray();
    return docs.map(doc => this._normalizeDoc(doc));
  }

  async remove(id) {
    await this._ensureInitialized();
    const result = await this.collection.deleteOne({ id });
    return result.deletedCount > 0;
  }

  async clear() {
    await this._ensureInitialized();
    await this.collection.deleteMany({});
  }

  async count() {
    await this._ensureInitialized();
    return await this.collection.countDocuments();
  }

  async find(filter) {
    await this._ensureInitialized();
    const docs = await this.collection.find({}).toArray();
    return docs.map(doc => this._normalizeDoc(doc)).filter(filter);
  }

  /**
   * MongoDB-specific query methods
   */
  async queryMongo(mongoQuery, options = {}) {
    await this._ensureInitialized();
    const {
      sort = { timestamp: -1 },
      limit: limitCount = null,
      skip = 0
    } = options;

    let cursor = this.collection.find(mongoQuery);

    if (sort) {
      cursor = cursor.sort(sort);
    }

    if (skip > 0) {
      cursor = cursor.skip(skip);
    }

    if (limitCount) {
      cursor = cursor.limit(limitCount);
    }

    const docs = await cursor.toArray();
    return docs.map(doc => this._normalizeDoc(doc));
  }

  /**
   * Aggregate logs
   */
  async aggregate(pipeline) {
    await this._ensureInitialized();
    return await this.collection.aggregate(pipeline).toArray();
  }

  /**
   * Normalize MongoDB document
   */
  _normalizeDoc(doc) {
    // Remove MongoDB _id and convert back to our format
    const { _id, createdAt, ...rest } = doc;
    
    // Ensure timestamp is a Date object or ISO string
    if (rest.timestamp && rest.timestamp instanceof Date) {
      // Keep as Date - will be serialized by JSON.stringify
      rest.timestamp = rest.timestamp;
    } else if (rest.timestamp && typeof rest.timestamp === 'string') {
      // Convert string to Date
      rest.timestamp = new Date(rest.timestamp);
    }
    
    // Ensure levelName is set correctly - handle both string and number levels
    if (rest.level !== undefined && rest.level !== null) {
      // If level is a string, convert to number first
      if (typeof rest.level === 'string') {
        rest.level = LogLevel.fromName(rest.level);
      }
      // Now set levelName from the numeric level
      rest.levelName = LogLevel.getName(rest.level);
    } else if (rest.levelName) {
      // If we have levelName but no level, derive level from name
      rest.level = LogLevel.fromName(rest.levelName);
    } else {
      // If no level or levelName, default to INFO
      rest.level = 1; // INFO level
      rest.levelName = 'INFO';
    }
    
    return rest;
  }

  /**
   * Close connection
   */
  async close() {
    if (this.client) {
      await this.client.close();
      this._initialized = false;
    }
  }
}

