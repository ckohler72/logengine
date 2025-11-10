#!/usr/bin/env node

// Load environment variables from .env file
import dotenv from 'dotenv';
dotenv.config();

import { LogEngine } from './LogEngine.js';
import { LogLevel, initializeCustomLevels } from './LogLevel.js';
import { MongoDBStorage } from './storage/MongoDBStorage.js';
import { InMemoryStorage } from './storage/InMemoryStorage.js';
import { LogServer } from './server/Server.js';
import { LogForwarder } from './forwarder/LogForwarder.js';
import { AlertManager } from './alerts/AlertManager.js';
import { PreferencesManager } from './preferences/PreferencesManager.js';

/**
 * Main server entry point
 */
async function main() {
  // Initialize preferences manager
  const preferences = new PreferencesManager();
  await preferences.initializeDefaults();
  
  // Initialize custom log levels
  await initializeCustomLevels(preferences);

  // Get preferences (with env var overrides)
  const storageType = process.env.STORAGE || await preferences.get('storageType', 'nedb');
  const maxEntries = parseInt(process.env.MAX_ENTRIES || await preferences.get('maxEntries', 100000));
  const minLevelName = process.env.MIN_LEVEL || await preferences.get('minLevel', 'DEBUG');
  const enablePerformanceTracking = process.env.ENABLE_PERFORMANCE !== 'false' && 
    (await preferences.get('enablePerformanceTracking', true)) !== false;
  const enableStackTrace = process.env.ENABLE_STACK_TRACE !== 'false' && 
    (await preferences.get('enableStackTrace', true)) !== false;
  const enableStreaming = process.env.ENABLE_STREAMING !== 'false' && 
    (await preferences.get('enableStreaming', true)) !== false;

  const options = {
    port: process.env.PORT || 12201,
    host: process.env.HOST || '0.0.0.0',
    storage: storageType,
    mongoUrl: process.env.MONGO_URL || 'mongodb://localhost:27017',
    mongoDb: process.env.MONGO_DB || 'logengine',
    maxEntries,
    minLevel: LogLevel.fromName(minLevelName),
    enablePerformanceTracking,
    enableStackTrace,
    enableStreaming
  };

  // Create storage
  let storage;
  switch (options.storage) {
    case 'mongodb':
      storage = new MongoDBStorage({
        connectionString: options.mongoUrl,
        databaseName: options.mongoDb
      });
      break;
    case 'nedb':
    default:
      const { NeDBStorage } = await import('./storage/NeDBStorage.js');
      storage = new NeDBStorage();
      await storage._ensureInitialized();
      break;
    case 'memory':
      storage = new InMemoryStorage();
      break;
  }

  // Create log engine
  const engine = new LogEngine({
    minLevel: options.minLevel,
    maxEntries: options.maxEntries,
    enablePerformanceTracking: options.enablePerformanceTracking,
    enableStackTrace: options.enableStackTrace,
    storage,
    enableStreaming: options.enableStreaming
  });

  // Create server
  const server = new LogServer(engine, {
    port: options.port,
    host: options.host,
    preferences,
    storage,
    getStorage: () => storage,
    getEngine: () => engine,
    forwarder: null, // Will be set below
    alertManager: null, // Will be set below
    getForwarder: () => forwarder,
    getAlertManager: () => alertManager
  });

  // Get forward and webhook URLs from preferences (env vars override)
  const forwardUrl = process.env.FORWARD_URL || await preferences.get('forwardUrl', '');
  const alertWebhookUrl = process.env.ALERT_WEBHOOK_URL || await preferences.get('alertWebhookUrl', '');

  // Setup forwarding (optional)
  let forwarder = null;
  if (forwardUrl) {
    forwarder = new LogForwarder(engine, {
      enabled: true,
      batchSize: 100,
      batchInterval: 5000
    });

    forwarder.addTarget({
      name: 'primary-forward',
      url: forwardUrl,
      format: 'gelf',
      compress: true
    });

    forwarder.start();
    console.log('Log forwarding enabled to:', forwardUrl);
  }

  // Setup alerts (optional)
  const alertManager = new AlertManager(engine, {
    enabled: true
  });

  // Example alert: notify on errors (only if webhook URL is configured)
  if (alertWebhookUrl) {
    alertManager.addRule({
      name: 'Error Alert',
      condition: {
        field: 'error',
        operator: '!=',
        value: null
      },
      action: {
        type: 'webhook',
        url: alertWebhookUrl
      },
      cooldown: 60000 // 1 minute
    });
  }

  alertManager.on('alert', ({ rule, logEntry }) => {
    console.log(`[ALERT] ${rule.name}:`, logEntry.functionName, logEntry.error?.message);
  });

  alertManager.start();
  console.log('Alert manager started');
  
  // Update server references
  server.forwarder = forwarder;
  server.alertManager = alertManager;

  // Start server
  await server.start();

  // Graceful shutdown
  const shutdown = async () => {
    console.log('Shutting down gracefully...');
    
    // Stop alert manager
    if (alertManager) {
      alertManager.stop();
    }
    
    // Stop forwarder
    if (forwarder) {
      await forwarder.stop();
    }
    
    // Stop server
    await server.stop();
    
    // Close storage
    if (storage.close) {
      await storage.close();
    }
    
    process.exit(0);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch(error => {
  console.error('Failed to start server:', error);
  process.exit(1);
});

