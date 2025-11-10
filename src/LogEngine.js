/** @format */

import { LogLevel } from './LogLevel.js';
import { InMemoryStorage } from './storage/InMemoryStorage.js';
import { QueryBuilder } from './QueryBuilder.js';
import { StreamManager } from './StreamManager.js';

/**
 * Main LogEngine class for collecting and managing function logs
 */
export class LogEngine {
	constructor(options = {}) {
		this.config = {
			minLevel: options.minLevel ?? LogLevel.DEBUG,
			maxEntries: options.maxEntries ?? 10000,
			enablePerformanceTracking: options.enablePerformanceTracking ?? true,
			enableStackTrace: options.enableStackTrace ?? true,
			storage: options.storage ?? new InMemoryStorage(),
			enableStreaming: options.enableStreaming ?? true,
			...options,
		};

		this.storage = this.config.storage;
		// QueryBuilder is created fresh for each query() call to avoid filter accumulation
		this.streamManager = this.config.enableStreaming
			? new StreamManager()
			: null;

		this._entryCount = 0;
	}

	/**
	 * Log a function call
	 */
	async log(functionName, options = {}) {
		const {
			level = LogLevel.INFO,
			args = [],
			result = null,
			error = null,
			duration = null,
			metadata = {},
			timestamp = new Date(),
			stackTrace = null,
			source = null, // Source identifier (site, API, service name, etc.)
		} = options;

		// Store all logs regardless of level - minLevel is only used for querying/filtering
		// This ensures we collect all logs and can filter them when searching

		const logEntry = {
			id: this._generateId(),
			functionName,
			level,
			levelName: LogLevel.getName(level),
			timestamp,
			source: source || null, // Source identifier for multi-site/API tracking
			args: this._sanitizeArgs(args),
			result: this._sanitizeResult(result),
			error: error
				? {
						message: error.message,
						stack: error.stack,
						name: error.name,
				  }
				: null,
			duration,
			metadata,
			stackTrace: this.config.enableStackTrace
				? stackTrace || new Error().stack
				: null,
		};

		// Store the log entry
		await this.storage.store(logEntry);

		// Emit to streams if enabled
		if (this.streamManager) {
			this.streamManager.emit('log', logEntry);
		}

		// Enforce max entries limit
		this._entryCount++;
		if (this._entryCount > this.config.maxEntries) {
			await this._cleanupOldEntries();
		}

		return logEntry;
	}

	/**
	 * Log function entry
	 */
	async logEntry(functionName, args = [], metadata = {}) {
		return this.log(functionName, {
			level: LogLevel.DEBUG,
			args,
			metadata: { ...metadata, phase: 'entry' },
		});
	}

	/**
	 * Log function exit
	 */
	async logExit(functionName, result = null, duration = null, metadata = {}) {
		return this.log(functionName, {
			level: LogLevel.DEBUG,
			result,
			duration,
			metadata: { ...metadata, phase: 'exit' },
		});
	}

	/**
	 * Log function error
	 */
	async logError(functionName, error, args = [], metadata = {}) {
		return this.log(functionName, {
			level: LogLevel.ERROR,
			error,
			args,
			metadata: { ...metadata, phase: 'error' },
		});
	}

	/**
	 * Query logs - create a new QueryBuilder instance each time to avoid filter accumulation
	 */
	query() {
		return new QueryBuilder(this.storage);
	}

	/**
	 * Get all logs
	 */
	async getAllLogs() {
		return this.storage.getAll();
	}

	/**
	 * Get logs by function name
	 */
	async getLogsByFunction(functionName) {
		return this.query().functionName(functionName).execute();
	}

	/**
	 * Get logs by level
	 */
	async getLogsByLevel(level) {
		return this.query().level(level).execute();
	}

	/**
	 * Get logs in time range
	 */
	async getLogsInRange(startTime, endTime) {
		return this.query().timeRange(startTime, endTime).execute();
	}

