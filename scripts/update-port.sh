#!/bin/bash
# Script to update the port for Log Engine service

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Default installation path
DEFAULT_PATH="/opt/log-engine"

read -p "Log Engine installation path [${DEFAULT_PATH}]: " INSTALL_PATH
INSTALL_PATH=${INSTALL_PATH:-$DEFAULT_PATH}

ENV_FILE="$INSTALL_PATH/.env"

if [ ! -f "$ENV_FILE" ]; then
    echo -e "${RED}Error: .env file not found at $ENV_FILE${NC}"
    exit 1
fi

# Get current port
CURRENT_PORT=$(grep "^PORT=" "$ENV_FILE" | cut -d'=' -f2 || echo "12201")
echo -e "Current port: ${YELLOW}$CURRENT_PORT${NC}"

# Get new port
read -p "Enter new port number: " NEW_PORT

# Validate port
if ! [[ "$NEW_PORT" =~ ^[0-9]+$ ]] || [ "$NEW_PORT" -lt 1024 ] || [ "$NEW_PORT" -gt 65535 ]; then
    echo -e "${RED}Error: Port must be a number between 1024 and 65535${NC}"
    exit 1
fi

# Check if running as root
if [ "$EUID" -ne 0 ]; then 
    SUDO="sudo"
else
    SUDO=""
fi

# Update .env file
echo -e "${YELLOW}Updating port in .env file...${NC}"
$SUDO sed -i "s/^PORT=.*/PORT=$NEW_PORT/" "$ENV_FILE"

# Restart service
echo -e "${YELLOW}Restarting service...${NC}"
$SUDO systemctl restart log-engine

# Wait a moment
sleep 2

# Check status
if $SUDO systemctl is-active --quiet log-engine; then
    echo -e "${GREEN}✓ Port updated successfully to $NEW_PORT${NC}"
    echo "Service is running on port $NEW_PORT"
else
    echo -e "${RED}✗ Service failed to start after port change${NC}"
    echo "Check logs with: sudo journalctl -u log-engine -n 50"
    exit 1
fi

