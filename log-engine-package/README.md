<!-- @format -->

# logengine-client

Client library for interacting with LogEngine server. Send logs, search, and manage preferences via HTTP API and GELF format.

## Installation

```bash
npm install logengine-client
```

## Quick Start

```javascript
import { LogClient, GELFBuilder } from 'logengine-client';

// Create client
const client = new LogClient({
	baseURL: 'http://localhost:12201',
	compress: true, // Use gzip compression (default)
	source: 'my-api-service', // Optional: default source for all logs from this client
});

// Send a log via HTTP API
await client.log('UserService.createUser', {
	level: 'INFO',
	source: 'api-v1', // Source identifier (site, API, service)
	args: [{ email: 'user@example.com' }],
	result: { id: '123' },
	duration: 45.2,
	metadata: { userId: 'admin-123' },
});

// Send a GELF message
await client.sendGELF({
	version: '1.1',
	host: 'my-app',
	short_message: 'User logged in',
	level: 6,
	_function_name: 'AuthService.login',
	_userId: '12345',
});

// Search logs
const results = await client.search({
	level: 'ERROR',
	limit: 50,
	sort: 'timestamp',
	order: 'desc',
});

// Get statistics
const stats = await client.getStats();
```

## API Reference

### LogClient

Main client class for interacting with LogEngine server.

#### Constructor

```javascript
const client = new LogClient(options);
```

**Options:**

- `baseURL` - Server URL (default: `http://localhost:12201`)
- `url` - Alias for `baseURL`
- `timeout` - Request timeout in ms (default: `30000`)
- `compress` - Use gzip compression for GELF (default: `true`)
- `source` - Default source identifier for all logs from this client (optional)

#### Methods

##### log(functionName, options)

Send a log entry via HTTP API.

```javascript
await client.log('MyService.myMethod', {
	level: 'INFO',
	args: [1, 2, 3],
	result: { success: true },
	duration: 45.2,
	error: null,
	metadata: { userId: '123' },
	timestamp: new Date().toISOString(),
});
```

**Options:**

- `level` - Log level: `'DEBUG'`, `'INFO'`, `'WARN'`, `'ERROR'`, `'FATAL'` (default: `'INFO'`)
- `source` - Source identifier (site, API, service name) for multi-site tracking (optional)
- `args` - Function arguments (default: `[]`)
- `result` - Function result (default: `null`)
- `error` - Error object (default: `null`)
- `duration` - Execution duration in ms (default: `null`)
- `metadata` - Additional metadata object (default: `{}`)
- `timestamp` - ISO timestamp string (default: current time)

##### sendGELF(gelfMessage)

Send a single GELF message.

```javascript
await client.sendGELF({
	version: '1.1',
	host: 'my-app',
	short_message: 'Processing request',
	level: 6,
	_function_name: 'RequestHandler.process',
	_userId: '12345',
});
```

##### sendGELFBatch(gelfMessages)

Send multiple GELF messages in a batch.

```javascript
await client.sendGELFBatch([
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
		level: 4,
		_function_name: 'Service.method2',
	},
]);
```

##### search(options)

Search and filter logs.

```javascript
const results = await client.search({
	function: 'UserService',
	level: 'ERROR',
	minLevel: 'WARN',
	from: '2024-01-01T00:00:00Z',
	to: '2024-01-02T00:00:00Z',
	errors: true,
	search: 'Payment',
	limit: 50,
	sort: 'timestamp',
	order: 'desc',
});
```

**Options:**

- `function` - Filter by function name (exact match)
- `source` - Filter by source (exact or partial match)
- `searchSource` - Search in source names (partial match)
- `level` - Filter by log level
- `minLevel` - Minimum log level
- `from` - Start time (ISO 8601)
- `to` - End time (ISO 8601)
- `errors` - Filter errors only (`true`/`false`)
- `search` - Search in function names (regex)
- `searchArgs` - Search in function arguments (deep search)
- `searchMetadata` - Search in metadata (deep search)
- `searchData` - Search in both args and metadata
- `metadataKey` - Metadata key for filtering (requires `metadataValue`)
- `metadataValue` - Metadata value for filtering (requires `metadataKey`)
- `limit` - Maximum results
- `sort` - Sort field (default: `'timestamp'`)
- `order` - Sort order: `'asc'` or `'desc'` (default: `'desc'`)

**Returns:**

```javascript
{
	total: 150,
	results: [...],
	query: {...}
}
```

##### getStats()

Get statistics about stored logs.

```javascript
const stats = await client.getStats();
// Returns: { count: 1000, stats: { ... } }
```

##### getPreferences()

Get all system preferences.

```javascript
const prefs = await client.getPreferences();
```

##### getPreference(key)

Get a specific preference value.

