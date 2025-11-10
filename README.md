<!-- @format -->

# LogEngine - Centralized Log Collection Engine

A comprehensive, production-ready log collection engine for Node.js. Collect, store, search, and analyze logs from multiple sources with GELF support, HTTP API, web interface, and real-time monitoring.

## Table of Contents

- [Features](#features)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Configuration](#configuration)
- [Integration Methods](#integration-methods)
  - [GELF Format](#gelf-format)
  - [HTTP API](#http-api)
  - [JavaScript SDK](#javascript-sdk)
- [API Reference](#api-reference)
- [Storage Adapters](#storage-adapters)
- [Querying Logs](#querying-logs)
- [Web Interface](#web-interface)
- [Advanced Features](#advanced-features)
  - [Log Forwarding](#log-forwarding)
  - [Alerting](#alerting)
  - [Real-time Streaming](#real-time-streaming)
- [Scalability](#scalability)
- [Best Practices](#best-practices)
- [Examples](#examples)
- [Requirements](#requirements)
- [License](#license)

## Features

- 🎯 **GELF Support** - Full GELF format support for log ingestion
- 🌐 **HTTP API Server** - RESTful API for sending and querying logs
- 🖥️ **Web Interface** - Beautiful web UI for searching and visualizing logs
- 📊 **Performance Tracking** - Track execution time, percentiles (P50, P95, P99)
- 🔍 **Advanced Querying** - Powerful query builder for filtering and searching logs
- 💾 **Flexible Storage** - In-memory, file-based, and MongoDB storage adapters
- 📡 **Real-time Streaming** - Stream logs in real-time with custom filters
- 🔔 **Alerting System** - Configure alerts based on log patterns
- 📤 **Log Forwarding** - Forward logs to other systems
- 🎨 **Multiple Log Levels** - DEBUG, INFO, WARN, ERROR, FATAL
- 🚀 **Production Ready** - Error handling, circular reference protection, size limits

## Installation

```bash
npm install
```

## Quick Start

### Start the Log Server

```bash
npm start
```

The server will start on `http://localhost:12201` with:
- GELF input endpoint: `POST /gelf`
- Log input endpoint: `POST /logs`
- Search API: `GET /api/search`
- Web interface: `http://localhost:12201/web` or `http://localhost:12201/`

### Send Your First Log

**Via GELF Format:**
```bash
curl -X POST http://localhost:12201/gelf \
  -H "Content-Type: application/json" \
  -d '{
    "version": "1.1",
    "host": "my-app",
    "short_message": "Hello from LogEngine",
    "level": 6,
    "_function_name": "test.hello"
  }'
```

**Via HTTP API:**
```bash
curl -X POST http://localhost:12201/logs \
  -H "Content-Type: application/json" \
  -d '{
    "functionName": "test.hello",
    "level": "INFO",
    "message": "Hello from LogEngine"
  }'
```

## Configuration

### Environment Variables

```bash
# Server Configuration
PORT=12201                    # Server port (default: 12201)
HOST=0.0.0.0                  # Server host (default: 0.0.0.0)

# Storage Configuration
STORAGE=file                  # Storage type: file, memory, mongodb
LOG_FILE_PATH=./logs/app.json # File path (file storage only)
MONGO_URL=mongodb://localhost:27017  # MongoDB connection (mongodb storage)
MONGO_DB=logengine            # MongoDB database name

# Engine Configuration
MAX_ENTRIES=100000            # Maximum log entries to keep
MIN_LEVEL=DEBUG               # Default minimum log level for filtering (all logs are stored)
ENABLE_PERFORMANCE=true        # Track performance metrics
ENABLE_STACK_TRACE=true       # Include stack traces
ENABLE_STREAMING=true         # Enable real-time streaming

# Optional Features
FORWARD_URL=http://other-log-server:12201/gelf  # Forward logs to another system
ALERT_WEBHOOK_URL=https://hooks.slack.com/... # Webhook for alerts
```

### Preferences API

Preferences can be managed via the API or web UI. Environment variables override preferences.

**Get all preferences:**
```bash
curl http://localhost:12201/api/preferences
```

**Update preferences:**
```bash
curl -X PUT http://localhost:12201/api/preferences \
  -H "Content-Type: application/json" \
  -d '{
    "logFilePath": "./logs/new-path.json",
    "storageType": "file",
    "maxEntries": 200000
  }'
```

**Available preferences:**
- `logFilePath` - Log file location (file storage only)
- `storageType` - Storage backend: `file`, `memory`, or `mongodb`
- `maxEntries` - Maximum number of log entries to keep
- `minLevel` - Default minimum log level for filtering (DEBUG, INFO, WARN, ERROR, FATAL)
- `enablePerformanceTracking` - Track performance metrics (true/false)
- `enableStackTrace` - Include stack traces (true/false)
- `enableStreaming` - Enable real-time streaming (true/false)
- `autoRefresh` - Auto-refresh enabled in UI (true/false)
- `refreshInterval` - Auto-refresh interval in seconds (1-300)

## Integration Methods

### GELF Format

GELF is the recommended method for production applications. It's efficient, supports compression, and follows the standard GELF specification.

#### Basic GELF Message Format

```json
{
	"version": "1.1",
	"host": "my-app",
	"short_message": "User logged in",
	"level": 6,
	"timestamp": 1234567890.123,
	"_function_name": "AuthService.login",
	"_custom_field": "value"
}
```

#### GELF Level Mapping

| GELF Level | LogEngine Level | Description                                   |
| ---------- | --------------- | --------------------------------------------- |
| 7          | DEBUG           | Detailed debugging information                |
| 6          | INFO            | General informational messages                |
| 5          | NOTICE          | Notice messages                               |
| 4          | WARN            | Warning messages                              |
| 3          | ERROR           | Error conditions                              |
| 2          | FATAL           | Critical errors requiring immediate attention |
| 1          | ALERT           | Alert conditions                              |
| 0          | EMERGENCY       | Emergency conditions                           |

#### Sending GELF Logs

**HTTP POST (Single Message)**
```bash
curl -X POST http://localhost:12201/gelf \
  -H "Content-Type: application/json" \
  -d '{
    "version": "1.1",
    "host": "my-app",
    "short_message": "Processing request",
    "level": 6,
    "_function_name": "RequestHandler.process",
    "_userId": "12345"
  }'
```

**HTTP POST (Batch)**
```bash
curl -X POST http://localhost:12201/gelf \
  -H "Content-Type: application/json" \
  -d '[
    {
      "version": "1.1",
      "host": "my-app",
      "short_message": "Log 1",
      "level": 6,
      "_function_name": "Service.method1"
    },
    {
      "version": "1.1",
      "host": "my-app",
      "short_message": "Log 2",
      "level": 4,
      "_function_name": "Service.method2"
    }
  ]'
```

**Compressed GELF (Recommended for Production)**
```javascript
const zlib = require('zlib');
const axios = require('axios');

const gelfMessage = {
	version: '1.1',
	host: 'my-app',
	short_message: 'Processing request',
	level: 6,
	_function_name: 'RequestHandler.process',
};

const compressed = zlib.gzipSync(JSON.stringify(gelfMessage));

axios.post('http://localhost:12201/gelf', compressed, {
	headers: {
		'Content-Type': 'application/json',
		'Content-Encoding': 'gzip',
	},
});
```

#### GELF Custom Fields

Any field starting with `_` becomes a custom field:

```json
{
	"version": "1.1",
	"host": "my-app",
	"short_message": "Order processed",
	"level": 6,
	"_function_name": "OrderService.processOrder",
	"_orderId": "ORD-12345",
	"_userId": "user-789",
	"_amount": "99.99",
	"_paymentMethod": "credit-card"
}
```

### HTTP API

Simple JSON-based API for direct log submission.

#### Endpoint: `POST /logs`

**Request Body:**
```json
{
	"functionName": "UserService.createUser",
	"level": "INFO",
	"args": [{ "email": "user@example.com", "name": "John" }],
	"result": { "id": "123", "status": "created" },
	"duration": 45.2,
	"metadata": {
		"userId": "admin-123",
		"requestId": "req-abc"
	},
	"timestamp": "2024-01-01T12:00:00Z"
}
```

**Example:**
```bash
curl -X POST http://localhost:12201/logs \
  -H "Content-Type: application/json" \
  -d '{
    "functionName": "PaymentService.process",
    "level": "INFO",
    "args": [{"amount": 99.99, "currency": "USD"}],
    "result": {"transactionId": "txn-123"},
    "duration": 120.5,
    "metadata": {"userId": "user-456"}
  }'
```

**Level can be:**
- String: `"DEBUG"`, `"INFO"`, `"WARN"`, `"ERROR"`, `"FATAL"`
- Number: `0` (DEBUG), `1` (INFO), `2` (WARN), `3` (ERROR), `4` (FATAL)

### JavaScript SDK

Direct integration for Node.js applications.

```javascript
import { LogEngine, LogLevel, FileStorage } from './src/index.js';

// Create engine with file storage
const storage = new FileStorage({
	filePath: './logs/my-app.json',
});

const engine = new LogEngine({
	storage,
	minLevel: LogLevel.DEBUG,
});

// Log function calls
await engine.log('UserService.createUser', {
	level: LogLevel.INFO,
	args: [{ email: 'user@example.com' }],
	result: { id: '123' },
	duration: 45.2,
	metadata: { userId: 'admin-123' },
});

// Log errors
await engine.logError('PaymentService.process', error, [orderData], {
	orderId: 'ORD-123',
});
```

#### Using Decorators

```javascript
import { LogEngine, setDefaultEngine, logFunction, logClass } from './src/index.js';

const engine = new LogEngine();
setDefaultEngine(engine);

// Log individual functions
class Calculator {
	@logFunction({ name: 'Calculator.add' })
	async add(a, b) {
		return a + b;
	}
}

// Log entire class
@logClass({ namePrefix: 'UserService' })
class UserService {
	async getUser(id) {
		// Implementation
	}

	async updateUser(userId, userData) {
		// Implementation
	}
}
```

## API Reference

### HTTP API Endpoints

#### POST /gelf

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

#### POST /gelf/batch

Receive batch of GELF messages (same format as `/gelf` but expects array).

#### POST /logs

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

#### GET /api/search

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

**Note:** All logs are stored regardless of level. The `minLevel` parameter only affects filtering/searching, not storage. When no search criteria are provided, returns the most recent logs (default limit: 50).

#### GET /api/stats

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

#### GET /api/preferences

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

#### GET /api/preferences/:key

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

#### POST /api/preferences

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

#### PUT /api/preferences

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

#### POST /api/storage/reload

Manually reload the storage adapter. Useful after preference changes.

**Response:**
```json
{
	"success": true,
	"message": "Storage reloaded successfully"
}
```

#### GET /health

Health check endpoint.

**Response:**
```json
{
	"status": "ok",
	"timestamp": "2024-01-01T12:00:00.000Z"
}
```

## Storage Adapters

### In-Memory Storage

Fast but not persistent. Logs are lost on server restart.

```javascript
import { LogEngine, InMemoryStorage } from './src/index.js';

const engine = new LogEngine({
	storage: new InMemoryStorage(),
});
```

**Use cases:**
- Development and testing
- Temporary log collection
- High-performance scenarios where persistence isn't needed

### File Storage

Persistent, file-based storage. Good for small to medium deployments.

```javascript
import { LogEngine, FileStorage } from './src/index.js';

const engine = new LogEngine({
	storage: new FileStorage({
		filePath: './logs/app.log.json',
		maxFileSize: 10 * 1024 * 1024, // 10MB
	}),
});
```

**Options:**
- `filePath` - Path to log file (default: `./logs/log-engine.json`)
- `maxFileSize` - Maximum file size in bytes (default: 10MB)

**Use cases:**
- Small to medium deployments
- Single-server setups
- When MongoDB isn't available

### MongoDB Storage

Scalable for large deployments. Recommended for production.

```javascript
import { LogEngine, MongoDBStorage } from './src/index.js';

const engine = new LogEngine({
	storage: new MongoDBStorage({
		connectionString: 'mongodb://localhost:27017',
		databaseName: 'logengine',
		collectionName: 'logs',
	}),
});
```

**Options:**
- `connectionString` - MongoDB connection string
- `databaseName` - Database name (default: `logengine`)
- `collectionName` - Collection name (default: `logs`)

**Use cases:**
- Production deployments
- Large-scale log collection (millions of entries)
- Multi-server setups
- When advanced querying is needed

**MongoDB Indexes (Recommended):**
```javascript
// In MongoDB shell or via code:
db.logs.createIndex({ timestamp: -1 }); // For time-based queries
db.logs.createIndex({ functionName: 1 }); // For function name queries
db.logs.createIndex({ level: 1 }); // For level filtering
db.logs.createIndex({ "error": 1 }); // For error queries
db.logs.createIndex({ timestamp: -1, level: 1 }); // Compound index
```

## Querying Logs

### Basic Queries

```javascript
// Get logs by function name
const logs = await engine.getLogsByFunction('myFunction');

// Get logs by level
const errors = await engine.getLogsByLevel(LogLevel.ERROR);

// Get logs in time range
const recent = await engine.getLogsInRange(startTime, endTime);
```

### Advanced Queries with QueryBuilder

```javascript
// Multiple filters
const results = await engine
	.query()
	.functionName('Calculator.add')
	.minLevel(LogLevel.INFO)
	.durationRange(10, 1000)
	.sort('timestamp', 'desc')
	.limit(10)
	.execute();

// Error logs only
const errors = await engine.query().errorsOnly().sort('timestamp', 'desc').execute();

// Time range with filters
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

### QueryBuilder Methods

- `.functionName(name)` - Filter by function name
- `.level(level)` - Filter by exact level
- `.minLevel(level)` - Filter by minimum level
- `.errorsOnly()` - Filter errors only
- `.durationRange(min, max)` - Filter by duration range
- `.timeRange(from, to)` - Filter by time range
- `.searchFunctionName(pattern)` - Search function names (regex)
- `.sort(field, order)` - Sort results
- `.limit(n)` - Limit results
- `.filter(callback)` - Custom filter function
- `.execute()` - Execute query

## Web Interface

Access the web interface at `http://localhost:12201/web` or `http://localhost:12201/`

### Features

- **Search and Filter** - Search logs by function name, level, time range, errors
- **Detailed Log View** - Click any log entry to see full details
- **Real-time Statistics** - View total logs, error count, and average duration in card format
- **Auto-Refresh** - Configurable auto-refresh dropdown in header (Off, 5s, 10s, 30s, 1m, 2m, 5m)
- **Settings Management** - Configure storage location, type, and preferences via UI
- **Dark Theme** - Modern dark theme interface
- **Responsive Layout** - 25% sidebar for search, 75% main area for results

### Default Behavior

- Shows last 50 log entries when no search criteria are set
- Auto-refresh defaults to "Off"
- All logs are stored regardless of level setting

## Advanced Features

### Log Forwarding

Forward logs to other systems:

```javascript
import { LogEngine, LogForwarder } from './src/index.js';

const engine = new LogEngine();
const forwarder = new LogForwarder(engine, {
	enabled: true,
	batchSize: 100,
	batchInterval: 5000,
});

// Forward to another log server
forwarder.addTarget({
	name: 'primary-forward',
	url: 'http://log-server.example.com:12201/gelf',
	format: 'gelf',
	compress: true,
	headers: { 'X-API-Key': 'secret' },
});

forwarder.start();
```

### Alerting

Configure alerts based on log patterns:

```javascript
import { LogEngine, AlertManager } from './src/index.js';

const engine = new LogEngine();
const alertManager = new AlertManager(engine, {
	enabled: true,
	checkInterval: 10000,
});

// Alert on errors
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

// Alert on aggregate conditions (e.g., >10 errors per minute)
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
	console.log(`Alert triggered: ${rule.name}`);
});

alertManager.start();
```

### Real-time Streaming

Stream logs in real-time with custom filters:

```javascript
// Stream errors only
const errorStream = engine.createStream((log) => log.error !== null);

errorStream.on('data', (logEntry) => {
	console.log('Error:', logEntry.functionName, logEntry.error.message);
});

// Stream slow operations
const slowStream = engine.createStream(
	(log) => log.duration && log.duration > 100
);

slowStream.on('data', (logEntry) => {
	console.log('Slow:', logEntry.functionName, logEntry.duration + 'ms');
});
```

## Scalability

### Current Limitations

The current implementation has limitations for handling millions of log entries:

**FileStorage:**
- Loads all logs into memory - Not suitable for millions of entries
- Rewrites entire file on each save - Very slow for large datasets
- No indexing - All queries scan the entire dataset

**QueryBuilder:**
- Loads all logs before filtering - `getAll()` is called first, then filters are applied
- In-memory filtering - No database-level optimization
- No pagination - Limit is applied after loading everything

### Recommended Setup for Millions of Entries

**Use MongoDB Storage:**

```javascript
import { LogEngine } from './src/index.js';
import { MongoDBStorage } from './src/storage/MongoDBStorage.js';

const storage = new MongoDBStorage({
	connectionString: 'mongodb://localhost:27017',
	databaseName: 'logengine',
	collectionName: 'logs',
});

const engine = new LogEngine({ storage });
```

**Query Optimization:**
For large datasets, always:
1. **Use time ranges** - Limit queries to specific time periods
2. **Set reasonable limits** - Don't request more than needed
3. **Use specific filters** - Narrow down results before sorting

```javascript
// Good: Time-bounded query with limit
const logs = await engine
	.query()
	.timeRange(startTime, endTime)
	.level(LogLevel.ERROR)
	.sort('timestamp', 'desc')
	.limit(100)
	.execute();

// Bad: Loading all logs
const allLogs = await engine.getAllLogs(); // Don't do this!
```

**Performance Recommendations:**
1. Use time-based partitioning - Partition logs by date (daily/weekly collections)
2. Implement log rotation - Set `maxEntries` to prevent unbounded growth
3. Use MongoDB TTL indexes - Auto-delete logs older than a certain age
4. Optimize queries - Always include time ranges for large datasets
5. Consider caching - Cache frequently accessed statistics

**MongoDB TTL Index Example:**
```javascript
// Auto-delete logs older than 30 days
db.logs.createIndex(
	{ timestamp: 1 },
	{ expireAfterSeconds: 2592000 } // 30 days
);
```

**Current Capacity Estimates:**
- **InMemoryStorage**: ~10,000-100,000 entries (depends on RAM)
- **FileStorage**: ~10,000-50,000 entries (before performance degrades)
- **MongoDBStorage**: Millions+ entries (with proper indexes and queries)

## Best Practices

### 1. Use Meaningful Function Names

```javascript
// Good
_function_name: 'PaymentService.processPayment';
_function_name: 'UserService.validateEmail';

// Bad
_function_name: 'func1';
_function_name: 'process';
```

### 2. Include Context in Metadata

```javascript
{
	_function_name: 'OrderService.processOrder',
	_orderId: 'ORD-12345',
	_userId: 'user-789',
	_amount: '99.99',
	_paymentMethod: 'credit-card',
}
```

### 3. Set Appropriate Log Levels

- **DEBUG**: Detailed debugging information
- **INFO**: Normal application flow
- **WARN**: Potentially harmful situations
- **ERROR**: Error events that might still allow the app to continue
- **FATAL**: Very severe error events that might abort the program

**Important:** All logs are stored regardless of level. Log levels are used for filtering and categorization, not for controlling storage.

### 4. Use Structured Logging

```javascript
// Good - structured
{
	_function_name: 'PaymentService.process',
	_orderId: 'ORD-123',
	_amount: 99.99,
	_currency: 'USD',
}

// Bad - unstructured
{
	_message: 'Payment processed for order ORD-123, amount 99.99 USD',
}
```

### 5. Batch Logs When Possible

For high-volume applications, batch multiple logs in a single request:

```javascript
const logs = [
	{
		version: '1.1',
		host: 'app',
		short_message: 'Log 1',
		level: 6,
		_function_name: 'Service.method1',
	},
	{
		version: '1.1',
		host: 'app',
		short_message: 'Log 2',
		level: 6,
		_function_name: 'Service.method2',
	},
];

await fetch('http://localhost:12201/gelf', {
	method: 'POST',
	headers: { 'Content-Type': 'application/json' },
	body: JSON.stringify(logs),
});
```

### 6. Use Compression for Production

Always use gzip compression when sending GELF logs in production to reduce bandwidth:

```javascript
const zlib = require('zlib');
const compressed = zlib.gzipSync(JSON.stringify(gelfMessage));
```

### 7. Set Reasonable Limits

```javascript
const engine = new LogEngine({
	maxEntries: 100000, // Adjust based on memory/storage
	minLevel: LogLevel.INFO, // Default filter level (all logs still stored)
});
```

### 8. Monitor Performance

```javascript
const stats = await engine.getPerformanceStats();
if (stats.averageDuration > 1000) {
	console.warn('Slow operations detected');
}
```

## Examples

See the `examples/` directory:

- `basic-usage.js` - Basic usage examples
- `advanced-usage.js` - Advanced features
- `graylog-like.js` - GELF format usage examples

Run examples:

```bash
# Start server first
npm start

# In another terminal
node examples/graylog-like.js
```

### Node.js Express Middleware Example

```javascript
import express from 'express';
import axios from 'axios';
import { gzipSync } from 'zlib';

const app = express();
const LOG_ENGINE_URL = process.env.LOG_ENGINE_URL || 'http://localhost:12201';

// Middleware to log requests
app.use(async (req, res, next) => {
	const startTime = Date.now();

	res.on('finish', async () => {
		const duration = Date.now() - startTime;
		const gelf = {
			version: '1.1',
			host: 'api-server',
			short_message: `${req.method} ${req.path}`,
			level: res.statusCode >= 500 ? 3 : res.statusCode >= 400 ? 4 : 6,
			_function_name: `HTTP.${req.method}.${req.path}`,
			_method: req.method,
			_path: req.path,
			_statusCode: res.statusCode,
			_duration: duration,
			_ip: req.ip,
			_userAgent: req.get('user-agent'),
		};

		const compressed = gzipSync(JSON.stringify(gelf));
		await axios
			.post(`${LOG_ENGINE_URL}/gelf`, compressed, {
				headers: { 'Content-Encoding': 'gzip' },
			})
			.catch(console.error);
	});

	next();
});

app.listen(3000);
```

### Python Integration Example

```python
import requests
import json
import gzip
import time

LOG_ENGINE_URL = "http://localhost:12201/gelf"

def send_log(function_name, message, level=6, **kwargs):
    gelf = {
        "version": "1.1",
        "host": "python-app",
        "short_message": message,
        "level": level,
        "_function_name": function_name,
        "timestamp": time.time(),
        **{f"_{k}": v for k, v in kwargs.items()}
    }

    # Send compressed
    data = gzip.compress(json.dumps(gelf).encode('utf-8'))
    headers = {
        'Content-Type': 'application/json',
        'Content-Encoding': 'gzip'
    }

    requests.post(LOG_ENGINE_URL, data=data, headers=headers)

# Usage
send_log("PaymentService.process", "Processing payment", level=6,
         orderId="ORD-123", amount=99.99)
```

### Go Integration Example

```go
package main

import (
    "bytes"
    "compress/gzip"
    "encoding/json"
    "net/http"
    "time"
)

type GELFMessage struct {
    Version      string                 `json:"version"`
    Host         string                 `json:"host"`
    ShortMessage string                 `json:"short_message"`
    Level        int                    `json:"level"`
    Timestamp    float64                `json:"timestamp"`
    CustomFields map[string]interface{} `json:"-"`
}

func sendGELFLog(functionName, message string, level int, customFields map[string]interface{}) {
    gelf := GELFMessage{
        Version:      "1.1",
        Host:         "go-app",
        ShortMessage: message,
        Level:        level,
        Timestamp:    float64(time.Now().Unix()),
        CustomFields: make(map[string]interface{}),
    }

    gelf.CustomFields["_function_name"] = functionName

    // Merge custom fields
    for k, v := range customFields {
        gelf.CustomFields["_"+k] = v
    }

    jsonData, _ := json.Marshal(gelf)

    var buf bytes.Buffer
    gz := gzip.NewWriter(&buf)
    gz.Write(jsonData)
    gz.Close()

    req, _ := http.NewRequest("POST", "http://localhost:12201/gelf", &buf)
    req.Header.Set("Content-Type", "application/json")
    req.Header.Set("Content-Encoding", "gzip")

    client := &http.Client{}
    client.Do(req)
}
```

## Requirements

- Node.js >= 18.0.0
- ES Modules support
- MongoDB (optional, for MongoDB storage)

## License

MIT
