#!/bin/bash

# Auri - Local Tambo Setup Script
# Uses Docker for reliable, easy setup

set +e  # Don't exit on error

AURI_DIR="${HOME}/.auri"
TAMBO_DATA_DIR="${AURI_DIR}/tambo-data"

echo "=========================================="
echo "  Auri - Local Tambo Setup (Docker)"
echo "=========================================="
echo ""

# Check Docker
check_docker() {
    if ! command -v docker &> /dev/null; then
        echo "❌ Docker is not installed"
        echo "   Install Docker: https://docs.docker.com/get-docker/"
        return 1
    fi

    if ! docker info &>/dev/null; then
        echo "❌ Docker is not running"
        echo "   Start Docker and try again"
        return 1
    fi

    echo "✓ Docker is running"
    return 0
}

# Setup directories
setup_dirs() {
    echo ""
    echo "Setting up directories..."
    mkdir -p "$AURI_DIR"
    mkdir -p "$TAMBO_DATA_DIR"
    echo "✓ Created $AURI_DIR"
}

# Create docker-compose file
create_docker_compose() {
    echo ""
    echo "Creating Docker configuration..."

    cat > "$AURI_DIR/docker-compose.yml" << 'EOF'
version: '3.8'

services:
  tambo:
    image: ghcr.io/tambo-ai/tambo:latest
    container_name: auri-tambo
    ports:
      - "3001:3001"
    environment:
      - NODE_ENV=development
      - PORT=3001
      - LOG_LEVEL=info
      - DATABASE_URL=file:/data/tambo.db
    env_file:
      - .env.tambo
    volumes:
      - ./tambo-data:/data
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3001/health"]
      interval: 10s
      timeout: 5s
      retries: 3
EOF

    echo "✓ Created docker-compose.yml"
}

# Create environment file
create_env_file() {
    ENV_FILE="$AURI_DIR/.env.tambo"

    if [ -f "$ENV_FILE" ]; then
        echo "✓ Environment file already exists"
        return 0
    fi

    cat > "$ENV_FILE" << 'EOF'
# Tambo Local Configuration for Auri
# Add your LLM API key below (uncomment one):

# For OpenAI (GPT-4, etc):
# OPENAI_API_KEY=sk-your-key-here

# For Anthropic (Claude):
# ANTHROPIC_API_KEY=sk-ant-your-key-here
EOF

    echo "✓ Created environment file"
    echo ""
    echo "⚠️  IMPORTANT: You need to add your LLM API key!"
    echo "   Edit: $ENV_FILE"
}

# Create helper scripts
create_scripts() {
    echo ""
    echo "Creating helper scripts..."

    # Start script
    cat > "$AURI_DIR/start-tambo.sh" << 'SCRIPT'
#!/bin/bash
cd ~/.auri
docker compose up -d
echo "Tambo starting at http://localhost:3001"
echo "Use 'docker compose logs -f' to view logs"
SCRIPT
    chmod +x "$AURI_DIR/start-tambo.sh"

    # Stop script
    cat > "$AURI_DIR/stop-tambo.sh" << 'SCRIPT'
#!/bin/bash
cd ~/.auri
docker compose down
echo "Tambo stopped"
SCRIPT
    chmod +x "$AURI_DIR/stop-tambo.sh"

    # Logs script
    cat > "$AURI_DIR/tambo-logs.sh" << 'SCRIPT'
#!/bin/bash
cd ~/.auri
docker compose logs -f tambo
SCRIPT
    chmod +x "$AURI_DIR/tambo-logs.sh"

    echo "✓ Created start-tambo.sh, stop-tambo.sh, tambo-logs.sh"
}

# Pull the Docker image
pull_image() {
    echo ""
    echo "Pulling Tambo Docker image..."
    echo "(This may take a minute on first run)"

    if docker pull ghcr.io/tambo-ai/tambo:latest; then
        echo "✓ Image pulled successfully"
        return 0
    else
        echo "⚠️  Could not pull official image"
        echo "   The image may not be publicly available yet."
        echo ""
        echo "   Alternative: You can build from source instead."
        echo "   Run: ./scripts/setup-tambo-source.sh"
        return 1
    fi
}

# Main
main() {
    echo "Checking prerequisites..."
    echo ""

    check_docker || exit 1

    setup_dirs
    create_docker_compose
    create_env_file
    create_scripts

    echo ""
    echo "Attempting to pull Tambo image..."
    if ! pull_image; then
        echo ""
        echo "=========================================="
        echo "  Docker image not available"
        echo "=========================================="
        echo ""
        echo "The Tambo Docker image may not be public yet."
        echo ""
        echo "Options:"
        echo "1. Use cloud Tambo (already works, just needs TAMBO_API_KEY)"
        echo "2. Build from source (requires more RAM):"
        echo "   ./scripts/setup-tambo-source.sh"
        echo ""
        exit 1
    fi

    echo ""
    echo "=========================================="
    echo "  Setup Complete!"
    echo "=========================================="
    echo ""
    echo "Next steps:"
    echo ""
    echo "1. Add your LLM API key:"
    echo "   nano ~/.auri/.env.tambo"
    echo ""
    echo "2. Start Tambo:"
    echo "   ~/.auri/start-tambo.sh"
    echo ""
    echo "3. Run Auri with local Tambo:"
    echo "   TAMBO_LOCAL=true npm start"
    echo ""
    echo "Useful commands:"
    echo "  ~/.auri/start-tambo.sh  - Start Tambo"
    echo "  ~/.auri/stop-tambo.sh   - Stop Tambo"
    echo "  ~/.auri/tambo-logs.sh   - View logs"
    echo ""
    echo "Tambo API: http://localhost:3001"
    echo ""
}

main "$@"
