import { LogLevel } from './LogLevel.js';

/**
 * Query builder for filtering and searching logs
 */
export class QueryBuilder {
	constructor(storage) {
		this.storage = storage;
		this.filters = [];
	}

	/**
	 * Filter by function name
	 */
	functionName(name) {
		this.filters.push((log) => log.functionName === name);
		return this;
	}

	/**
	 * Filter by source (site, API, service name, etc.)
	 * Supports exact match or partial match
	 */
	source(sourceName) {
		if (!sourceName || sourceName.trim() === '') {
			return this; // No filter if empty
		}
		const searchStr = sourceName.trim().toLowerCase();
		this.filters.push((log) => {
			if (!log.source) return false; // If log has no source, exclude when filtering
			return log.source.toLowerCase() === searchStr || 
			       log.source.toLowerCase().includes(searchStr);
		});
		return this;
	}

	/**
	 * Search source (partial match)
	 */
	searchSource(searchValue) {
		const searchStr = String(searchValue).toLowerCase();
		this.filters.push((log) => {
			if (!log.source) return false;
			return log.source.toLowerCase().includes(searchStr);
		});
		return this;
	}

	/**
	 * Filter by log level
	 */
	level(level) {
		// Ensure level is a number for comparison
		const numericLevel =
			typeof level === 'number' ? level : LogLevel.fromName(String(level));

		this.filters.push((log) => {
			// Normalize log level to number for comparison
			let logLevel = log.level;
			if (typeof logLevel === 'string') {
				logLevel = LogLevel.fromName(logLevel);
			}
			// Handle null/undefined levels
			if (logLevel === null || logLevel === undefined) {
				return false;
			}
			return Number(logLevel) === Number(numericLevel);
		});
		return this;
	}

	/**
	 * Filter by minimum log level
	 */
	minLevel(level) {
		// Ensure level is a number for comparison
		const numericLevel =
			typeof level === 'number' ? level : LogLevel.fromName(String(level));

		this.filters.push((log) => {
			// Normalize log level to number for comparison
			let logLevel = log.level;
			if (typeof logLevel === 'string') {
				logLevel = LogLevel.fromName(logLevel);
			}
			// Handle null/undefined levels
			if (logLevel === null || logLevel === undefined) {
				return false;
			}
			return Number(logLevel) >= Number(numericLevel);
		});
		return this;
	}

	/**
	 * Filter by time range
	 */
	timeRange(startTime, endTime) {
		this.filters.push((log) => {
			const logTime = new Date(log.timestamp);
			return logTime >= startTime && logTime <= endTime;
		});
		return this;
	}

	/**
	 * Filter by errors only
	 */
	errorsOnly() {
		this.filters.push((log) => log.error !== null);
		return this;
	}

	/**
	 * Filter by duration range
	 */
	durationRange(minDuration, maxDuration) {
		this.filters.push((log) => {
			if (log.duration === null) return false;
			return log.duration >= minDuration && log.duration <= maxDuration;
		});
		return this;
	}

	/**
	 * Filter by metadata (exact key-value match)
	 */
	metadata(key, value) {
		this.filters.push((log) => log.metadata?.[key] === value);
		return this;
	}

	/**
	 * Search in metadata (deep search for value in metadata object)
	 */
	searchMetadata(searchValue) {
		const searchStr = String(searchValue).toLowerCase();
		this.filters.push((log) => {
			if (!log.metadata || typeof log.metadata !== 'object') {
				return false;
			}
			return this._deepSearchObject(log.metadata, searchStr);
		});
		return this;
	}

	/**
	 * Search in arguments (deep search for value in args array)
	 */
	searchArgs(searchValue) {
		const searchStr = String(searchValue).toLowerCase();
		this.filters.push((log) => {
			if (!log.args || !Array.isArray(log.args)) {
				return false;
			}
			return log.args.some((arg) =>
				this._deepSearchValue(arg, searchStr)
			);
		});
		return this;
	}

	/**
	 * Search in both args and metadata
	 */
	searchData(searchValue) {
		const searchStr = String(searchValue).toLowerCase();
		this.filters.push((log) => {
			// Search in args
			if (log.args && Array.isArray(log.args)) {
				if (
					log.args.some((arg) => this._deepSearchValue(arg, searchStr))
				) {
					return true;
				}
			}
			// Search in metadata
			if (log.metadata && typeof log.metadata === 'object') {
				if (this._deepSearchObject(log.metadata, searchStr)) {
					return true;
				}
			}
			return false;
		});
		return this;
	}

	/**
	 * Helper: Deep search in an object
	 */
	_deepSearchObject(obj, searchStr) {
		if (obj === null || obj === undefined) {
			return false;
		}

		// Check if object itself matches
		if (typeof obj === 'string' && obj.toLowerCase().includes(searchStr)) {
			return true;
		}

		// Recursively search object properties
		for (const [key, value] of Object.entries(obj)) {
			// Check key
			if (String(key).toLowerCase().includes(searchStr)) {
				return true;
			}

			// Check value
			if (this._deepSearchValue(value, searchStr)) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Helper: Deep search in a value (handles arrays, objects, primitives)
	 */
	_deepSearchValue(value, searchStr) {
		if (value === null || value === undefined) {
			return false;
		}

		// String match
		if (typeof value === 'string') {
			return value.toLowerCase().includes(searchStr);
		}

		// Number match (convert to string)
		if (typeof value === 'number') {
			return String(value).includes(searchStr);
		}

		// Boolean match
		if (typeof value === 'boolean') {
			return String(value).toLowerCase().includes(searchStr);
		}

		// Array: search each element
		if (Array.isArray(value)) {
			return value.some((item) => this._deepSearchValue(item, searchStr));
		}

		// Object: deep search
		if (typeof value === 'object') {
			return this._deepSearchObject(value, searchStr);
		}

		return false;
	}

	/**
	 * Search in function names
	 */
	searchFunctionName(pattern) {
		const regex = new RegExp(pattern, 'i');
		this.filters.push((log) => regex.test(log.functionName));
		return this;
	}

	/**
	 * Custom filter function
	 */
	filter(fn) {
		this.filters.push(fn);
		return this;
	}

	/**
	 * Limit results
	 */
	limit(count) {
		this._limit = count;
		return this;
	}

	/**
	 * Sort results
	 */
	sort(field, direction = 'asc') {
		this._sortField = field;
		this._sortDirection = direction;
		return this;
	}

	/**
	 * Execute the query
	 */
	async execute() {
		let results = await this.storage.getAll();
		console.log(
			`[QueryBuilder] Starting with ${results.length} logs from storage`
		);
		console.log(`[QueryBuilder] Applying ${this.filters.length} filters`);

		// Apply filters
		for (let i = 0; i < this.filters.length; i++) {
			const beforeCount = results.length;
			results = results.filter(this.filters[i]);
			const afterCount = results.length;
			console.log(
				`[QueryBuilder] Filter ${i + 1}: ${beforeCount} -> ${afterCount} logs`
			);
		}

		// Apply sorting
		if (this._sortField) {
			results.sort((a, b) => {
				const aVal = a[this._sortField];
				const bVal = b[this._sortField];
				const comparison = aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
				return this._sortDirection === 'desc' ? -comparison : comparison;
			});
		}

		// Apply limit
		if (this._limit) {
			const beforeLimit = results.length;
			results = results.slice(0, this._limit);
			console.log(
				`[QueryBuilder] Applied limit ${this._limit}: ${beforeLimit} -> ${results.length} logs`
			);
		}

		console.log(`[QueryBuilder] Final result: ${results.length} logs`);
		return results;
	}
}
