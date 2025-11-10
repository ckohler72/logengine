<!-- @format -->

# LogEngine User Guide

Complete guide to using LogEngine for log collection and analysis.

## Table of Contents

- [Getting Started](#getting-started)
- [Basic Usage](#basic-usage)
- [Server Mode](#server-mode)
- [Sending Logs](#sending-logs)
- [Searching Logs](#searching-logs)
- [Web Interface](#web-interface)
- [Advanced Features](#advanced-features)
- [Best Practices](#best-practices)

## Getting Started

### Installation

```bash
npm install
```

### Quick Start

1. **Start the server:**

```bash
npm start
```

The server starts on `http://localhost:12201` by default.

2. **Access the web interface:**

Open `http://localhost:12201/web` in your browser.

3. **Send a test log:**

```bash
curl -X POST http://localhost:12201/gelf \
  -H "Content-Type: application/json" \
  -d '{
    "version": "1.1",
    "host": "test-app",
    "short_message": "Hello from LogEngine",
    "level": 6,
    "timestamp": '$(date +%s)',
    "_function_name": "test.hello"
  }'
```

## Basic Usage

### Programmatic Usage

```javascript
import { LogEngine, LogLevel } from './src/index.js';

// Create engine
const engine = new LogEngine({
	minLevel: LogLevel.INFO, // Only affects filtering/searching, not storage
	maxEntries: 10000,
});

// Log a function call
await engine.log('myFunction', {
	level: LogLevel.INFO,
	args: [1, 2, 3],
	result: 6,
	duration: 0.5,
});

// Query logs
const logs = await engine.getLogsByFunction('myFunction');
```

### Using Decorators

```javascript
import { LogEngine, setDefaultEngine, logFunction } from './src/index.js';

const engine = new LogEngine();
setDefaultEngine(engine);

class Calculator {
	@logFunction({ name: 'Calculator.add' })
	async add(a, b) {
		return a + b;
	}
}

const calc = new Calculator();
await calc.add(5, 3); // Automatically logged
```

## Server Mode

### Starting the Server

```bash
# Default (in-memory storage)
npm start

# With file storage
STORAGE=file npm start

# With MongoDB storage
STORAGE=mongodb MONGO_URL=mongodb://localhost:27017 npm start
```

### Environment Variables

- `PORT` - Server port (default: `12201`)
- `HOST` - Server host (default: `0.0.0.0`)
- `STORAGE` - Storage type: `memory`, `file`, or `mongodb` (default: `memory`)
- `MONGO_URL` - MongoDB connection string
- `MONGO_DB` - MongoDB database name (default: `logengine`)
- `FORWARD_URL` - Optional log forwarding target
- `ALERT_WEBHOOK_URL` - Optional alert webhook URL

### Server Endpoints

- `POST /gelf` - Receive GELF logs
- `POST /gelf/batch` - Receive batch GELF logs
- `POST /logs` - Receive standard log entries
- `GET /api/search` - Search logs
- `GET /api/stats` - Get statistics
- `GET /api/preferences` - Get all preferences
- `GET /api/preferences/:key` - Get specific preference
- `POST /api/preferences` - Set single preference
- `PUT /api/preferences` - Update multiple preferences
- `POST /api/storage/reload` - Reload storage adapter
- `GET /health` - Health check
- `GET /web` or `GET /` - Web interface

## Sending Logs

### Via GELF Format

```javascript
import axios from 'axios';

const gelf = {
	version: '1.1',
	host: 'my-app',
	short_message: 'User logged in',
	level: 6, // INFO
	timestamp: Date.now() / 1000,
	_function_name: 'AuthService.login',
	_userId: '12345',
	_username: 'john.doe',
};

await axios.post('http://localhost:12201/gelf', gelf);
```

### Via Standard API

```javascript
import axios from 'axios';

await axios.post('http://localhost:12201/logs', {
	functionName: 'PaymentService.process',
	level: 'INFO',
	args: [{ userId: 123, amount: 99.99 }],
	result: { success: true, transactionId: 'tx-123' },
	duration: 45.2,
	metadata: {
		service: 'payment-api',
		version: '1.0.0',
	},
});
```

### From Node.js Application

```javascript
import {
	LogEngine,
	LogLevel,
	setDefaultEngine,
	logFunction,
} from './src/index.js';

const engine = new LogEngine({
	storage: new FileStorage({ filePath: './logs/app.log.json' }),
});

setDefaultEngine(engine);

@logClass({ namePrefix: 'MyService' })
class MyService {
	@logFunction()
	async processData(data) {
		// Your code here
		return result;
	}
}
```

## Searching Logs

### Via Web Interface

1. Open `http://localhost:12201/web`
2. Use the search form to filter logs
3. Click "View Details" on any log entry for full information

### Via API

```javascript
import axios from 'axios';

// Search errors
const response = await axios.get('http://localhost:12201/api/search', {
	params: {
		level: 'ERROR',
		errors: 'true',
		limit: 50,
		sort: 'timestamp',
		order: 'desc',
	},
});

console.log(response.data.results);
```

### Via Query Builder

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

## Web Interface

### Features

- **Search and Filter** - Filter logs by function name, level, time range, etc.
- **Real-time Viewing** - See logs as they arrive
- **Detailed View** - Click "View Details" to see full log information
- **Statistics** - View log counts and performance metrics in card format
- **Auto-Refresh** - Configurable auto-refresh dropdown (Off, 5s, 10s, 30s, 1m, 2m, 5m)
- **Settings Management** - Configure storage location, type, and preferences via UI
- **Dark Theme** - Modern dark theme interface
- **Default Behavior** - Shows last 50 log entries when no search criteria are set
- **Export** - Export logs to JSON or CSV (via API)

### Using the Interface

1. **Search:**

   - Enter function name (supports partial matches)
   - Select log level
   - Set time range
   - Filter errors only
   - Set result limit

2. **View Details:**

   - Click "View Details" on any log entry
   - See complete log information including:
     - Full error details and stack traces
     - Function arguments
     - Return values
     - Metadata
     - Raw JSON

3. **Statistics:**
   - View total log count
   - See error count
   - Check average duration

## Advanced Features

### Log Forwarding

Forward logs to other systems.

```javascript
import { LogForwarder } from './src/index.js';

const forwarder = new LogForwarder(engine, {
	enabled: true,
	batchSize: 100,
	batchInterval: 5000,
});

forwarder.addTarget({
	name: 'backup-forward',
	url: 'http://backup.example.com:12201/gelf',
	format: 'gelf',
	compress: true,
});

forwarder.start();
```

### Alerting

Set up alerts based on log patterns.

```javascript
import { AlertManager } from './src/index.js';

const alertManager = new AlertManager(engine);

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
	cooldown: 60000,
});

// Alert on high error rate
alertManager.addRule({
	name: 'High Error Rate',
	condition: {
		aggregate: {
			errorsOnly: true,
			timeRange: 60000,
			operator: '>',
			threshold: 10,
		},
	},
	action: {
		type: 'webhook',
		url: 'https://hooks.slack.com/...',
	},
});

alertManager.start();
```

### Real-time Streaming

Monitor logs in real-time.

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

### Performance Monitoring

Track function performance.

```javascript
// Get performance stats for a function
const stats = await engine.getPerformanceStats('UserService.getUser');
console.log('Average:', stats.averageDuration, 'ms');
console.log('P95:', stats.p95, 'ms');
console.log('P99:', stats.p99, 'ms');
```

## Best Practices

### 1. Use Meaningful Function Names

```javascript
// Good
_function_name: 'UserService.getUserById';

// Bad
_function_name: 'getUser';
```

### 2. Include Context in Metadata

```javascript
{
  _function_name: 'PaymentService.process',
  _userId: '12345',
  _orderId: 'order-678',
  _amount: '99.99',
  _currency: 'USD'
}
```

### 3. Set Appropriate Log Levels

- `DEBUG` - Detailed debugging information
- `INFO` - General informational messages
- `WARN` - Warning messages
- `ERROR` - Error messages
- `FATAL` - Fatal errors

**Note:** All logs are stored regardless of level. Log levels are used for filtering and categorization, not for controlling storage.

### 4. Use Structured Logging

```javascript
// Good - structured
{
  _function_name: 'AuthService.login',
  _userId: '123',
  _ip: '192.168.1.1',
  _success: 'true'
}

// Bad - unstructured
{
  message: 'User 123 logged in from 192.168.1.1 successfully'
}
```

### 5. Configure Storage Based on Needs

- **Development:** Use `InMemoryStorage` (fast, no persistence)
- **Production (small scale):** Use `FileStorage` (simple, persistent)
- **Production (large scale):** Use `MongoDBStorage` (scalable, queryable)

### 6. Set Reasonable Limits

```javascript
const engine = new LogEngine({
	maxEntries: 100000, // Adjust based on memory/storage
	minLevel: LogLevel.INFO, // Default filter level (all logs still stored)
});
```

### 7. Monitor Performance

```javascript
// Regularly check performance stats
const stats = await engine.getPerformanceStats();
if (stats.averageDuration > 1000) {
	console.warn('Slow operations detected');
}
```

### 8. Use Alerts for Critical Issues

```javascript
// Alert on database errors
alertManager.addRule({
	name: 'Database Errors',
	condition: {
		and: [
			{ field: 'functionName', operator: 'contains', value: 'Database' },
			{ field: 'error', operator: '!=', value: null },
		],
	},
	action: { type: 'webhook', url: '...' },
});
```

### 9. Export Logs Regularly

```javascript
// Export logs daily
const logs = await engine.export('json');
fs.writeFileSync(`logs-${Date.now()}.json`, logs);
```

### 10. Clean Up Old Logs

```javascript
// Clear logs older than 30 days
const thirtyDaysAgo = new Date();
thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

const oldLogs = await engine
	.query()
	.timeRange(new Date(0), thirtyDaysAgo)
	.execute();

// Remove old logs
for (const log of oldLogs) {
	await engine.storage.remove(log.id);
}
```

## Troubleshooting

### Logs Not Appearing

1. Check server is running: `curl http://localhost:12201/health`
2. Verify logs are being sent (check network tab)
3. Check browser console for errors
4. Verify storage is configured correctly

### Performance Issues

1. Reduce `maxEntries` if using in-memory storage
2. Use file or MongoDB storage for large volumes
3. Use `minLevel` in queries to filter logs when searching (all logs are still stored)
4. Use query limits when searching

### Missing Function Names

Ensure GELF messages include `_function_name`:

```javascript
{
  _function_name: 'MyService.myMethod',
  // ... other fields
}
```

### Storage Errors

- **File Storage:** Check file permissions and disk space
- **MongoDB:** Verify connection string and database access
- **Memory:** Monitor memory usage with large log volumes
