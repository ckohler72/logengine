/**
 * GELF Message Builder - Helper for building GELF messages
 */
export class GELFBuilder {
	constructor() {
		this.message = {
			version: '1.1',
			timestamp: Date.now() / 1000,
			level: 6, // INFO
		};
	}

	/**
	 * Set host
	 */
	host(hostname) {
		this.message.host = hostname;
		return this;
	}

	/**
	 * Set short message
	 */
	shortMessage(message) {
		this.message.short_message = message;
		return this;
	}

	/**
	 * Set full message
	 */
	fullMessage(message) {
		this.message.full_message = message;
		return this;
	}

	/**
	 * Set level (GELF level: 7=DEBUG, 6=INFO, 4=WARN, 3=ERROR, 2=CRITICAL)
	 */
	level(level) {
		this.message.level = level;
		return this;
	}

	/**
	 * Set level by name
	 */
	levelName(name) {
		const levels = {
			DEBUG: 7,
			INFO: 6,
			NOTICE: 5,
			WARN: 4,
			WARNING: 4,
			ERROR: 3,
			CRITICAL: 2,
			FATAL: 2,
			ALERT: 1,
			EMERGENCY: 0,
		};
		this.message.level = levels[name.toUpperCase()] || 6;
		return this;
	}

	/**
	 * Set timestamp
	 */
	timestamp(ts) {
		this.message.timestamp = ts;
		return this;
	}

	/**
	 * Set function name
	 */
	functionName(name) {
		this.message._function_name = name;
		return this;
	}

	/**
	 * Set source (site, API, service name, etc.)
	 * This will be extracted by the server for source tracking
	 */
	source(sourceName) {
		this.message._source = sourceName;
		return this;
	}

	/**
	 * Set service name (alias for source, also used for source extraction)
	 */
	service(serviceName) {
		this.message._service = serviceName;
		return this;
	}

	/**
	 * Set API name (alias for source, also used for source extraction)
	 */
	api(apiName) {
		this.message._api = apiName;
		return this;
	}

	/**
	 * Add custom field (automatically prefixed with _)
	 */
	field(name, value) {
		const fieldName = name.startsWith('_') ? name : `_${name}`;
		this.message[fieldName] = value;
		return this;
	}

	/**
	 * Add multiple fields
	 */
	fields(obj) {
		for (const [key, value] of Object.entries(obj)) {
			this.field(key, value);
		}
		return this;
	}

	/**
	 * Set error information
	 */
	error(error) {
		if (error) {
			this.message._error_name = error.name || 'Error';
			this.message._error_message = error.message || '';
			if (error.stack) {
				this.message._error_stack = error.stack;
			}
		}
		return this;
	}

	/**
	 * Set duration in milliseconds
	 */
	duration(ms) {
		this.message._duration = String(ms);
		return this;
	}

	/**
	 * Set function arguments
	 */
	args(args) {
		if (Array.isArray(args)) {
			this.message._args = JSON.stringify(args);
		} else {
			this.message._args = JSON.stringify([args]);
		}
		return this;
	}

	/**
	 * Set function result
	 */
	result(result) {
		this.message._result = JSON.stringify(result);
		return this;
	}

	/**
	 * Build the GELF message
	 */
	build() {
		return { ...this.message };
	}

	/**
	 * Reset the builder
	 */
	reset() {
		this.message = {
			version: '1.1',
			timestamp: Date.now() / 1000,
			level: 6,
		};
		return this;
	}
}

