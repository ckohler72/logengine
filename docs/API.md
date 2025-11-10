<!-- @format -->

# LogEngine API Reference

Complete API documentation for LogEngine.

## Table of Contents

- [HTTP API Endpoints](#http-api-endpoints)
- [GELF Format](#gelf-format)
- [JavaScript API](#javascript-api)
- [Storage Adapters](#storage-adapters)
- [Query Builder](#query-builder)

## HTTP API Endpoints

### POST /gelf

Receive GELF formatted logs.

**Request:**

```json
{
	"version": "1.1",
	"host": "my-app",
	"short_message": "Log message",
	"level": 6,
	"timestamp": 1234567890.123,
	"_function_name": "MyService.myMethod",
	"_custom_field": "value"
}
```

**Response:**

```json
{
	"success": true,
	"received": 1
}
```

**Batch Request:**
Send an array of GELF messages:

```json
[
	{
		"version": "1.1",
		"host": "app1",
		"short_message": "Log 1",
		"level": 6,
		"timestamp": 1234567890
	},
	{
		"version": "1.1",
		"host": "app2",
		"short_message": "Log 2",
		"level": 4,
		"timestamp": 1234567891
	}
]
```

### POST /gelf/batch

Receive batch of GELF messages (same format as `/gelf` but expects array).

### POST /logs

Receive standard log entries.

**Request:**

```json
{
	"functionName": "MyService.myMethod",
	"level": "INFO",
	"args": [1, 2, 3],
	"result": { "success": true },
	"duration": 45.2,
	"metadata": {
		"userId": "123",
		"requestId": "req-abc"
	},
	"timestamp": "2024-01-01T12:00:00Z"
}
```

**Response:**

```json
{
	"success": true,
	"id": "1234567890-abc123"
}
```

### GET /api/search

Search and filter logs.

**Query Parameters:**

- `function` - Filter by function name (exact match)
- `level` - Filter by log level (DEBUG, INFO, WARN, ERROR, FATAL)
- `minLevel` - Minimum log level for filtering (all logs are stored regardless of level)
- `from` - Start time (ISO 8601 format)
- `to` - End time (ISO 8601 format)
- `errors` - Filter errors only (`true`/`false`)
- `search` - Search in function names (regex pattern)
- `limit` - Maximum number of results (default: 100)
- `sort` - Sort field (default: `timestamp`)
- `order` - Sort order (`asc` or `desc`, default: `desc`)

**Response:**

```json
{
  "total": 150,
  "results": [...],
  "query": {...}
}
```

**Example:**

```
GET /api/search?level=ERROR&errors=true&limit=50&sort=timestamp&order=desc
```

**Note:** All logs are stored regardless of level. The `minLevel` parameter only affects filtering/searching, not storage. When no search criteria are provided, returns the most recent logs (default limit: 50).

**Response:**

```json
{
	"total": 25,
	"results": [
		{
			"id": "1234567890-abc123",
			"functionName": "Database.connect",
			"level": 3,
			"levelName": "ERROR",
			"timestamp": "2024-01-01T12:00:00.000Z",
			"message": "Connection failed",
			"error": {
				"name": "Error",
				"message": "Connection timeout",
				"stack": "..."
			},
			"args": [],
			"result": null,
			"duration": null,
			"metadata": {}
		}
	],
	"query": {
		"level": "ERROR",
		"errors": "true",
		"limit": "50"
	}
}
```

### GET /api/stats

Get statistics about stored logs.

**Response:**

```json
{
	"count": 1000,
	"stats": {
		"count": 1000,
		"totalDuration": 15000,
		"averageDuration": 15.0,
		"minDuration": 2.1,
		"maxDuration": 45.3,
		"p50": 12.0,
		"p95": 35.2,
		"p99": 42.1
	}
}
```

### GET /api/preferences

Get all system preferences.

**Response:**

```json
{
	"logFilePath": "./logs/log-engine.json",
	"storageType": "file",
	"maxEntries": 100000,
	"minLevel": "DEBUG",
	"enablePerformanceTracking": true,
	"enableStackTrace": true,
	"enableStreaming": true,
	"autoRefresh": false,
	"refreshInterval": 5
}
```

### GET /api/preferences/:key

Get a specific preference value.

**Example:**

```
GET /api/preferences/storageType
```

**Response:**

```json
{
	"key": "storageType",
	"value": "file"
}
```

### POST /api/preferences

Set a single preference.

**Request:**

```json
{
	"key": "logFilePath",
	"value": "./logs/new-path.json"
}
```

**Response:**

```json
{
	"success": true,
	"key": "logFilePath",
	"value": "./logs/new-path.json"
}
```

### PUT /api/preferences

Update multiple preferences at once.

**Request:**

```json
{
	"logFilePath": "./logs/new-path.json",
	"storageType": "file",
	"maxEntries": 200000,
	"minLevel": "INFO"
}
```

**Response (when storage type changes):**

```json
{
	"success": true,
	"preferences": {
		"storageType": "mongodb"
	},
	"requiresRestart": true,
	"message": "Storage type changed. Server restart required to apply changes."
}
```

**Response (when file path changes):**

```json
{
	"success": true,
	"preferences": {
		"logFilePath": "./logs/new-path.json"
	},
	"reloaded": true,
	"message": "Log file path updated. Storage reloaded."
}
```

**Response (normal update):**

```json
{
	"success": true,
	"preferences": {
		"maxEntries": 200000,
		"minLevel": "INFO"
	}
}
```

### POST /api/storage/reload

Manually reload the storage adapter. Useful after preference changes.

**Response:**

```json
{
	"success": true,
	"message": "Storage reloaded successfully"
}
```

### GET /health

Health check endpoint.

**Response:**

```json
{
	"status": "ok",
	"timestamp": "2024-01-01T12:00:00.000Z"
}
```

## GELF Format

GELF is a JSON-based log format standard.

### Required Fields

- `version` - GELF version (usually "1.1")
- `host` - Hostname or application name
- `short_message` - Short log message
- `level` - Syslog level (0-7)
- `timestamp` - Unix timestamp (seconds since epoch)

### Optional Fields

- `full_message` - Full detailed message
- `_function_name` - Function name (becomes `functionName`)
- `_level_name` - Level name (DEBUG, INFO, etc.)
- `_duration` - Execution duration in milliseconds
- `_error_message` - Error message
- `_error_name` - Error name/type
- `_error_stack` - Error stack trace
- `_args` - Function arguments (JSON string)
- `_result` - Function result (JSON string)
- `_*` - Any field starting with `_` becomes metadata

### Syslog Levels

- `7` - DEBUG
- `6` - INFO
- `5` - NOTICE
- `4` - WARN
- `3` - ERROR
- `2` - CRITICAL
- `1` - ALERT
- `0` - EMERGENCY

### Example GELF Message

```json
{
	"version": "1.1",
	"host": "api-server",
	"short_message": "User logged in",
	"full_message": "User john.doe successfully logged in from IP 192.168.1.1",
	"level": 6,
	"timestamp": 1704110400.123,
	"_function_name": "AuthService.login",
	"_userId": "12345",
	"_username": "john.doe",
	"_ip": "192.168.1.1",
	"_duration": "45.2"
}
```

## JavaScript API

### LogEngine Class

#### Constructor

```javascript
const engine = new LogEngine(options);
```

**Options:**

- `minLevel` - Minimum log level to store (default: `LogLevel.DEBUG`)
- `maxEntries` - Maximum number of log entries (default: `10000`)
- `enablePerformanceTracking` - Track execution duration (default: `true`)
- `enableStackTrace` - Include stack traces (default: `true`)
- `storage` - Storage adapter instance (default: `InMemoryStorage`)
- `enableStreaming` - Enable real-time streaming (default: `true`)

#### Methods

##### log(functionName, options)

Log a function call.

```javascript
await engine.log('myFunction', {
	level: LogLevel.INFO,
	args: [1, 2, 3],
	result: 6,
	duration: 0.5,
	metadata: { operation: 'addition' },
});
```

##### logEntry(functionName, args, metadata)

Log function entry.

```javascript
await engine.logEntry('myFunction', [1, 2, 3], { userId: '123' });
```

##### logExit(functionName, result, duration, metadata)

Log function exit.

```javascript
await engine.logExit('myFunction', { success: true }, 45.2);
```

##### logError(functionName, error, args, metadata)

Log function error.

```javascript
await engine.logError('myFunction', error, [1, 2, 3], { userId: '123' });
```

##### getAllLogs()

Get all stored logs.

```javascript
const logs = await engine.getAllLogs();
```

##### getLogsByFunction(functionName)

Get logs for a specific function.

```javascript
const logs = await engine.getLogsByFunction('myFunction');
```

##### getLogsByLevel(level)

Get logs by level.

```javascript
const errors = await engine.getLogsByLevel(LogLevel.ERROR);
```

##### getLogsInRange(startTime, endTime)

Get logs in time range.

```javascript
const start = new Date('2024-01-01');
const end = new Date('2024-01-02');
const logs = await engine.getLogsInRange(start, end);
```

##### getPerformanceStats(functionName?)

Get performance statistics.

```javascript
// Overall stats
const stats = await engine.getPerformanceStats();

// Function-specific stats
const stats = await engine.getPerformanceStats('myFunction');
```

Returns:

```javascript
{
  count: 100,
  totalDuration: 1500,
  averageDuration: 15.0,
  minDuration: 2.1,
  maxDuration: 45.3,
  p50: 12.0,
  p95: 35.2,
  p99: 42.1
}
```

##### query()

Create a query builder.

```javascript
const results = await engine
	.query()
	.functionName('myFunction')
	.minLevel(LogLevel.INFO)
	.execute();
```

##### createStream(filter?)

Create a real-time log stream.

```javascript
const stream = engine.createStream((log) => log.level >= LogLevel.WARN);
stream.on('data', (logEntry) => {
	console.log('New log:', logEntry);
});
```

##### clear()

Clear all logs.

```javascript
await engine.clear();
```

##### getCount()

Get total log count.

```javascript
const count = await engine.getCount();
```

##### export(format)

Export logs.

```javascript
// JSON export
const json = await engine.export('json');

// CSV export
const csv = await engine.export('csv');
```

## Query Builder

Build complex queries with the QueryBuilder.

### Methods

#### functionName(name)

Filter by function name.

```javascript
query.functionName('myFunction');
```

#### level(level)

Filter by log level.

```javascript
query.level(LogLevel.ERROR);
```

#### minLevel(level)

Filter by minimum log level.

```javascript
query.minLevel(LogLevel.WARN);
```

#### timeRange(startTime, endTime)

Filter by time range.

```javascript
const start = new Date('2024-01-01');
const end = new Date('2024-01-02');
query.timeRange(start, end);
```

#### errorsOnly()

Filter errors only.

```javascript
query.errorsOnly();
```

#### durationRange(minDuration, maxDuration)

Filter by duration range.

```javascript
query.durationRange(10, 1000); // 10ms to 1000ms
```

#### metadata(key, value)

Filter by metadata.

```javascript
query.metadata('userId', '123');
```

#### searchFunctionName(pattern)

Search in function names (regex).

```javascript
query.searchFunctionName('User.*');
```

#### filter(fn)

Custom filter function.

```javascript
query.filter((log) => log.metadata?.userId === '123');
```

#### limit(count)

Limit results.

```javascript
query.limit(10);
```

#### sort(field, direction)

Sort results.

```javascript
query.sort('timestamp', 'desc');
query.sort('duration', 'asc');
```

#### execute()

Execute the query.

```javascript
const results = await query.execute();
```

### Example

```javascript
const results = await engine
	.query()
	.functionName('UserService')
	.minLevel(LogLevel.WARN)
	.durationRange(50, 1000)
	.timeRange(startTime, endTime)
	.sort('timestamp', 'desc')
	.limit(50)
	.execute();
```

## Storage Adapters

### InMemoryStorage

In-memory storage (default).

```javascript
import { InMemoryStorage } from './src/index.js';

const storage = new InMemoryStorage();
const engine = new LogEngine({ storage });
```

### FileStorage

File-based storage.

```javascript
import { FileStorage } from './src/index.js';

const storage = new FileStorage({
	filePath: './logs/app.log.json',
	maxFileSize: 10 * 1024 * 1024, // 10MB
});
const engine = new LogEngine({ storage });
```

**Options:**

- `filePath` - Path to log file (default: `./logs/log-engine.json`)
- `maxFileSize` - Maximum file size in bytes (default: 10MB)

### MongoDBStorage

MongoDB storage.

```javascript
import { MongoDBStorage } from './src/index.js';

const storage = new MongoDBStorage({
	connectionString: 'mongodb://localhost:27017',
	databaseName: 'logengine',
	collectionName: 'logs',
});
const engine = new LogEngine({ storage });
```

**Options:**

- `connectionString` - MongoDB connection string
- `databaseName` - Database name (default: `logengine`)
- `collectionName` - Collection name (default: `logs`)

**Additional Methods:**

##### queryMongo(mongoQuery, options)

Execute MongoDB query.

```javascript
const results = await storage.queryMongo(
	{ level: 3 },
	{ sort: { timestamp: -1 }, limit: 10 }
);
```

##### aggregate(pipeline)

Execute aggregation pipeline.

```javascript
const results = await storage.aggregate([
	{ $match: { level: 3 } },
	{ $group: { _id: '$functionName', count: { $sum: 1 } } },
]);
```

## Decorators

### @logFunction(options)

Automatically log function calls.

```javascript
import { logFunction, setDefaultEngine } from './src/index.js';

setDefaultEngine(engine);

class MyService {
	@logFunction({ name: 'MyService.myMethod' })
	async myMethod(arg1, arg2) {
		return arg1 + arg2;
	}
}
```

**Options:**

- `name` - Function name (default: auto-generated)
- `engine` - LogEngine instance (default: uses `setDefaultEngine`)
- `logEntry` - Log entry (default: `true`)
- `logExit` - Log exit (default: `true`)
- `metadata` - Additional metadata

### @logClass(options)

Automatically log all methods in a class.

```javascript
import { logClass } from './src/index.js';

@logClass({ namePrefix: 'UserService' })
class UserService {
	async getUser(id) {
		return { id, name: `User ${id}` };
	}

	async updateUser(id, data) {
		return { id, ...data };
	}
}
```

**Options:**

- `namePrefix` - Prefix for function names
- `engine` - LogEngine instance
- `logEntry` - Log entry (default: `true`)
- `logExit` - Log exit (default: `true`)
- `metadata` - Additional metadata

## Log Forwarding

Forward logs to other systems.

```javascript
import { LogForwarder } from './src/index.js';

const forwarder = new LogForwarder(engine, {
	enabled: true,
	batchSize: 100,
	batchInterval: 5000,
});

// Add forwarding target
forwarder.addTarget({
	name: 'primary-forward',
	url: 'http://log-server.example.com:12201/gelf',
	format: 'gelf',
	compress: true,
	headers: { 'X-API-Key': 'secret' },
});

forwarder.start();
```

**Target Options:**

- `name` - Target name
- `url` - Target URL
- `format` - Format (`gelf` or `json`, default: `gelf`)
- `compress` - Enable compression (default: `false`)
- `method` - HTTP method (default: `POST`)
- `headers` - Custom headers
- `timeout` - Request timeout (default: 5000ms)
- `retryOnError` - Retry on error (default: `false`)
- `callback` - Custom callback function

## Alert Manager

Configure alerts based on log patterns.

```javascript
import { AlertManager } from './src/index.js';

const alertManager = new AlertManager(engine, {
	enabled: true,
	checkInterval: 10000,
});

// Simple alert
alertManager.addRule({
	name: 'Error Alert',
	condition: {
		field: 'error',
		operator: '!=',
		value: null,
	},
	action: {
		type: 'webhook',
		url: 'https://hooks.slack.com/...',
	},
	cooldown: 60000, // 1 minute
});

// Aggregate alert
alertManager.addRule({
	name: 'High Error Rate',
	condition: {
		aggregate: {
			errorsOnly: true,
			timeRange: 60000, // 1 minute
			operator: '>',
			threshold: 10,
		},
	},
	action: {
		type: 'webhook',
		url: 'https://hooks.slack.com/...',
	},
});

alertManager.on('alert', ({ rule, logEntry }) => {
	console.log(`Alert: ${rule.name}`);
});

alertManager.start();
```

**Condition Operators:**

- `==`, `===` - Equal
- `!=`, `!==` - Not equal
- `>`, `>=` - Greater than/equal
- `<`, `<=` - Less than/equal
- `contains` - String contains
- `matches` - Regex match

**Action Types:**

- `webhook` - HTTP POST to URL
- `email` - Send email (requires email library)
- `function` - Custom function
