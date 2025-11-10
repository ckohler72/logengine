import { LogLevel } from './LogLevel.js';

let defaultEngine = null;

/**
 * Set the default log engine for decorators
 */
export function setDefaultEngine(engine) {
  defaultEngine = engine;
}

/**
 * Decorator to automatically log function calls
 */
export function logFunction(options = {}) {
  return function(target, propertyKey, descriptor) {
    const originalMethod = descriptor.value;
    const functionName = options.name || `${target.constructor?.name || 'Function'}.${propertyKey}`;
    const engine = options.engine || defaultEngine;

    if (!engine) {
      throw new Error('LogEngine instance required. Use setDefaultEngine() or pass engine in options.');
    }

    descriptor.value = async function(...args) {
      const startTime = performance.now();
      let result = null;
      let error = null;

      // Log entry
      if (options.logEntry !== false) {
        await engine.logEntry(functionName, args, options.metadata);
      }

      try {
        // Execute original function
        result = await originalMethod.apply(this, args);
        
        // Calculate duration
        const duration = performance.now() - startTime;
        
        // Log exit
        if (options.logExit !== false) {
          await engine.logExit(functionName, result, duration, options.metadata);
        }

        return result;
      } catch (e) {
        error = e;
        const duration = performance.now() - startTime;
        
        // Log error
        await engine.logError(functionName, e, args, {
          ...options.metadata,
          duration
        });

        throw e;
      }
    };

    return descriptor;
  };
}

/**
 * Decorator to log all methods of a class
 */
export function logClass(options = {}) {
  return function(constructor) {
    const prototype = constructor.prototype;
    const propertyNames = Object.getOwnPropertyNames(prototype);

    for (const propertyName of propertyNames) {
      const descriptor = Object.getOwnPropertyDescriptor(prototype, propertyName);
      
      if (
        descriptor &&
        typeof descriptor.value === 'function' &&
        propertyName !== 'constructor'
      ) {
        const methodOptions = {
          ...options,
          name: options.namePrefix 
            ? `${options.namePrefix}.${propertyName}`
            : `${constructor.name}.${propertyName}`
        };
        
        Object.defineProperty(
          prototype,
          propertyName,
          logFunction(methodOptions)(constructor.prototype, propertyName, descriptor)
        );
      }
    }

    return constructor;
  };
}

