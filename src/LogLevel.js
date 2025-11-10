/**
 * Log levels enum with support for custom levels
 */
export const LogLevel = {
  // Standard levels
  DEBUG: 0,
  INFO: 1,
  WARN: 2,
  ERROR: 3,
  FATAL: 4,
  
  // Custom levels will be added dynamically
};

// Store custom levels (loaded from preferences)
let customLevels = {};

/**
 * Initialize custom log levels from preferences
 */
export async function initializeCustomLevels(preferences) {
  if (!preferences) return;
  
  try {
    const customLevelsData = await preferences.get('customLogLevels', []);
    customLevels = {};
    
    // Add custom levels to LogLevel object
    customLevelsData.forEach(level => {
      if (level.name && typeof level.value === 'number') {
        const levelName = level.name.toUpperCase();
        // Only add if it doesn't conflict with standard levels
        if (!LogLevel.hasOwnProperty(levelName)) {
          LogLevel[levelName] = level.value;
          customLevels[levelName] = {
            name: level.name,
            value: level.value,
            description: level.description || '',
            color: level.color || '#8b949e',
            riskLevel: level.riskLevel || 'low' // Default to low risk
          };
        }
      }
    });
  } catch (error) {
    console.error('Error loading custom log levels:', error);
  }
}

/**
 * Get all log levels (standard + custom) sorted by value
 */
export function getAllLevels() {
  const levels = [];
  
  // Standard levels
  const standardLevels = ['DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL'];
  standardLevels.forEach(name => {
    levels.push({
      name,
      value: LogLevel[name],
      description: getStandardLevelDescription(name),
      color: getStandardLevelColor(name),
      custom: false
    });
  });
  
  // Custom levels
  Object.entries(customLevels).forEach(([name, config]) => {
    levels.push({
      name: config.name,
      value: config.value,
      description: config.description,
      color: config.color,
      riskLevel: config.riskLevel || 'low',
      custom: true
    });
  });
  
  // Sort by value
  return levels.sort((a, b) => a.value - b.value);
}

/**
 * Get standard level description
 */
function getStandardLevelDescription(name) {
  const descriptions = {
    DEBUG: 'Detailed debugging information',
    INFO: 'General informational messages',
    WARN: 'Warning messages',
    ERROR: 'Error conditions',
    FATAL: 'Critical errors requiring immediate attention'
  };
  return descriptions[name] || '';
}

/**
 * Get standard level color
 */
function getStandardLevelColor(name) {
  const colors = {
    DEBUG: '#8b949e',
    INFO: '#58a6ff',
    WARN: '#d29922',
    ERROR: '#f85149',
    FATAL: '#da3633'
  };
  return colors[name] || '#8b949e';
}

/**
 * Get log level name
 */
LogLevel.getName = function(level) {
  // Check standard levels first
  const standardKeys = Object.keys(LogLevel).filter(key => 
    !['getName', 'fromName', 'getAllLevels'].includes(key) && 
    typeof LogLevel[key] === 'number'
  );
  
  for (const key of standardKeys) {
    if (LogLevel[key] === level) {
      return key;
    }
  }
  
  // Check custom levels
  for (const [name, config] of Object.entries(customLevels)) {
    if (config.value === level) {
      return config.name;
    }
  }
  
  return 'UNKNOWN';
};

/**
 * Get log level from name
 */
LogLevel.fromName = function(name) {
  if (!name) return LogLevel.INFO;
  
  const upperName = name.toUpperCase();
  
  // Check standard levels
  if (LogLevel.hasOwnProperty(upperName) && typeof LogLevel[upperName] === 'number') {
    return LogLevel[upperName];
  }
  
  // Check custom levels
  if (customLevels[upperName]) {
    return customLevels[upperName].value;
  }
  
  // Default to INFO
  return LogLevel.INFO;
};

/**
 * Get all levels (for API/UI)
 */
LogLevel.getAllLevels = getAllLevels;

