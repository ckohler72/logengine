/**
 * Base storage adapter interface
 */
export class StorageAdapter {
  async store(logEntry) {
    throw new Error('store() must be implemented by storage adapter');
  }

  async get(id) {
    throw new Error('get() must be implemented by storage adapter');
  }

  async getAll() {
    throw new Error('getAll() must be implemented by storage adapter');
  }

  async remove(id) {
    throw new Error('remove() must be implemented by storage adapter');
  }

  async clear() {
    throw new Error('clear() must be implemented by storage adapter');
  }

  async count() {
    throw new Error('count() must be implemented by storage adapter');
  }

  async find(filter) {
    throw new Error('find() must be implemented by storage adapter');
  }
}

