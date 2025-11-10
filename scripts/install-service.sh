#!/bin/bash
# Installation script for Log Engine systemd service on Linux Mint
# This script sets up the Log Engine as a systemd service

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Default values
DEFAULT_PORT=12201
DEFAULT_USER=$(whoami)
DEFAULT_PATH="/opt/log-engine"

echo -e "${GREEN}Log Engine Service Installation${NC}"
echo "=================================="
echo ""

# Get installation path
read -p "Installation path [${DEFAULT_PATH}]: " INSTALL_PATH
INSTALL_PATH=${INSTALL_PATH:-$DEFAULT_PATH}

# Get service user
read -p "Service user [${DEFAULT_USER}]: " SERVICE_USER
SERVICE_USER=${SERVICE_USER:-$DEFAULT_USER}

# Get port number
read -p "Service port [${DEFAULT_PORT}]: " SERVICE_PORT
SERVICE_PORT=${SERVICE_PORT:-$DEFAULT_PORT}

# Validate port
if ! [[ "$SERVICE_PORT" =~ ^[0-9]+$ ]] || [ "$SERVICE_PORT" -lt 1024 ] || [ "$SERVICE_PORT" -gt 65535 ]; then
    echo -e "${RED}Error: Port must be a number between 1024 and 65535${NC}"
    exit 1
fi

echo ""
echo -e "${YELLOW}Configuration:${NC}"
echo "  Installation path: $INSTALL_PATH"
echo "  Service user: $SERVICE_USER"
echo "  Service port: $SERVICE_PORT"
echo ""
read -p "Continue with installation? (y/N): " CONFIRM
if [[ ! "$CONFIRM" =~ ^[Yy]$ ]]; then
    echo "Installation cancelled."
    exit 0
fi

# Check if running as root for system operations
if [ "$EUID" -ne 0 ]; then 
    echo -e "${YELLOW}Note: Some operations require sudo. You may be prompted for your password.${NC}"
    SUDO="sudo"
else
    SUDO=""
fi

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo -e "${YELLOW}Node.js not found. Installing Node.js...${NC}"
    curl -fsSL https://deb.nodesource.com/setup_20.x | $SUDO -E bash -
    $SUDO apt-get install -y nodejs
else
    NODE_VERSION=$(node --version)
    echo -e "${GREEN}Node.js found: $NODE_VERSION${NC}"
fi

# Create service user if it doesn't exist
if ! id "$SERVICE_USER" &>/dev/null; then
    echo -e "${YELLOW}Creating service user: $SERVICE_USER${NC}"
    $SUDO useradd -r -s /bin/false -d "$INSTALL_PATH" "$SERVICE_USER" || true
fi

# Create installation directory
echo -e "${YELLOW}Creating installation directory...${NC}"
$SUDO mkdir -p "$INSTALL_PATH"
$SUDO mkdir -p "$INSTALL_PATH/data"
$SUDO chown -R "$SERVICE_USER:$SERVICE_USER" "$INSTALL_PATH"

# Copy application files (assuming we're in the project root)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

echo -e "${YELLOW}Copying application files...${NC}"
$SUDO cp -r "$PROJECT_ROOT/src" "$INSTALL_PATH/"
$SUDO cp -r "$PROJECT_ROOT/public" "$INSTALL_PATH/" 2>/dev/null || true
$SUDO cp "$PROJECT_ROOT/package.json" "$INSTALL_PATH/"
$SUDO cp "$PROJECT_ROOT/package-lock.json" "$INSTALL_PATH/" 2>/dev/null || true
$SUDO chown -R "$SERVICE_USER:$SERVICE_USER" "$INSTALL_PATH"

# Install dependencies
echo -e "${YELLOW}Installing dependencies...${NC}"
cd "$INSTALL_PATH"
$SUDO -u "$SERVICE_USER" npm ci --production

# Create .env file
echo -e "${YELLOW}Creating environment configuration...${NC}"
ENV_FILE="$INSTALL_PATH/.env"
if [ ! -f "$ENV_FILE" ]; then
    $SUDO -u "$SERVICE_USER" cat > "$ENV_FILE" << EOF
# Log Engine Configuration
PORT=$SERVICE_PORT
HOST=0.0.0.0
STORAGE=nedb
MAX_ENTRIES=100000
MIN_LEVEL=DEBUG
ENABLE_PERFORMANCE=true
ENABLE_STACK_TRACE=true
ENABLE_STREAMING=true
EOF
    $SUDO chown "$SERVICE_USER:$SERVICE_USER" "$ENV_FILE"
    echo -e "${GREEN}Created .env file at $ENV_FILE${NC}"
else
    echo -e "${YELLOW}.env file already exists. Updating PORT...${NC}"
    $SUDO sed -i "s/^PORT=.*/PORT=$SERVICE_PORT/" "$ENV_FILE" || \
        $SUDO bash -c "echo 'PORT=$SERVICE_PORT' >> $ENV_FILE"
fi

# Install systemd service
echo -e "${YELLOW}Installing systemd service...${NC}"
SERVICE_FILE="/etc/systemd/system/log-engine.service"
$SUDO cp "$SCRIPT_DIR/log-engine.service" "$SERVICE_FILE"

# Replace placeholders in service file
$SUDO sed -i "s|{{DEPLOY_PATH}}|$INSTALL_PATH|g" "$SERVICE_FILE"
$SUDO sed -i "s|{{DEPLOY_USER}}|$SERVICE_USER|g" "$SERVICE_FILE"

# Find Node.js binary path
NODE_BIN=$(which node)
$SUDO sed -i "s|/usr/bin/node|$NODE_BIN|g" "$SERVICE_FILE"

# Reload systemd
$SUDO systemctl daemon-reload

# Enable and start service
echo -e "${YELLOW}Starting service...${NC}"
$SUDO systemctl enable log-engine
$SUDO systemctl restart log-engine

# Wait a moment for service to start
sleep 2

# Check service status
if $SUDO systemctl is-active --quiet log-engine; then
    echo ""
    echo -e "${GREEN}✓ Service installed and running successfully!${NC}"
    echo ""
    echo "Service information:"
    echo "  Status: $($SUDO systemctl is-active log-engine)"
    echo "  Port: $SERVICE_PORT"
    echo "  User: $SERVICE_USER"
    echo "  Path: $INSTALL_PATH"
    echo ""
    echo "Useful commands:"
    echo "  View status:   sudo systemctl status log-engine"
    echo "  View logs:     sudo journalctl -u log-engine -f"
    echo "  Restart:       sudo systemctl restart log-engine"
    echo "  Stop:          sudo systemctl stop log-engine"
    echo "  Start:         sudo systemctl start log-engine"
    echo ""
else
    echo -e "${RED}✗ Service failed to start${NC}"
    echo "Check logs with: sudo journalctl -u log-engine -n 50"
    exit 1
fi

