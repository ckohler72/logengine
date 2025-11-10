import { EventEmitter } from 'events';

/**
 * Manages real-time log streaming
 */
export class StreamManager extends EventEmitter {
  constructor() {
    super();
    this.streams = new Set();
  }

  /**
   * Emit log event to all streams
   */
  emit(event, data) {
    super.emit(event, data);
    
    // Also emit to registered streams
    for (const stream of this.streams) {
      if (stream.filter ? stream.filter(data) : true) {
        stream.emit('data', data);
      }
    }
  }

  /**
   * Create a new stream
   */
  createStream(filter = null) {
    const stream = new EventEmitter();
    stream.filter = filter;
    this.streams.add(stream);
    
    // Clean up when stream is closed
    stream.on('close', () => {
      this.streams.delete(stream);
    });
    
    return stream;
  }

  /**
   * Remove a stream
   */
  removeStream(stream) {
    this.streams.delete(stream);
  }
}

