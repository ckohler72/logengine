# GitHub Actions Deployment

This directory contains GitHub Actions workflows for deploying the Log Engine to Linode.

## Setup Instructions

### 1. Linode Instance Setup

1. Create a Linode instance (if you haven't already):
   - Choose a Linux distribution (Ubuntu 22.04 LTS recommended)
   - Select a plan with sufficient resources
   - Choose a data center region
   - Set a root password or SSH key

2. Note your Linode instance's IP address (you'll need this for the GitHub secret)

### 2. SSH Key Setup

1. Generate an SSH key pair for deployment:
   ```bash
   ssh-keygen -t ed25519 -C "github-actions-deploy" -f ~/.ssh/linode_deploy_key
   ```

2. Add the public key to your Linode instance:
   ```bash
   # Copy public key
   cat ~/.ssh/linode_deploy_key.pub
   ```

   Then on your Linode instance, add it to the authorized_keys:
   ```bash
   # As root or the deploy user
   mkdir -p ~/.ssh
   chmod 700 ~/.ssh
   echo "YOUR_PUBLIC_KEY_HERE" >> ~/.ssh/authorized_keys
   chmod 600 ~/.ssh/authorized_keys
   ```

   Or use Linode's Cloud Manager:
   - Go to your Linode instance
   - Click "Settings" → "SSH Keys"
   - Add your public key

### 3. GitHub Secrets Configuration

Add the following secrets to your GitHub repository (Settings → Secrets and variables → Actions):

**Required Secrets:**
- `LINODE_HOST`: IP address or hostname of your Linode instance (e.g., `192.0.2.1` or `example.com`)
- `LINODE_SSH_PRIVATE_KEY`: Contents of the private SSH key (from step 2.1)

**Optional Secrets:**
- `LINODE_DEPLOY_USER`: SSH user for deployment (default: `deploy`)
- `LINODE_DEPLOY_PATH`: Deployment path on server (default: `/opt/log-engine`)

### 4. Instance Preparation

On your Linode instance, ensure:

1. **Update system packages:**
   ```bash
   sudo apt-get update
   sudo apt-get upgrade -y
   ```

2. **Install Node.js 18+ (if not already installed):**
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
   sudo apt-get install -y nodejs
   ```

3. **Create deployment user (if using a non-root user):**
   ```bash
   sudo useradd -m -s /bin/bash deploy
   sudo usermod -aG sudo deploy
   ```

4. **Set up deployment directory:**
   ```bash
   sudo mkdir -p /opt/log-engine
   sudo chown deploy:deploy /opt/log-engine
   ```

5. **Configure firewall (if using UFW):**
   ```bash
   sudo ufw allow 22/tcp    # SSH
   sudo ufw allow 12201/tcp # Log Engine
   sudo ufw enable
   ```

   Or configure Linode's Cloud Firewall:
   - Go to Linode Cloud Manager
   - Navigate to Firewalls
   - Create or edit a firewall rule
   - Allow inbound TCP on port 12201

6. **Install required system packages:**
   ```bash
   sudo apt-get install -y git curl build-essential
   ```

## Usage

### Automatic Deployment

The workflow automatically triggers on pushes to `main` or `master` branches.

### Manual Deployment

1. Go to Actions tab in GitHub
2. Select "Deploy to Linode"
3. Click "Run workflow"
4. Choose the environment (production/staging)
5. Click "Run workflow"

## Workflow Steps

1. **Checkout**: Checks out the repository code
2. **Setup Node.js**: Sets up Node.js environment
3. **Install Dependencies**: Runs `npm ci`
4. **Run Tests**: Executes test suite (non-blocking)
5. **Setup SSH**: Configures SSH key for connection
6. **Create Package**: Packages application files for deployment
7. **Transfer Files**: Transfers package to server via SCP
8. **Deploy**: Extracts files, installs dependencies, and restarts service
9. **Verify**: Checks service status and port availability

## Troubleshooting

### Service fails to start

Check logs on the server:
```bash
sudo journalctl -u log-engine -f
```

Or check the service status:
```bash
sudo systemctl status log-engine
```

### SSH connection fails

- Verify SSH key is correctly added to GitHub secrets
- Check that the public key is in the instance's `~/.ssh/authorized_keys`
- Ensure firewall rules allow SSH (port 22)
- Verify the `LINODE_HOST` secret is correct (IP address or hostname)
- Test SSH connection manually: `ssh -i ~/.ssh/linode_deploy_key deploy@YOUR_IP`

### Permission errors

- Ensure the deploy user has write access to `/opt/log-engine`
- Check that the user has sudo privileges for systemctl commands
- Verify file ownership: `sudo chown -R deploy:deploy /opt/log-engine`

### Port not accessible

- Verify firewall rules allow traffic on port 12201
- Check Linode's Cloud Firewall settings
- Check that the service is binding to `0.0.0.0` not `127.0.0.1`
- Test port accessibility: `curl http://YOUR_IP:12201/health` (if health endpoint exists)

### Node.js not found

If Node.js installation fails during deployment:
- Manually install Node.js on the instance before deploying
- Or ensure the deploy user has sudo privileges to install packages

## Security Best Practices

1. **Use a dedicated deploy user** instead of root
2. **Restrict SSH access** to specific IPs if possible
3. **Use SSH keys** instead of passwords
4. **Keep system updated**: Regularly run `apt-get update && apt-get upgrade`
5. **Monitor logs**: Regularly check service and system logs
6. **Use firewall**: Configure UFW or Linode Cloud Firewall
7. **Rotate SSH keys**: Periodically rotate deployment SSH keys

## Additional Resources

- [Linode Documentation](https://www.linode.com/docs/)
- [Linode API Documentation](https://www.linode.com/api/v4)
- [Systemd Service Management](https://www.freedesktop.org/software/systemd/man/systemd.service.html)