	/**
	 * Get performance statistics
	 */
	async getPerformanceStats(functionName = null) {
		const logs = functionName
			? await this.getLogsByFunction(functionName)
			: await this.getAllLogs();

		const logsWithDuration = logs.filter((log) => log.duration !== null);

		if (logsWithDuration.length === 0) {
			return {
				count: 0,
				totalDuration: 0,
				averageDuration: 0,
				minDuration: 0,
				maxDuration: 0,
			};
		}

		const durations = logsWithDuration.map((log) => log.duration);
		const totalDuration = durations.reduce((sum, d) => sum + d, 0);
		const averageDuration = totalDuration / durations.length;
		const minDuration = Math.min(...durations);
		const maxDuration = Math.max(...durations);

		return {
			count: logsWithDuration.length,
			totalDuration,
			averageDuration,
			minDuration,
			maxDuration,
			p50: this._percentile(durations, 50),
			p95: this._percentile(durations, 95),
			p99: this._percentile(durations, 99),
		};
	}

	/**
	 * Create a stream for real-time log monitoring
	 */
	createStream(filter = null) {
		if (!this.streamManager) {
			throw new Error('Streaming is not enabled');
		}
		return this.streamManager.createStream(filter);
	}

	/**
	 * Clear all logs
	 */
	async clear() {
		await this.storage.clear();
		this._entryCount = 0;
	}

	/**
	 * Get log count
	 */
	async getCount() {
		return this.storage.count();
	}

	/**
	 * Export logs
	 */
	async export(format = 'json') {
		const logs = await this.getAllLogs();

		switch (format.toLowerCase()) {
			case 'json':
				return JSON.stringify(logs, null, 2);
			case 'csv':
				return this._exportToCSV(logs);
			default:
				throw new Error(`Unsupported export format: ${format}`);
		}
	}

	/**
	 * Generate unique ID for log entry
	 */
	_generateId() {
		return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
	}

	/**
	 * Sanitize function arguments for logging
	 */
	_sanitizeArgs(args) {
		// Handle non-array values
		if (!Array.isArray(args)) {
			if (args === null || args === undefined) {
				return [];
			}
			// If args is not an array, wrap it
			args = [args];
		}

		return args.map((arg) => {
			try {
				// Handle circular references and large objects
				if (typeof arg === 'object' && arg !== null) {
					const str = JSON.stringify(arg);
					if (str.length > 1000) {
						return { _truncated: true, _type: typeof arg, _length: str.length };
					}
				}
				return arg;
			} catch (e) {
				return { _error: 'Could not serialize argument', _type: typeof arg };
			}
		});
	}

	/**
	 * Sanitize function result for logging
	 */
	_sanitizeResult(result) {
		try {
			if (typeof result === 'object' && result !== null) {
				const str = JSON.stringify(result);
				if (str.length > 5000) {
					return {
						_truncated: true,
						_type: typeof result,
						_length: str.length,
					};
				}
			}
			return result;
		} catch (e) {
			return { _error: 'Could not serialize result', _type: typeof result };
		}
	}

	/**
	 * Cleanup old entries when max entries is reached
	 */
	async _cleanupOldEntries() {
		const allLogs = await this.storage.getAll();
		if (allLogs.length > this.config.maxEntries) {
			// Sort by timestamp and remove oldest
			const sorted = allLogs.sort(
				(a, b) => new Date(a.timestamp) - new Date(b.timestamp)
			);
			const toRemove = sorted.slice(0, allLogs.length - this.config.maxEntries);
			for (const entry of toRemove) {
				await this.storage.remove(entry.id);
			}
			this._entryCount = this.config.maxEntries;
		}
	}

	/**
	 * Calculate percentile
	 */
	_percentile(arr, p) {
		const sorted = [...arr].sort((a, b) => a - b);
		const index = Math.ceil((p / 100) * sorted.length) - 1;
		return sorted[index] || 0;
	}

	/**
	 * Export logs to CSV format
	 */
	_exportToCSV(logs) {
		if (logs.length === 0) return '';

		const headers = [
			'id',
			'functionName',
			'level',
			'timestamp',
			'duration',
			'hasError',
		];
		const rows = logs.map((log) => [
			log.id,
			log.functionName,
			log.levelName,
			log.timestamp.toISOString(),
			log.duration || '',
			log.error ? 'true' : 'false',
		]);

		return [
			headers.join(','),
			...rows.map((row) =>
				row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
			),
		].join('\n');
	}
}
