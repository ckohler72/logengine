# Log Engine Service Setup for Linux Mint

This guide explains how to install and configure the Log Engine as a systemd service on Linux Mint.

## Prerequisites

- Linux Mint (or any Ubuntu/Debian-based distribution)
- sudo/root access
- Internet connection (for installing Node.js and dependencies)

## Quick Installation

1. **Navigate to the project directory:**
   ```bash
   cd /path/to/LogEngine
   ```

2. **Make the installation script executable:**
   ```bash
   chmod +x scripts/install-service.sh
   ```

3. **Run the installation script:**
   ```bash
   sudo ./scripts/install-service.sh
   ```

4. **Follow the prompts:**
   - Installation path (default: `/opt/log-engine`)
   - Service user (default: current user)
   - Service port (default: `12201`)

The script will:
- Install Node.js if not present
- Create the service user
- Copy application files
- Install dependencies
- Configure environment variables
- Install and start the systemd service

## Manual Installation

If you prefer to install manually:

### 1. Install Node.js

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
```

### 2. Create Service User

```bash
sudo useradd -r -s /bin/false -d /opt/log-engine logengine
```

### 3. Create Installation Directory

```bash
sudo mkdir -p /opt/log-engine/data
sudo chown -R logengine:logengine /opt/log-engine
```

### 4. Copy Application Files

```bash
sudo cp -r src /opt/log-engine/
sudo cp -r public /opt/log-engine/ 2>/dev/null || true
sudo cp package.json package-lock.json /opt/log-engine/
sudo chown -R logengine:logengine /opt/log-engine
```

### 5. Install Dependencies

```bash
cd /opt/log-engine
sudo -u logengine npm ci --production
```

### 6. Create Environment File

Create `/opt/log-engine/.env`:

```bash
sudo -u logengine cat > /opt/log-engine/.env << EOF
PORT=12201
HOST=0.0.0.0
STORAGE=nedb
MAX_ENTRIES=100000
MIN_LEVEL=DEBUG
ENABLE_PERFORMANCE=true
ENABLE_STACK_TRACE=true
ENABLE_STREAMING=true
EOF
```

### 7. Install Systemd Service

```bash
sudo cp scripts/log-engine.service /etc/systemd/system/
sudo sed -i "s|{{DEPLOY_PATH}}|/opt/log-engine|g" /etc/systemd/system/log-engine.service
sudo sed -i "s|{{DEPLOY_USER}}|logengine|g" /etc/systemd/system/log-engine.service
sudo systemctl daemon-reload
sudo systemctl enable log-engine
sudo systemctl start log-engine
```

## Changing the Port

### Using the Update Script

```bash
chmod +x scripts/update-port.sh
sudo ./scripts/update-port.sh
```

### Manual Port Change

1. Edit the `.env` file:
   ```bash
   sudo nano /opt/log-engine/.env
   ```

2. Change the `PORT` value:
   ```
   PORT=8080
   ```

3. Restart the service:
   ```bash
   sudo systemctl restart log-engine
   ```

## Service Management

### View Service Status

```bash
sudo systemctl status log-engine
```

### View Logs

```bash
# Follow logs in real-time
sudo journalctl -u log-engine -f

# View last 50 lines
sudo journalctl -u log-engine -n 50

# View logs from today
sudo journalctl -u log-engine --since today
```

### Start/Stop/Restart Service

```bash
sudo systemctl start log-engine
sudo systemctl stop log-engine
sudo systemctl restart log-engine
```

### Enable/Disable Service (Auto-start on boot)

```bash
sudo systemctl enable log-engine   # Enable auto-start
sudo systemctl disable log-engine  # Disable auto-start
```

## Firewall Configuration

If you have a firewall enabled, allow traffic on your configured port:

### UFW (Uncomplicated Firewall)

```bash
# Replace 12201 with your configured port
sudo ufw allow 12201/tcp
sudo ufw reload
```

### Firewalld (if installed)

```bash
sudo firewall-cmd --permanent --add-port=12201/tcp
sudo firewall-cmd --reload
```

## Configuration Options

Edit `/opt/log-engine/.env` to configure:

- `PORT`: Server port (default: 12201)
- `HOST`: Bind address (default: 0.0.0.0)
- `STORAGE`: Storage type (`nedb`, `mongodb`, or `memory`)
- `MAX_ENTRIES`: Maximum log entries to store
- `MIN_LEVEL`: Minimum log level (DEBUG, INFO, WARN, ERROR)
- `ENABLE_PERFORMANCE`: Enable performance tracking
- `ENABLE_STACK_TRACE`: Enable stack traces
- `ENABLE_STREAMING`: Enable streaming

After changing configuration, restart the service:

```bash
sudo systemctl restart log-engine
```

## Troubleshooting

### Service Won't Start

1. Check service status:
   ```bash
   sudo systemctl status log-engine
   ```

2. Check logs for errors:
   ```bash
   sudo journalctl -u log-engine -n 50
   ```

3. Verify Node.js is installed:
   ```bash
   node --version
   ```

4. Check file permissions:
   ```bash
   ls -la /opt/log-engine
   ```

### Port Already in Use

If you get an error about the port being in use:

1. Find what's using the port:
   ```bash
   sudo lsof -i :12201
   # or
   sudo netstat -tlnp | grep 12201
   ```

2. Change the port in `.env` and restart:
   ```bash
   sudo nano /opt/log-engine/.env
   sudo systemctl restart log-engine
   ```

### Permission Errors

Ensure the service user owns the installation directory:

```bash
sudo chown -R logengine:logengine /opt/log-engine
```

### Can't Connect to Service

1. Check if service is running:
   ```bash
   sudo systemctl status log-engine
   ```

2. Check if port is listening:
   ```bash
   sudo ss -tlnp | grep 12201
   ```

3. Check firewall rules:
   ```bash
   sudo ufw status
   ```

4. Test locally:
   ```bash
   curl http://localhost:12201
   ```

## Uninstallation

To remove the service:

```bash
# Stop and disable service
sudo systemctl stop log-engine
sudo systemctl disable log-engine

# Remove service file
sudo rm /etc/systemd/system/log-engine.service
sudo systemctl daemon-reload

# Remove application files (optional)
sudo rm -rf /opt/log-engine

# Remove service user (optional)
sudo userdel logengine
```

## Security Considerations

1. **Run as non-root user**: The service runs as a dedicated user (not root)
2. **Firewall**: Configure firewall rules to restrict access
3. **File permissions**: Application files are owned by the service user
4. **Environment variables**: Sensitive data should be in `.env` file with restricted permissions
5. **Systemd security**: The service file includes security hardening options

## Additional Resources

- [Systemd Service Documentation](https://www.freedesktop.org/software/systemd/man/systemd.service.html)
- [Node.js Documentation](https://nodejs.org/docs/)
- [Linux Mint Documentation](https://linuxmint.com/documentation.php)

