import axios from 'axios';
import { gzipSync } from 'zlib';

/**
 * LogEngine Client - Client library for interacting with LogEngine server
 */
export class LogClient {
	constructor(options = {}) {
		this.baseURL = options.baseURL || options.url || 'http://localhost:12201';
		this.timeout = options.timeout || 30000;
		this.compress = options.compress !== false; // Default to true
		this.defaultSource = options.source || null; // Default source for all logs
		this.client = axios.create({
			baseURL: this.baseURL,
			timeout: this.timeout,
			headers: {
				'Content-Type': 'application/json',
				// Add default source to headers if provided
				...(this.defaultSource && { 'X-Log-Source': this.defaultSource }),
			},
		});
	}

	/**
	 * Send a log entry via HTTP API
	 */
	async log(functionName, options = {}) {
		const {
			level = 'INFO',
			args = [],
			result = null,
			error = null,
			duration = null,
			metadata = {},
			timestamp = new Date().toISOString(),
			source = null, // Source identifier (site, API, service name, etc.)
		} = options;

		const logData = {
			functionName,
			level,
			args,
			result,
			error: error
				? {
						message: error.message,
						stack: error.stack,
						name: error.name,
					}
				: null,
			duration,
			metadata,
			timestamp,
			source: source || this.defaultSource, // Use provided source or default
		};

		try {
			const response = await this.client.post('/logs', logData);
			return response.data;
		} catch (error) {
			throw new Error(`Failed to send log: ${error.message}`);
		}
	}

	/**
	 * Send a GELF message
	 */
	async sendGELF(gelfMessage) {
		try {
			if (this.compress) {
				const compressed = gzipSync(JSON.stringify(gelfMessage));
				const response = await this.client.post('/gelf', compressed, {
					headers: {
						'Content-Encoding': 'gzip',
					},
				});
				return response.data;
			} else {
				const response = await this.client.post('/gelf', gelfMessage);
				return response.data;
			}
		} catch (error) {
			throw new Error(`Failed to send GELF message: ${error.message}`);
		}
	}

	/**
	 * Send multiple GELF messages (batch)
	 */
	async sendGELFBatch(gelfMessages) {
		try {
			if (this.compress) {
				const compressed = gzipSync(JSON.stringify(gelfMessages));
				const response = await this.client.post('/gelf/batch', compressed, {
					headers: {
						'Content-Encoding': 'gzip',
					},
				});
				return response.data;
			} else {
				const response = await this.client.post('/gelf/batch', gelfMessages);
				return response.data;
			}
		} catch (error) {
			throw new Error(`Failed to send GELF batch: ${error.message}`);
		}
	}

	/**
	 * Search logs
	 */
	async search(options = {}) {
		try {
			const params = new URLSearchParams();
			if (options.function) params.append('function', options.function);
			if (options.source) params.append('source', options.source);
			if (options.searchSource) params.append('searchSource', options.searchSource);
			if (options.level) params.append('level', options.level);
			if (options.minLevel) params.append('minLevel', options.minLevel);
			if (options.from) params.append('from', options.from);
			if (options.to) params.append('to', options.to);
			if (options.errors !== undefined)
				params.append('errors', String(options.errors));
			if (options.search) params.append('search', options.search);
			if (options.searchArgs) params.append('searchArgs', options.searchArgs);
			if (options.searchMetadata) params.append('searchMetadata', options.searchMetadata);
			if (options.searchData) params.append('searchData', options.searchData);
			if (options.metadataKey && options.metadataValue) {
				params.append('metadataKey', options.metadataKey);
				params.append('metadataValue', options.metadataValue);
			}
			if (options.limit) params.append('limit', String(options.limit));
			if (options.sort) params.append('sort', options.sort);
			if (options.order) params.append('order', options.order);

			const response = await this.client.get(`/api/search?${params}`);
			return response.data;
		} catch (error) {
			throw new Error(`Failed to search logs: ${error.message}`);
		}
	}

	/**
	 * Get statistics
	 */
	async getStats() {
		try {
			const response = await this.client.get('/api/stats');
			return response.data;
		} catch (error) {
			throw new Error(`Failed to get stats: ${error.message}`);
		}
	}

	/**
	 * Get all preferences
	 */
	async getPreferences() {
		try {
			const response = await this.client.get('/api/preferences');
			return response.data;
		} catch (error) {
			throw new Error(`Failed to get preferences: ${error.message}`);
		}
	}

	/**
	 * Get a specific preference
	 */
	async getPreference(key) {
		try {
			const response = await this.client.get(`/api/preferences/${key}`);
			return response.data;
		} catch (error) {
			throw new Error(`Failed to get preference: ${error.message}`);
		}
	}

	/**
	 * Set a preference
	 */
	async setPreference(key, value) {
		try {
			const response = await this.client.post('/api/preferences', {
				key,
				value,
			});
			return response.data;
		} catch (error) {
			throw new Error(`Failed to set preference: ${error.message}`);
		}
	}

	/**
	 * Update multiple preferences
	 */
	async updatePreferences(preferences) {
		try {
			const response = await this.client.put('/api/preferences', preferences);
			return response.data;
		} catch (error) {
			throw new Error(`Failed to update preferences: ${error.message}`);
		}
	}

	/**
	 * Health check
	 */
	async health() {
		try {
			const response = await this.client.get('/health');
			return response.data;
		} catch (error) {
			throw new Error(`Health check failed: ${error.message}`);
		}
	}
}

