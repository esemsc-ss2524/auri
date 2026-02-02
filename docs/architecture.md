# Auri Architecture Documentation

## Overview

Auri is a generative desktop assistant for Ubuntu that transforms screenshots into actionable, intelligent workflows through AI-driven dynamic interfaces.

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Ubuntu Desktop                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────┐     ┌──────────────────────────────────────┐  │
│  │  Screenshot  │     │           Electron App                │  │
│  │   Folder     │────▶│  ┌────────────────────────────────┐  │  │
│  │  ~/Pictures/ │     │  │       Main Process             │  │  │
│  │  Screenshots │     │  │  ┌─────────────────────────┐   │  │  │
│  └──────────────┘     │  │  │   File Watcher          │   │  │  │
│                       │  │  │   (chokidar)            │   │  │  │
│                       │  │  └───────────┬─────────────┘   │  │  │
│                       │  │              │                  │  │  │
│                       │  │  ┌───────────▼─────────────┐   │  │  │
│                       │  │  │   Window Manager        │   │  │  │
│                       │  │  │   (Overlay Spawner)     │   │  │  │
│                       │  │  └───────────┬─────────────┘   │  │  │
│                       │  └──────────────┼────────────────┘   │  │
│                       │                 │ IPC                 │  │
│                       │  ┌──────────────▼────────────────┐   │  │
│                       │  │      Renderer Process         │   │  │
│                       │  │  ┌─────────────────────────┐  │   │  │
│                       │  │  │    React Application    │  │   │  │
│                       │  │  │  ┌───────────────────┐  │  │   │  │
│                       │  │  │  │  Tambo Renderer   │  │  │   │  │
│                       │  │  │  │  (Dynamic UI)     │  │  │   │  │
│                       │  │  │  └───────────────────┘  │  │   │  │
│                       │  │  └─────────────────────────┘  │   │  │
│                       │  └───────────────────────────────┘   │  │
│                       └──────────────────────────────────────┘  │
│                                          │                       │
└──────────────────────────────────────────┼───────────────────────┘
                                           │
                              ┌────────────▼────────────┐
                              │      External APIs      │
                              │  ┌──────────────────┐   │
                              │  │   LLM Service    │   │
                              │  │  (OpenAI/Local)  │   │
                              │  └──────────────────┘   │
                              │  ┌──────────────────┐   │
                              │  │  Calendar APIs   │   │
                              │  └──────────────────┘   │
                              │  ┌──────────────────┐   │
                              │  │   Task APIs      │   │
                              │  └──────────────────┘   │
                              └─────────────────────────┘
```

## Layer Breakdown

### 1. File System Layer

**Purpose**: Detect new screenshots in real-time

**Technology**: chokidar (Node.js file watcher)

**Responsibilities**:
- Monitor `~/Pictures/Screenshots` directory
- Detect `add` events for new image files
- Filter for supported formats (PNG, JPG, JPEG)
- Debounce rapid successive events
- Pass file path to Window Manager

**Configuration**:
```typescript
interface WatcherConfig {
  watchPath: string;           // ~/Pictures/Screenshots
  supportedFormats: string[];  // ['.png', '.jpg', '.jpeg']
  debounceMs: number;          // 300ms default
  ignoreInitial: boolean;      // true - don't process existing files
}
```

### 2. Electron Main Process

**Purpose**: Application lifecycle and window management

**Responsibilities**:
- Initialize file watcher on app start
- Spawn overlay windows on screenshot detection
- Manage window lifecycle (create, position, destroy)
- Handle IPC communication with renderers
- Manage system tray (stretch goal)

**Key Modules**:
- `main.ts` - App entry point
- `watcher.ts` - File system monitoring
- `windowManager.ts` - Overlay window creation/management
- `ipc.ts` - IPC handlers

### 3. Overlay Window System

**Purpose**: Display floating, interactive widgets

**Window Properties**:
```typescript
interface OverlayWindowConfig {
  width: 360;
  height: 420;
  frame: false;
  transparent: true;
  alwaysOnTop: true;
  resizable: false;
  skipTaskbar: true;
  webPreferences: {
    nodeIntegration: false;
    contextIsolation: true;
    preload: string;
  }
}
```

**Positioning Strategy**:
1. Get current mouse cursor position
2. Offset window to avoid cursor overlap
3. Clamp to screen bounds
4. Handle multi-monitor setups

### 4. React Renderer

**Purpose**: UI rendering and user interaction

**Structure**:
```
src/renderer/
├── App.tsx              # Root component
├── components/
│   ├── OverlayContainer.tsx
│   ├── LoadingState.tsx
│   ├── ErrorState.tsx
│   └── domain/          # Tambo-registered components
│       ├── EventToCalendar.tsx
│       ├── ChecklistToTasks.tsx
│       ├── ReceiptToExpense.tsx
│       └── NoteToFlashcards.tsx
├── hooks/
│   ├── useScreenshot.ts
│   ├── useLLMClassification.ts
│   └── useTamboRenderer.ts
├── services/
│   ├── llm.ts
│   └── actions.ts
└── tambo/
    └── registry.ts      # Component registration
