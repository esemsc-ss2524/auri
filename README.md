# Auri

A generative desktop assistant for Ubuntu that transforms screenshots into actionable workflows.

## Overview

Auri is a lightweight personal desktop assistant that turns passive screenshots into intelligent workflows. When you take a screenshot, Auri instantly spawns a floating overlay widget, analyzes the content using AI, and renders a dynamic UI for the detected action.

**Examples:**
- Screenshot a concert flyer → Auri offers a calendar UI
- Screenshot a checklist → Auri converts it into tasks
- Screenshot a receipt → Auri creates an expense entry
- Screenshot a study note → Auri generates flashcards

## Tech Stack

- **Desktop**: Electron
- **UI**: React + Tambo (dynamic UI generation)
- **AI**: Gemini 2.5 Flash Lite (vision + classification)
- **File System**: chokidar (screenshot detection)

## Getting Started

### Prerequisites

- Node.js 18+
- npm 9+
- Ubuntu (or other Linux distribution)

### Installation

```bash
# Clone the repository
git clone https://github.com/your-org/auri.git
cd auri

# Install dependencies
npm install
```

### Configuration

Set your Gemini API key:

```bash
export GEMINI_API_KEY=your-api-key
```

### Development

```bash
# Start the development server
npm run dev
```

This runs both the Vite dev server (for React) and the Electron main process.

### Build

```bash
# Build for production
npm run build

# Package the app
npm run package
```

## Project Structure

```
auri/
├── src/
│   ├── main/           # Electron main process
│   │   ├── main.ts     # App entry point
│   │   ├── preload.ts  # Preload script
│   │   ├── watcher.ts  # Screenshot watcher
│   │   └── services/   # Backend services
│   ├── renderer/       # React frontend
│   │   ├── App.tsx     # Root component
│   │   ├── components/ # UI components
│   │   ├── hooks/      # React hooks
│   │   └── tambo/      # Tambo registry
│   └── shared/         # Shared types
├── docs/               # Technical documentation
└── package.json
```

## Documentation

See the [docs/](./docs/) folder for detailed technical documentation:

- [Architecture](./docs/architecture.md) - System design and data flow
- [Components](./docs/components.md) - UI component specifications
- [API Design](./docs/api-design.md) - IPC and service APIs
- [Tambo Integration](./docs/tambo-integration.md) - Dynamic UI generation
- [Implementation Plan](./docs/implementation-plan.md) - Development roadmap

## License

MIT