```javascript
const storageType = await client.getPreference('storageType');
```

##### setPreference(key, value)

Set a single preference.

```javascript
await client.setPreference('maxEntries', 200000);
```

##### updatePreferences(preferences)

Update multiple preferences at once.

```javascript
await client.updatePreferences({
	logFilePath: './logs/new-path.json',
	maxEntries: 200000,
	minLevel: 'INFO',
});
```

##### health()

Health check.

```javascript
const health = await client.health();
// Returns: { status: 'ok', timestamp: '...' }
```

### GELFBuilder

Helper class for building GELF messages.

```javascript
import { GELFBuilder } from 'logengine-client';

const builder = new GELFBuilder();

const gelf = builder
	.host('my-app')
	.shortMessage('User logged in')
	.levelName('INFO')
	.functionName('AuthService.login')
	.field('userId', '12345')
	.field('username', 'john.doe')
	.duration(45.2)
	.build();

await client.sendGELF(gelf);
```

**Methods:**

- `.host(hostname)` - Set host
- `.shortMessage(message)` - Set short message
- `.fullMessage(message)` - Set full message
- `.level(level)` - Set GELF level (0-7)
- `.levelName(name)` - Set level by name (DEBUG, INFO, WARN, ERROR, FATAL)
- `.timestamp(ts)` - Set timestamp
- `.functionName(name)` - Set function name
- `.source(sourceName)` - Set source identifier (site, API, service)
- `.service(serviceName)` - Set service name (alias for source)
- `.api(apiName)` - Set API name (alias for source)
- `.field(name, value)` - Add custom field
- `.fields(obj)` - Add multiple fields
- `.error(error)` - Set error information
- `.duration(ms)` - Set duration in milliseconds
- `.args(args)` - Set function arguments
- `.result(result)` - Set function result
- `.build()` - Build the GELF message
- `.reset()` - Reset the builder

## Examples

### Express Middleware

```javascript
import express from 'express';
import { LogClient } from 'logengine-client';

const app = express();
const logClient = new LogClient({ baseURL: 'http://localhost:12201' });

app.use(async (req, res, next) => {
	const startTime = Date.now();

	res.on('finish', async () => {
		const duration = Date.now() - startTime;
		await logClient.log(`HTTP.${req.method}.${req.path}`, {
			level:
				res.statusCode >= 500
					? 'ERROR'
					: res.statusCode >= 400
					? 'WARN'
					: 'INFO',
			source: 'api-v1', // Identify this API instance
			metadata: {
				method: req.method,
				path: req.path,
				statusCode: res.statusCode,
				ip: req.ip,
			},
			duration,
		});
	});

	next();
});
```

### Using GELFBuilder

```javascript
import { LogClient, GELFBuilder } from 'logengine-client';

const client = new LogClient();
const builder = new GELFBuilder();

// Build and send a log
const gelf = builder
	.host('payment-service')
	.shortMessage('Payment processed')
	.levelName('INFO')
	.functionName('PaymentService.process')
	.source('payment-api') // Set source identifier
	.fields({
		orderId: 'ORD-12345',
		userId: 'user-789',
		amount: '99.99',
		currency: 'USD',
	})
	.duration(120.5)
	.build();

await client.sendGELF(gelf);
```

### Error Logging

```javascript
try {
	await processPayment(orderData);
} catch (error) {
	await client.log('PaymentService.process', {
		level: 'ERROR',
		args: [orderData],
		error: error,
		metadata: {
			orderId: orderData.id,
			retryCount: 3,
		},
	});
}
```

### Batch Logging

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

await client.sendGELFBatch(logs);
```

### Searching Logs

```javascript
// Search for errors in the last hour
const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

const results = await client.search({
	level: 'ERROR',
	source: 'api-v1', // Filter by source
	from: oneHourAgo,
	errors: true,
	limit: 100,
	sort: 'timestamp',
	order: 'desc',
});

console.log(`Found ${results.total} errors`);

// Search across multiple sources
const allResults = await client.search({
	searchSource: 'api', // Partial match - finds "api-v1", "api-v2", etc.
	level: 'ERROR',
	limit: 100,
});
```

## GELF Level Mapping

| GELF Level | Level Name | Description             |
| ---------- | ---------- | ----------------------- |
| 7          | DEBUG      | Detailed debugging info |
| 6          | INFO       | General informational   |
| 5          | NOTICE     | Notice messages         |
| 4          | WARN       | Warning messages        |
| 3          | ERROR      | Error conditions        |
| 2          | CRITICAL   | Critical errors         |
| 1          | ALERT      | Alert conditions        |
| 0          | EMERGENCY  | Emergency conditions    |

## Requirements

- Node.js >= 18.0.0
- LogEngine server running (see main LogEngine repository)

## License

MIT
