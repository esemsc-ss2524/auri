#!/bin/bash

# Auri - Local Tambo Setup Script
# This script sets up a local Tambo instance for Auri

set -e

TAMBO_DIR="${HOME}/.auri/tambo"
TAMBO_REPO="https://github.com/tambo-ai/tambo.git"

echo "=========================================="
echo "  Auri - Local Tambo Setup"
echo "=========================================="
echo ""

# Check Node.js version
check_node() {
    if ! command -v node &> /dev/null; then
        echo "❌ Node.js is not installed"
        echo "   Please install Node.js 22+ from https://nodejs.org"
        exit 1
    fi

    NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
    if [ "$NODE_VERSION" -lt 20 ]; then
        echo "❌ Node.js version 20+ required (found v$NODE_VERSION)"
        echo "   Please upgrade Node.js from https://nodejs.org"
        exit 1
    fi
    echo "✓ Node.js v$(node -v | cut -d'v' -f2)"
}

# Check npm version
check_npm() {
    if ! command -v npm &> /dev/null; then
        echo "❌ npm is not installed"
        exit 1
    fi
    echo "✓ npm v$(npm -v)"
}

# Check Docker (optional but recommended)
check_docker() {
    if command -v docker &> /dev/null; then
        echo "✓ Docker available"
        DOCKER_AVAILABLE=true
    else
        echo "⚠ Docker not found (optional, for database)"
        DOCKER_AVAILABLE=false
    fi
}

# Check Git
check_git() {
    if ! command -v git &> /dev/null; then
        echo "❌ Git is not installed"
        exit 1
    fi
    echo "✓ Git available"
}

# Clone or update Tambo repo
setup_tambo_repo() {
    echo ""
    echo "Setting up Tambo repository..."

    mkdir -p "$(dirname "$TAMBO_DIR")"

    if [ -d "$TAMBO_DIR" ]; then
        echo "Updating existing Tambo installation..."
        cd "$TAMBO_DIR"
        git pull origin main
    else
        echo "Cloning Tambo repository..."
        git clone "$TAMBO_REPO" "$TAMBO_DIR"
        cd "$TAMBO_DIR"
    fi
}

# Install dependencies
install_deps() {
    echo ""
    echo "Installing dependencies (this may take a few minutes)..."
    cd "$TAMBO_DIR"
    npm install
}

# Setup environment file
setup_env() {
    echo ""
    echo "Setting up environment..."

    ENV_FILE="$TAMBO_DIR/.env"

    if [ ! -f "$ENV_FILE" ]; then
        cat > "$ENV_FILE" << EOF
# Tambo Local Configuration
PORT=3001
NODE_ENV=development
LOG_LEVEL=info

# Database (SQLite for local, no Docker needed)
DATABASE_URL=file:./tambo.db

# LLM Provider - uncomment and set ONE of these:
# OPENAI_API_KEY=your-openai-key
# ANTHROPIC_API_KEY=your-anthropic-key

# Optional: Enable debug logging
# DEBUG=tambo:*
EOF
        echo "✓ Created .env file at $ENV_FILE"
        echo ""
        echo "⚠ IMPORTANT: Edit $ENV_FILE and add your LLM API key!"
    else
        echo "✓ .env file already exists"
    fi
}

# Build Tambo
build_tambo() {
    echo ""
    echo "Building Tambo..."
    cd "$TAMBO_DIR"
    npm run build 2>/dev/null || echo "Build step skipped (may not be required)"
}

# Setup database
setup_database() {
    echo ""
    echo "Setting up database..."
    cd "$TAMBO_DIR"

    # Generate and run migrations
    npm run db:generate 2>/dev/null || true
    npm run db:migrate 2>/dev/null || npm run db:push 2>/dev/null || echo "Database setup skipped"
}

# Create start script
create_start_script() {
    START_SCRIPT="${HOME}/.auri/start-tambo.sh"

    cat > "$START_SCRIPT" << 'EOF'
#!/bin/bash
cd ~/.auri/tambo
npm run start:api
EOF

    chmod +x "$START_SCRIPT"
    echo "✓ Created start script at $START_SCRIPT"
}

# Main
main() {
    echo "Checking prerequisites..."
    echo ""

    check_git
    check_node
    check_npm
    check_docker

    setup_tambo_repo
    install_deps
    setup_env
    build_tambo
    setup_database
    create_start_script

    echo ""
    echo "=========================================="
    echo "  Setup Complete!"
    echo "=========================================="
    echo ""
    echo "Next steps:"
    echo ""
    echo "1. Edit ~/.auri/tambo/.env and add your LLM API key:"
    echo "   - For OpenAI: OPENAI_API_KEY=sk-..."
    echo "   - For Anthropic: ANTHROPIC_API_KEY=sk-ant-..."
    echo ""
    echo "2. Start Tambo manually (for testing):"
    echo "   ~/.auri/start-tambo.sh"
    echo ""
    echo "3. Or let Auri manage it automatically!"
    echo "   Set TAMBO_LOCAL=true when starting Auri"
    echo ""
    echo "Tambo API will run at: http://localhost:3001"
    echo ""
}

main "$@"
