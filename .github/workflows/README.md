# GitHub Actions Deployment

This directory contains GitHub Actions workflows for deploying the Log Engine to GCP Compute Engine.

## Setup Instructions

### 1. GCP Service Account Setup

1. Create a service account in GCP:
   ```bash
   gcloud iam service-accounts create github-actions \
     --display-name="GitHub Actions Deployer"
   ```

2. Grant necessary permissions:
   ```bash
   gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
     --member="serviceAccount:github-actions@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
     --role="roles/compute.instanceAdmin.v1"
   
   gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
     --member="serviceAccount:github-actions@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
     --role="roles/compute.viewer"
   ```

3. Create and download a key:
   ```bash
   gcloud iam service-accounts keys create key.json \
     --iam-account=github-actions@YOUR_PROJECT_ID.iam.gserviceaccount.com
   ```

### 2. SSH Key Setup

1. Generate an SSH key pair for deployment:
   ```bash
   ssh-keygen -t ed25519 -C "github-actions-deploy" -f ~/.ssh/gcp_deploy_key
   ```

2. Add the public key to your GCP Compute Engine instance:
   ```bash
   # Copy public key
   cat ~/.ssh/gcp_deploy_key.pub
   
   # Add to instance metadata or authorized_keys
   gcloud compute instances add-metadata INSTANCE_NAME \
     --zone=ZONE \
     --metadata-from-file ssh-keys=~/.ssh/gcp_deploy_key.pub
   ```

   Or manually add to `~/.ssh/authorized_keys` on the instance.

### 3. GitHub Secrets Configuration

Add the following secrets to your GitHub repository (Settings → Secrets and variables → Actions):

- `GCP_PROJECT_ID`: Your GCP project ID
- `GCP_INSTANCE_NAME`: Name of your Compute Engine instance
- `GCP_INSTANCE_ZONE`: Zone of your instance (e.g., `us-central1-a`)
- `GCP_SA_KEY`: Contents of the service account key JSON file (from step 1.3)
- `GCP_SSH_PRIVATE_KEY`: Contents of the private SSH key (from step 2.1)
- `GCP_DEPLOY_USER`: (Optional) SSH user for deployment (default: `deploy`)
- `GCP_DEPLOY_PATH`: (Optional) Deployment path on server (default: `/opt/log-engine`)

### 4. Instance Preparation

On your GCP Compute Engine instance, ensure:

1. Node.js 18+ is installed:
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
   sudo apt-get install -y nodejs
   ```

2. The deployment user exists and has sudo privileges:
   ```bash
   sudo useradd -m -s /bin/bash deploy
   sudo usermod -aG sudo deploy
   ```

3. The deployment directory is accessible:
   ```bash
   sudo mkdir -p /opt/log-engine
   sudo chown deploy:deploy /opt/log-engine
   ```

## Usage

### Automatic Deployment

The workflow automatically triggers on pushes to `main` or `master` branches.

### Manual Deployment

1. Go to Actions tab in GitHub
2. Select "Deploy to GCP Compute Engine"
3. Click "Run workflow"
4. Choose the environment (production/staging)
5. Click "Run workflow"

## Workflow Steps

1. **Checkout**: Checks out the repository code
2. **Setup Node.js**: Sets up Node.js environment
3. **Install Dependencies**: Runs `npm ci`
4. **Run Tests**: Executes test suite (non-blocking)
5. **Authenticate**: Authenticates with GCP using service account
6. **Get Instance IP**: Retrieves the public IP of the Compute Engine instance
7. **Setup SSH**: Configures SSH key for connection
8. **Create Package**: Packages application files for deployment
9. **Transfer Files**: Transfers package to server via SCP
10. **Deploy**: Extracts files, installs dependencies, and restarts service
11. **Verify**: Checks service status and port availability

## Troubleshooting

### Service fails to start

Check logs on the server:
```bash
sudo journalctl -u log-engine -f
```

### SSH connection fails

- Verify SSH key is correctly added to GitHub secrets
- Check that the public key is in the instance's authorized_keys
- Ensure firewall rules allow SSH (port 22)

### Permission errors

- Ensure the deploy user has write access to `/opt/log-engine`
- Check that the user has sudo privileges for systemctl commands

### Port not accessible

- Verify firewall rules allow traffic on port 12201
- Check that the service is binding to `0.0.0.0` not `127.0.0.1`

