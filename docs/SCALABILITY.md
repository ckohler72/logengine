# Scalability Guide

## Current Limitations

The current implementation has limitations for handling millions of log entries:

### FileStorage
- **Loads all logs into memory** - Not suitable for millions of entries
- **Rewrites entire file on each save** - Very slow for large datasets
- **No indexing** - All queries scan the entire dataset

### QueryBuilder
- **Loads all logs before filtering** - `getAll()` is called first, then filters are applied
- **In-memory filtering** - No database-level optimization
- **No pagination** - Limit is applied after loading everything

## Recommended Setup for Millions of Entries

### Use MongoDB Storage

MongoDB is the recommended storage backend for large-scale deployments:

```javascript
import { LogEngine } from './src/index.js';
import { MongoDBStorage } from './src/storage/MongoDBStorage.js';

const storage = new MongoDBStorage({
  connectionString: 'mongodb://localhost:27017',
  databaseName: 'logengine',
  collectionName: 'logs'
});

const engine = new LogEngine({ storage });
```

### MongoDB Indexes

Create indexes for optimal query performance:

```javascript
// In MongoDB shell or via code:
db.logs.createIndex({ timestamp: -1 }); // For time-based queries
db.logs.createIndex({ functionName: 1 }); // For function name queries
db.logs.createIndex({ level: 1 }); // For level filtering
db.logs.createIndex({ "error": 1 }); // For error queries
db.logs.createIndex({ timestamp: -1, level: 1 }); // Compound index
```

### Query Optimization

For large datasets, always:
1. **Use time ranges** - Limit queries to specific time periods
2. **Set reasonable limits** - Don't request more than needed
3. **Use specific filters** - Narrow down results before sorting

```javascript
// Good: Time-bounded query with limit
const logs = await engine.query()
  .timeRange(startTime, endTime)
  .level(LogLevel.ERROR)
  .sort('timestamp', 'desc')
  .limit(100)
  .execute();

// Bad: Loading all logs
const allLogs = await engine.getAllLogs(); // Don't do this!
```

## Performance Recommendations

### 1. Use Time-Based Partitioning
- Partition logs by date (daily/weekly collections)
- Archive old logs to separate collections or storage

### 2. Implement Log Rotation
- Set `maxEntries` to prevent unbounded growth
- Use TTL indexes in MongoDB to auto-delete old logs

### 3. Optimize Queries
- Always include time ranges for large datasets
- Use specific filters (function name, level) before sorting
- Limit results to what's actually needed

### 4. Consider Caching
- Cache frequently accessed statistics
- Use Redis for hot data

### 5. Batch Operations
- Batch log writes when possible
- Use MongoDB bulk operations

## MongoDB TTL Index Example

Auto-delete logs older than 30 days:

```javascript
// In MongoDB shell:
db.logs.createIndex(
  { timestamp: 1 },
  { expireAfterSeconds: 2592000 } // 30 days
);
```

## Future Improvements Needed

To fully support millions of entries, the following improvements would be needed:

1. **Streaming QueryBuilder** - Don't load all logs into memory
2. **Database-level filtering** - Push filters to MongoDB
3. **Cursor-based pagination** - For large result sets
4. **Lazy loading** - Load logs on-demand
5. **FileStorage improvements** - Use append-only logs or database
6. **Query result caching** - Cache expensive queries
7. **Background indexing** - Maintain indexes asynchronously

## Current Capacity Estimates

- **InMemoryStorage**: ~10,000-100,000 entries (depends on RAM)
- **FileStorage**: ~10,000-50,000 entries (before performance degrades)
- **MongoDBStorage**: Millions+ entries (with proper indexes and queries)

## Monitoring

Monitor these metrics for large deployments:
- Query execution time
- Memory usage
- Database connection pool
- Index usage
- Disk I/O

