# NPM Package Information

## Package Structure

```
log-engine-package/
├── bin/
│   └── logengine.js          # CLI executable
├── lib/                      # Source code
│   ├── alerts/
│   ├── forwarder/
│   ├── gelf/
│   ├── preferences/
│   ├── server/
│   ├── storage/
│   └── index.js              # Main export
├── LICENSE                   # MIT License
├── README.md                 # Package documentation
├── package.json              # NPM package configuration
└── .npmignore               # Files to exclude from package
```

## Package Details

- **Name**: `@logengine/core`
- **Version**: `1.0.0`
- **Main Entry**: `lib/index.js`
- **CLI Command**: `logengine`
- **Node Version**: >= 18.0.0

## Installation

```bash
npm install @logengine/core
```

## Usage

### As a Library

```javascript
import { LogEngine, LogLevel, FileStorage } from '@logengine/core';

const storage = new FileStorage({ filePath: './logs/app.json' });
const engine = new LogEngine({ storage });

await engine.log('myFunction', {
  level: LogLevel.INFO,
  args: [1, 2, 3],
  result: 6
});
```

### As a CLI

```bash
# Install globally
npm install -g @logengine/core

# Run server
logengine

# With options
STORAGE=file LOG_FILE_PATH=./logs/app.json logengine
```

## Publishing

To publish to NPM:

1. Update version in `package.json`
2. Login to NPM: `npm login`
3. Publish: `npm publish --access public`

Note: The package name `@logengine/core` requires an NPM organization or scoped package access.

## Files Included in Package

- All files in `lib/` directory
- `bin/logengine.js` (CLI executable)
- `README.md`
- `LICENSE`
- `package.json`

## Files Excluded

- Source files from original project
- Examples
- Documentation files
- Test files
- Development dependencies
- Build artifacts