```

### 5. AI/LLM Layer

**Purpose**: Screenshot analysis and UI decision-making

**Pipeline**:
```
Screenshot Image
      │
      ▼
┌─────────────────┐
│  Vision Model   │
│  (Image → Text) │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Classification │
│  (Intent Type)  │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Extraction     │
│  (Structured)   │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  UI Selection   │
│  (Component +   │
│   Props)        │
└─────────────────┘
```

**LLM Response Schema**:
```typescript
interface LLMResponse {
  classification: {
    type: 'event' | 'checklist' | 'receipt' | 'note' | 'unknown';
    confidence: number;
  };
  component: string;  // Tambo component name
  props: Record<string, unknown>;  // Dynamic props for component
  suggestedActions: Action[];
}

interface Action {
  id: string;
  label: string;
  type: 'primary' | 'secondary';
  handler: string;  // Action identifier
}
```

### 6. Tambo Integration

**Purpose**: Dynamic UI generation based on LLM output

**Registration Pattern**:
```typescript
// tambo/registry.ts
import { TamboRegistry } from '@tambo/react';

const registry = new TamboRegistry();

registry.register('EventToCalendar', {
  component: EventToCalendar,
  schema: eventSchema,
  description: 'Displays event details with calendar integration'
});

registry.register('ChecklistToTasks', {
  component: ChecklistToTasks,
  schema: checklistSchema,
  description: 'Converts checklist items to actionable tasks'
});

// ... more registrations
```

**Rendering Flow**:
```typescript
// Tambo receives LLM output and renders appropriate component
const { component, props } = llmResponse;
return <TamboRenderer component={component} props={props} />;
```

## Data Flow

### Screenshot → Action Complete Flow

```
1. User presses screenshot shortcut (e.g., Print Screen)
   │
2. Ubuntu saves screenshot to ~/Pictures/Screenshots/
   │
3. chokidar detects new file
   │
4. Main process receives file path
   │
5. WindowManager spawns overlay at cursor position
   │
6. Renderer loads with screenshot path via IPC
   │
7. Screenshot sent to LLM API (base64 encoded)
   │
8. LLM returns classification + component + props
   │
9. Tambo renders appropriate UI component
   │
10. User interacts with generated UI
    │
11. User confirms action
    │
12. Action executed (API call, file save, etc.)
    │
13. Success feedback shown
    │
14. Overlay dismissed (auto or manual)
```

## IPC Communication

### Channels

| Channel | Direction | Payload | Purpose |
|---------|-----------|---------|---------|
| `screenshot:new` | Main → Renderer | `{ path: string, timestamp: number }` | Notify renderer of new screenshot |
| `overlay:close` | Renderer → Main | `{ windowId: number }` | Request window closure |
| `overlay:resize` | Renderer → Main | `{ width: number, height: number }` | Request window resize |
| `action:execute` | Renderer → Main | `{ type: string, payload: object }` | Execute external action |
| `action:result` | Main → Renderer | `{ success: boolean, data?: object }` | Action execution result |

## Security Considerations

### Context Isolation
- Renderer processes run with `contextIsolation: true`
- No direct Node.js access in renderer
- All IPC through preload script

### API Key Management
- LLM API keys stored in system keychain (electron-keytar)
- Never exposed to renderer process
- All API calls made from main process

### Image Handling
- Screenshots read as base64 for LLM
- No persistent storage of processed images
- Original screenshots remain in user's folder

## Performance Considerations

### Overlay Spawn Time
- Target: < 200ms from screenshot to visible overlay
- Preload renderer bundle
- Lazy load Tambo components

### LLM Response Time
- Target: < 3s for classification + extraction
- Show loading state immediately
- Stream response if supported

### Memory Management
- Dispose overlay windows after dismissal
- Limit concurrent overlays (default: 3)
- Clear image data after LLM processing

## Error Handling

### Graceful Degradation
1. **LLM Unavailable**: Show manual classification UI
2. **Unknown Screenshot Type**: Display generic "unrecognized" UI with retry option
3. **Action Failure**: Show error with retry/dismiss options
4. **Window Creation Failure**: Log error, don't crash app

## Future Architecture Considerations

### Plugin System
- Allow third-party component registration
- Custom action handlers
- Theme customization

### Local LLM Support
- Ollama integration for offline use
- Fallback chain: Cloud → Local → Manual

### Cross-Platform
- macOS support (different screenshot paths)
- Windows support (different window behaviors)
