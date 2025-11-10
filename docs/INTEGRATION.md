<!-- @format -->

# LogEngine Integration Guide

This guide explains how to integrate your applications with the LogEngine logging system.

## Table of Contents

- [Overview](#overview)
- [Quick Start](#quick-start)
- [Integration Methods](#integration-methods)
  - [GELF Format](#gelf-format)
  - [HTTP API](#http-api)
  - [JavaScript SDK](#javascript-sdk)
- [Configuration](#configuration)
- [Log Levels](#log-levels)
- [Best Practices](#best-practices)
- [Examples](#examples)

## Overview

LogEngine is a centralized logging system that collects, stores, and analyzes function-level logs from your applications. It supports:

- **Multiple storage backends**: File, MongoDB, or In-Memory
- **Real-time log streaming**: Monitor logs as they happen
- **Powerful querying**: Search and filter logs by function, level, time, errors, etc.
- **Web interface**: View and analyze logs through a browser
- **GELF support**: Supports GELF format standard
- **RESTful API**: Easy integration with any application

## Quick Start

### 1. Start the LogEngine Server

```bash
cd LogEngine
npm install
npm start
```

The server will start on `http://localhost:12201` by default.

### 2. Choose Your Integration Method

- **GELF** (recommended for production): Send structured logs in GELF format
- **HTTP API**: Simple JSON POST requests
- **JavaScript SDK**: Direct integration for Node.js applications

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

- `7` = DEBUG
- `6` = INFO
- `5` = NOTICE
- `4` = WARN
- `3` = ERROR
- `2` = CRITICAL/FATAL
- `1` = ALERT
- `0` = EMERGENCY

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

For Node.js applications, use the LogEngine SDK directly.

#### Installation

```bash
npm install ./path/to/LogEngine
```

#### Basic Usage

```javascript
import { LogEngine, LogLevel, FileStorage } from 'log-engine';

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
import { logFunction, logClass, setDefaultEngine } from 'log-engine';

// Set default engine
setDefaultEngine(engine);

// Log individual function
@logFunction()
async function processOrder(orderData) {
  // Function implementation
  return result;
}

// Log entire class
@logClass()
class UserService {
  async createUser(userData) {
    // Implementation
  }

  async updateUser(userId, userData) {
    // Implementation
  }
}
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

### Storage Types

**File Storage** (Default)

- Persistent, file-based storage
- Good for small to medium deployments
- File location configurable via `LOG_FILE_PATH` or UI

**MongoDB Storage**

- Scalable for large deployments
- Requires MongoDB connection
- Supports millions of entries with proper indexes

**Memory Storage**

- Fast but not persistent
- Logs lost on server restart
- Good for testing/development

## Log Levels

LogEngine supports standard log levels:

| Level | Value | GELF Level | Description                                   |
| ----- | ----- | ---------- | --------------------------------------------- |
| DEBUG | 0     | 7          | Detailed debugging information                |
| INFO  | 1     | 6          | General informational messages                |
| WARN  | 2     | 4          | Warning messages                              |
| ERROR | 3     | 3          | Error conditions                              |
| FATAL | 4     | 2          | Critical errors requiring immediate attention |

**Important**:

- **All logs are stored regardless of level** - LogEngine collects everything
- The `MIN_LEVEL` setting only affects filtering/searching in the UI and API, not storage
- This ensures you never lose log data and can filter it when viewing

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
  "_function_name": "OrderService.create",
  "_orderId": "ORD-12345",
  "_userId": "user-789",
  "_amount": "99.99",
  "_currency": "USD"
}
```

### 3. Use Appropriate Log Levels

- **DEBUG**: Detailed diagnostic information
- **INFO**: Normal application flow
- **WARN**: Potentially harmful situations
- **ERROR**: Error events that might still allow the app to continue
- **FATAL**: Very severe error events that might abort the program

### 4. Include Error Details

```javascript
{
  "functionName": "PaymentService.process",
  "level": "ERROR",
  "error": {
    "message": "Payment gateway timeout",
    "name": "TimeoutError",
    "stack": "..."
  },
  "args": [orderData],
  "metadata": {
    "orderId": "ORD-123",
    "retryCount": 3
  }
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
	{
		version: '1.1',
		host: 'app',
		short_message: 'Log 3',
		level: 4,
		_function_name: 'Service.method3',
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

## Examples

### Node.js Express Middleware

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

### Python Integration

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

### Go Integration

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
    FunctionName string                 `json:"_function_name"`
    CustomFields map[string]interface{} `json:",inline"`
}

func SendLog(functionName, message string, level int, customFields map[string]interface{}) error {
    gelf := GELFMessage{
        Version:      "1.1",
        Host:         "go-app",
        ShortMessage: message,
        Level:        level,
        Timestamp:    float64(time.Now().Unix()),
        FunctionName: functionName,
    }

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
    _, err := client.Do(req)
    return err
}

// Usage
SendLog("OrderService.create", "Order created", 6, map[string]interface{}{
    "orderId": "ORD-123",
    "userId":  "user-456",
})
```

### Ruby Integration

```ruby
require 'net/http'
require 'json'
require 'zlib'

LOG_ENGINE_URL = URI('http://localhost:12201/gelf')

def send_log(function_name, message, level: 6, **kwargs)
  gelf = {
    version: "1.1",
    host: "ruby-app",
    short_message: message,
    level: level,
    _function_name: function_name,
    timestamp: Time.now.to_f
  }.merge(kwargs.transform_keys { |k| "_#{k}" })

  json_data = gelf.to_json
  compressed = Zlib::Deflate.deflate(json_data)

  http = Net::HTTP.new(LOG_ENGINE_URL.host, LOG_ENGINE_URL.port)
  request = Net::HTTP::Post.new(LOG_ENGINE_URL.path)
  request.body = compressed
  request['Content-Type'] = 'application/json'
  request['Content-Encoding'] = 'gzip'

  http.request(request)
end

# Usage
send_log("PaymentService.process", "Payment processed", level: 6,
         orderId: "ORD-123", amount: 99.99)
```

## Querying Logs

### Search API

**Endpoint**: `GET /api/search`

**Query Parameters:**

- `function` - Filter by function name (exact match)
- `level` - Filter by log level (DEBUG, INFO, WARN, ERROR, FATAL)
- `minLevel` - Minimum log level
- `from` - Start time (ISO 8601)
- `to` - End time (ISO 8601)
- `errors` - Filter errors only (`true`/`false`)
- `search` - Search in function names (regex)
- `limit` - Maximum results (default: 100)
- `sort` - Sort field (default: `timestamp`)
- `order` - Sort order (`asc` or `desc`, default: `desc`)

**Example:**

```bash
curl "http://localhost:12201/api/search?level=ERROR&limit=50&sort=timestamp&order=desc"
```

### Stats API

**Endpoint**: `GET /api/stats`

Returns total log count and performance statistics.

## Web Interface

Access the web interface at: `http://localhost:12201/web` or `http://localhost:12201/`

### Features

- **Search and Filter**: Search logs by function name, level, time range, errors
- **Detailed Log View**: Click any log entry to see full details
- **Real-time Statistics**: View total logs, error count, and average duration
- **Auto-Refresh**: Configurable auto-refresh in header (Off, 5s, 10s, 30s, 1m, 2m, 5m)
- **Settings Management**: Configure storage location, type, and preferences via UI
- **Dark Theme**: Modern dark theme interface
- **Responsive Layout**: 25% sidebar for search, 75% main area for results

### Default Behavior

- Shows last 50 log entries when no search criteria are set
- Auto-refresh defaults to "Off"
- All logs are stored regardless of level setting

## Error Handling

Always handle errors gracefully when sending logs:

```javascript
try {
  await sendLog(...);
} catch (error) {
  // Log to console as fallback, but don't break your application
  console.error('Failed to send log to LogEngine:', error);
}
```

## Performance Considerations

1. **Use async/await**: Don't block your application waiting for log submission
2. **Batch logs**: Send multiple logs in a single request when possible
3. **Use compression**: Always compress GELF messages in production
4. **Handle failures gracefully**: LogEngine failures shouldn't break your app
5. **Set reasonable limits**: Use `MAX_ENTRIES` to prevent unbounded growth

## Troubleshooting

### Logs not appearing

1. Check server is running: `curl http://localhost:12201/health`
2. Verify storage type and location in settings
3. Check browser console for errors
4. Verify log format matches expected structure

### Performance issues

1. Use MongoDB storage for large datasets
2. Set appropriate `MAX_ENTRIES` limit
3. Use time-based queries to limit result sets
4. Enable compression for GELF messages

## Support

For more information, see:

- [API Reference](./API.md)
- [User Guide](./GUIDE.md)
- [Scalability Guide](./SCALABILITY.md)
