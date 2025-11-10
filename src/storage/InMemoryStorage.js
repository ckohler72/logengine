import { StorageAdapter } from './StorageAdapter.js';

/**
 * In-memory storage adapter
 */
export class InMemoryStorage extends StorageAdapter {
  constructor() {
    super();
    this.logs = new Map();
  }

  async store(logEntry) {
    this.logs.set(logEntry.id, logEntry);
    return logEntry;
  }

  async get(id) {
    return this.logs.get(id) || null;
  }

  async getAll() {
    return Array.from(this.logs.values());
  }

  async remove(id) {
    return this.logs.delete(id);
  }

  async clear() {
    this.logs.clear();
  }

  async count() {
    return this.logs.size;
  }

  async find(filter) {
    const allLogs = await this.getAll();
    return allLogs.filter(filter);
  }
}

