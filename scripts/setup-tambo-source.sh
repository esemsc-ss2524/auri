#!/bin/bash

# Auri - Local Tambo Setup (Build from Source)
# Use this if Docker image is not available
# Requires ~4GB RAM free during build

set +e

TAMBO_DIR="${HOME}/.auri/tambo"
TAMBO_REPO="https://github.com/tambo-ai/tambo.git"

# Limit Node.js memory to 3GB (leaves room for system)
export NODE_OPTIONS="--max-old-space-size=3072"

echo "=========================================="
echo "  Auri - Local Tambo Setup (Source)"
echo "=========================================="
echo ""
echo "⚠️  This requires ~4GB free RAM during build"
echo "   Close other applications to free memory"
echo ""

# Check prerequisites
check_prereqs() {
    echo "Checking prerequisites..."

    if ! command -v git &> /dev/null; then
        echo "❌ Git not found"
        return 1
    fi
    echo "✓ Git"

    if ! command -v node &> /dev/null; then
        echo "❌ Node.js not found"
        return 1
    fi

    NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
    if [ "$NODE_VERSION" -lt 20 ]; then
        echo "❌ Node.js 20+ required (found v$NODE_VERSION)"
        return 1
    fi
    echo "✓ Node.js v$(node -v)"

    if ! command -v npm &> /dev/null; then
        echo "❌ npm not found"
        return 1
    fi
    echo "✓ npm"

    # Check available memory
    FREE_MEM=$(free -m | awk '/^Mem:/{print $7}')
    echo ""
    echo "Available memory: ${FREE_MEM}MB"
    if [ "$FREE_MEM" -lt 3000 ]; then
        echo "⚠️  Less than 3GB free - build may fail"
        echo "   Close other applications and try again"
        read -p "Continue anyway? (y/N) " -n 1 -r
        echo
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            exit 1
        fi
    fi

    return 0
}

# Clone repository
clone_repo() {
    echo ""
    echo "Step 1/4: Cloning repository..."

    mkdir -p "$(dirname "$TAMBO_DIR")"

    if [ -d "$TAMBO_DIR/.git" ]; then
        echo "  Updating existing clone..."
        cd "$TAMBO_DIR"
        git fetch origin main
        git reset --hard origin/main
    else
        rm -rf "$TAMBO_DIR" 2>/dev/null
        echo "  Cloning (shallow)..."
        git clone --depth 1 "$TAMBO_REPO" "$TAMBO_DIR"
    fi

    echo "✓ Repository ready"
}

# Install dependencies
install_deps() {
    echo ""
    echo "Step 2/4: Installing dependencies..."
    echo "  (This may take several minutes)"

    cd "$TAMBO_DIR"

    # Check if already installed
    if [ -d "node_modules" ]; then
        echo "  Dependencies exist, verifying..."
        if npm ls --depth=0 &>/dev/null; then
            echo "✓ Dependencies OK"
            return 0
        fi
        echo "  Reinstalling..."
        rm -rf node_modules
    fi

    # Install with legacy peer deps to avoid conflicts
    npm install --legacy-peer-deps 2>&1 | tail -5

    if [ -d "node_modules" ]; then
        echo "✓ Dependencies installed"
        return 0
    else
        echo "❌ Failed to install dependencies"
        return 1
    fi
}

# Build (optional)
build_project() {
    echo ""
    echo "Step 3/4: Building..."

    cd "$TAMBO_DIR"

    # Skip if already built
    if [ -d "dist" ] || [ -d ".next" ]; then
        echo "✓ Already built"
        return 0
    fi

    # Check for build script
    if ! grep -q '"build"' package.json; then
        echo "  No build script, skipping"
        return 0
    fi

    echo "  Building (this may take a few minutes)..."
    echo "  Memory limit: 3GB"

    # Build with timeout
    timeout 600 npm run build 2>&1 | tail -10

    echo "✓ Build complete (or skipped)"
}

# Setup environment
setup_env() {
    echo ""
    echo "Step 4/4: Setting up environment..."

    ENV_FILE="$TAMBO_DIR/.env"

    if [ ! -f "$ENV_FILE" ]; then
        cat > "$ENV_FILE" << 'EOF'
# Tambo Local Configuration
PORT=3001
NODE_ENV=development
LOG_LEVEL=info
DATABASE_URL=file:./tambo.db

# Add your LLM API key (uncomment one):
# OPENAI_API_KEY=sk-your-key-here
# ANTHROPIC_API_KEY=sk-ant-your-key-here
EOF
        echo "✓ Created .env"
    else
        echo "✓ .env exists"
    fi

    # Create start script
    cat > "${HOME}/.auri/start-tambo.sh" << 'SCRIPT'
#!/bin/bash
export NODE_OPTIONS="--max-old-space-size=2048"
cd ~/.auri/tambo

# Try different start commands
npm run start:api 2>/dev/null || \
npm run dev 2>/dev/null || \
npm start 2>/dev/null || \
echo "Could not start Tambo - check package.json for scripts"
SCRIPT
    chmod +x "${HOME}/.auri/start-tambo.sh"
    echo "✓ Created start script"
}

# Main
main() {
    check_prereqs || exit 1
    clone_repo || exit 1
    install_deps || exit 1
    build_project
    setup_env

    echo ""
    echo "=========================================="
    echo "  Setup Complete!"
    echo "=========================================="
    echo ""
    echo "1. Add your LLM API key:"
    echo "   nano ~/.auri/tambo/.env"
    echo ""
    echo "2. Start Tambo:"
    echo "   ~/.auri/start-tambo.sh"
    echo ""
    echo "3. Run Auri with local Tambo:"
    echo "   TAMBO_LOCAL=true npm start"
    echo ""
}

main "$@"
