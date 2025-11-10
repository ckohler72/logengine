#!/bin/bash
# Deployment script for Log Engine
# This script is executed on the server after files are transferred

set -e

DEPLOY_PATH="${DEPLOY_PATH:-/opt/log-engine}"
SERVICE_NAME="log-engine"

echo "Starting deployment to $DEPLOY_PATH..."

# Navigate to deployment directory
cd "$DEPLOY_PATH"

# Install dependencies
echo "Installing dependencies..."
npm ci --production

# Ensure data directory exists
mkdir -p "$DEPLOY_PATH/data"
chmod 755 "$DEPLOY_PATH/data"

# Setup .env file if it doesn't exist
if [ ! -f "$DEPLOY_PATH/.env" ]; then
  if [ -f "$DEPLOY_PATH/.env.example" ]; then
    cp "$DEPLOY_PATH/.env.example" "$DEPLOY_PATH/.env"
    echo "Created .env file from .env.example"
  fi
fi

# Reload systemd and restart service
if systemctl is-enabled "$SERVICE_NAME" >/dev/null 2>&1; then
  echo "Restarting service..."
  sudo systemctl daemon-reload
  sudo systemctl restart "$SERVICE_NAME"
  echo "Service restarted"
else
  echo "Service not found. Please install systemd service file first."
fi

echo "Deployment completed!"

