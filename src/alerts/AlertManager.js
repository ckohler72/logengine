import { EventEmitter } from 'events';

/**
 * Alert manager - monitor logs and trigger alerts
 */
export class AlertManager extends EventEmitter {
  constructor(engine, options = {}) {
    super();
    this.engine = engine;
    this.rules = [];
    this.enabled = options.enabled !== false;
    this.checkInterval = options.checkInterval || 10000; // 10 seconds
    this.intervalId = null;
    this.stream = null; // Store stream reference for cleanup

    if (this.enabled) {
      this._setupMonitoring();
    }
  }

  /**
   * Add an alert rule
   */
  addRule(rule) {
    if (!rule.name || !rule.condition || !rule.action) {
      throw new Error('Rule must have name, condition, and action');
    }

    this.rules.push({
      ...rule,
      id: rule.id || `rule-${Date.now()}`,
      enabled: rule.enabled !== false,
      lastTriggered: null,
      triggerCount: 0
    });
  }

  /**
   * Remove an alert rule
   */
  removeRule(ruleId) {
    this.rules = this.rules.filter(r => r.id !== ruleId);
  }

  /**
   * Setup real-time monitoring
   */
  _setupMonitoring() {
    if (!this.engine.streamManager) {
      return;
    }

    // Clean up existing stream if any
    if (this.stream) {
      this.stream.removeAllListeners();
      this.stream.emit('close');
      this.stream = null;
    }

    this.stream = this.engine.createStream();
    this.stream.on('data', (logEntry) => {
      this._checkRules(logEntry);
    });

    // Also check periodically for aggregate conditions
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
    this.intervalId = setInterval(() => {
      this._checkAggregateRules().catch(err => {
        console.error('Error checking aggregate rules:', err);
      });
    }, this.checkInterval);
  }

  /**
   * Check rules against a log entry
   */
  async _checkRules(logEntry) {
    for (const rule of this.rules) {
      if (!rule.enabled) continue;

      try {
        const matches = await this._evaluateCondition(rule.condition, logEntry);
        
        if (matches) {
          await this._triggerAlert(rule, logEntry);
        }
      } catch (error) {
        console.error(`Error evaluating rule ${rule.name}:`, error);
      }
    }
  }

  /**
   * Check aggregate rules (e.g., "more than 10 errors in 1 minute")
   */
  async _checkAggregateRules() {
    for (const rule of this.rules) {
      if (!rule.enabled || !rule.condition.aggregate) continue;

      try {
        const matches = await this._evaluateAggregateCondition(rule.condition);
        
        if (matches) {
          await this._triggerAlert(rule, { type: 'aggregate' });
        }
      } catch (error) {
        console.error(`Error evaluating aggregate rule ${rule.name}:`, error);
      }
    }
  }

  /**
   * Evaluate condition
   */
  async _evaluateCondition(condition, logEntry) {
    // Simple condition evaluation
    if (typeof condition === 'function') {
      return condition(logEntry);
    }

    if (typeof condition === 'object') {
      // Field-based conditions
      if (condition.field && condition.operator && condition.value !== undefined) {
        const fieldValue = this._getFieldValue(logEntry, condition.field);
        return this._compare(fieldValue, condition.operator, condition.value);
      }

      // Multiple conditions (AND/OR)
      if (condition.and) {
        return (await Promise.all(
          condition.and.map(c => this._evaluateCondition(c, logEntry))
        )).every(r => r);
      }

      if (condition.or) {
        return (await Promise.all(
          condition.or.map(c => this._evaluateCondition(c, logEntry))
        )).some(r => r);
      }
    }

    return false;
  }

  /**
   * Evaluate aggregate condition
   */
  async _evaluateAggregateCondition(condition) {
    const { aggregate } = condition;
    
    // Build query
    const query = this.engine.query();
    
    if (aggregate.function) {
      query.functionName(aggregate.function);
    }
    
    if (aggregate.level) {
      query.level(aggregate.level);
    }
    
    if (aggregate.timeRange) {
      const endTime = new Date();
      const startTime = new Date(endTime.getTime() - aggregate.timeRange);
      query.timeRange(startTime, endTime);
    }

    if (aggregate.errorsOnly) {
      query.errorsOnly();
    }

    const results = await query.execute();
    const count = results.length;

    return this._compare(count, aggregate.operator || '>', aggregate.threshold || 0);
  }

  /**
   * Get field value from log entry
   */
  _getFieldValue(logEntry, field) {
    const parts = field.split('.');
    let value = logEntry;
    
    for (const part of parts) {
      value = value?.[part];
    }
    
    return value;
  }

  /**
   * Compare values
   */
  _compare(value, operator, expected) {
    switch (operator) {
      case '==':
      case '===':
        return value === expected;
      case '!=':
      case '!==':
        return value !== expected;
      case '>':
        return value > expected;
      case '>=':
        return value >= expected;
      case '<':
        return value < expected;
      case '<=':
        return value <= expected;
      case 'contains':
        return String(value).includes(String(expected));
      case 'matches':
        return new RegExp(expected).test(String(value));
      default:
        return false;
    }
  }

  /**
   * Trigger an alert
   */
  async _triggerAlert(rule, logEntry) {
    // Check cooldown
    if (rule.cooldown && rule.lastTriggered) {
      const timeSinceLastTrigger = Date.now() - rule.lastTriggered;
      if (timeSinceLastTrigger < rule.cooldown) {
        return; // Still in cooldown
      }
    }

    rule.lastTriggered = Date.now();
    rule.triggerCount++;

    // Execute action
    try {
      if (typeof rule.action === 'function') {
        await rule.action(rule, logEntry);
      } else if (rule.action.type === 'webhook') {
        await this._sendWebhook(rule.action, rule, logEntry);
      } else if (rule.action.type === 'email') {
        await this._sendEmail(rule.action, rule, logEntry);
      }

      // Emit event
      this.emit('alert', { rule, logEntry });
    } catch (error) {
      console.error(`Error executing alert action for ${rule.name}:`, error);
    }
  }

  /**
   * Send webhook
   */
  async _sendWebhook(action, rule, logEntry) {
    const axios = (await import('axios')).default;
    await axios.post(action.url, {
      rule: rule.name,
      logEntry,
      timestamp: new Date().toISOString()
    }, {
      headers: action.headers || {}
    });
  }

  /**
   * Send email (placeholder - would need email library)
   */
  async _sendEmail(action, rule, logEntry) {
    console.log(`[EMAIL ALERT] ${rule.name}:`, logEntry);
    // Implement email sending here
  }

  /**
   * Start monitoring
   */
  start() {
    this.enabled = true;
    this._setupMonitoring();
  }

  /**
   * Stop monitoring
   */
  stop() {
    this.enabled = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    
    // Clean up stream
    if (this.stream) {
      this.stream.removeAllListeners();
      this.stream.emit('close');
      this.stream = null;
    }
  }
}

