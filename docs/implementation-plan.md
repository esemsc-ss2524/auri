# Auri Implementation Plan

## Overview

This document outlines the phased implementation plan for building Auri, a generative desktop assistant for Ubuntu. The plan is structured to deliver a functional MVP quickly while maintaining a solid foundation for future enhancements.

---

## Phase Summary

| Phase | Name | Duration | Deliverable |
|-------|------|----------|-------------|
| 1 | Project Foundation | Day 1 | Boilerplate, build system, dev environment |
| 2 | File Watcher | Day 1 | Screenshot detection working |
| 3 | Overlay System | Day 1-2 | Floating windows spawn correctly |
| 4 | LLM Integration | Day 2 | Screenshot analysis working |
| 5 | Tambo + UI | Day 2-3 | Dynamic components render |
| 6 | Actions | Day 3 | End-to-end flow complete |
| 7 | Polish | Day 3+ | UX refinements, testing |

---

## Phase 1: Project Foundation

### Goal
Set up the Electron + React + TypeScript project with proper tooling.

### Tasks

#### 1.1 Initialize Project
```bash
mkdir auri && cd auri
npm init -y
```

#### 1.2 Install Core Dependencies
```bash
# Electron
npm install electron
npm install -D electron-builder

# React
npm install react react-dom
npm install -D @types/react @types/react-dom

# TypeScript
npm install -D typescript @types/node

# Build tools
npm install -D vite @vitejs/plugin-react

# File watching
npm install chokidar

# Tambo
npm install @anthropic-ai/tambo-react

# Utilities
npm install zod electron-store
```

#### 1.3 Create Project Structure
```
auri/
├── package.json
├── tsconfig.json
├── vite.config.ts
├── electron-builder.json
├── src/
│   ├── main/
│   │   ├── main.ts           # Electron entry
│   │   ├── preload.ts        # Preload script
│   │   ├── watcher.ts        # File watcher
│   │   ├── windowManager.ts  # Overlay management
│   │   └── ipc.ts            # IPC handlers
│   ├── renderer/
│   │   ├── index.html
│   │   ├── index.tsx         # React entry
│   │   ├── App.tsx
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── services/
│   │   └── tambo/
│   └── shared/
│       └── types.ts          # Shared types
├── docs/
└── README.md
```

#### 1.4 Configure TypeScript
```json
// tsconfig.json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "jsx": "react-jsx",
    "outDir": "./dist",
    "baseUrl": "./src",
    "paths": {
      "@/*": ["./*"],
      "@main/*": ["main/*"],
      "@renderer/*": ["renderer/*"],
      "@shared/*": ["shared/*"]
    }
  },
  "include": ["src/**/*"]
}
```

#### 1.5 Configure Vite for Renderer
```typescript
// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  root: './src/renderer',
  base: './',
  build: {
    outDir: '../../dist/renderer',
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@renderer': path.resolve(__dirname, './src/renderer'),
      '@shared': path.resolve(__dirname, './src/shared'),
    },
  },
});
```

#### 1.6 Package.json Scripts
```json
{
  "scripts": {
    "dev": "concurrently \"npm run dev:renderer\" \"npm run dev:main\"",
    "dev:renderer": "vite",
    "dev:main": "tsc -p tsconfig.main.json --watch",
    "build": "npm run build:renderer && npm run build:main",
    "build:renderer": "vite build",
    "build:main": "tsc -p tsconfig.main.json",
    "start": "electron ./dist/main/main.js",
    "package": "electron-builder"
  }
}
```

### Deliverable
- Project runs with `npm run dev`
- Electron window opens
- React renders "Hello Auri"
- Hot reload works

### Verification
```bash
npm run dev
# Should see Electron window with React content
```

---

## Phase 2: File Watcher

### Goal
Detect when new screenshots are added to `~/Pictures/Screenshots`.

### Tasks

#### 2.1 Create Watcher Module
```typescript
// src/main/watcher.ts
import chokidar from 'chokidar';
import path from 'path';
import os from 'os';

interface WatcherOptions {
  onNewScreenshot: (filePath: string) => void;
  debounceMs?: number;
}

export function createScreenshotWatcher(options: WatcherOptions) {
  const screenshotDir = path.join(
    os.homedir(),
    'Pictures',
    'Screenshots'
  );

  const watcher = chokidar.watch(screenshotDir, {
    ignored: /(^|[\/\\])\../,  // Ignore dotfiles
    persistent: true,
    ignoreInitial: true,       // Don't process existing files
    awaitWriteFinish: {
      stabilityThreshold: 300, // Wait for file to finish writing
      pollInterval: 100,
    },
  });

  watcher.on('add', (filePath) => {
    const ext = path.extname(filePath).toLowerCase();
    if (['.png', '.jpg', '.jpeg'].includes(ext)) {
      console.log(`New screenshot detected: ${filePath}`);
      options.onNewScreenshot(filePath);
    }
  });

  watcher.on('error', (error) => {
    console.error('Watcher error:', error);
  });

  return {
    close: () => watcher.close(),
  };
}
```

#### 2.2 Integrate with Main Process
```typescript
// src/main/main.ts
import { app } from 'electron';
import { createScreenshotWatcher } from './watcher';

let watcher: ReturnType<typeof createScreenshotWatcher>;

app.whenReady().then(() => {
  watcher = createScreenshotWatcher({
    onNewScreenshot: (filePath) => {
      console.log('Screenshot detected:', filePath);
      // Phase 3: Will spawn overlay here
    },
  });
});

app.on('will-quit', () => {
  watcher?.close();
});
```

### Deliverable
- Console logs when screenshot is taken
- Ignores non-image files
- Debounces rapid successive screenshots

### Verification
```bash
npm run dev
# Take a screenshot with Print Screen
# Should see "Screenshot detected: /path/to/screenshot.png" in console
```

---

## Phase 3: Overlay System

### Goal
Spawn floating overlay windows when screenshots are detected.

### Tasks

#### 3.1 Create Window Manager
```typescript
// src/main/windowManager.ts
import { BrowserWindow, screen } from 'electron';
import path from 'path';

interface OverlayWindow {
  id: number;
  window: BrowserWindow;
  screenshotPath: string;
}

class WindowManager {
  private overlays: Map<number, OverlayWindow> = new Map();

  createOverlay(screenshotPath: string): BrowserWindow {
    // Get cursor position for window placement
    const cursorPoint = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursorPoint);

    // Calculate position (offset from cursor, clamped to screen)
    const width = 360;
    const height = 420;
    const x = Math.min(
      cursorPoint.x + 20,
      display.bounds.x + display.bounds.width - width - 20
    );
    const y = Math.min(
      cursorPoint.y + 20,
      display.bounds.y + display.bounds.height - height - 20
    );

    const window = new BrowserWindow({
      width,
      height,
      x,
      y,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      resizable: false,
      skipTaskbar: true,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, 'preload.js'),
      },
    });

    // Load renderer
    if (process.env.NODE_ENV === 'development') {
      window.loadURL('http://localhost:5173');
    } else {
      window.loadFile(path.join(__dirname, '../renderer/index.html'));
    }

    // Send screenshot path after load
    window.webContents.on('did-finish-load', () => {
      window.webContents.send('screenshot:new', {
        path: screenshotPath,
        timestamp: Date.now(),
      });
    });

    // Track window
    this.overlays.set(window.id, {
      id: window.id,
      window,
      screenshotPath,
    });

    window.on('closed', () => {
      this.overlays.delete(window.id);
    });

    return window;
  }

  closeOverlay(windowId: number): void {
    const overlay = this.overlays.get(windowId);
    if (overlay) {
      overlay.window.close();
    }
  }

  closeAll(): void {
    this.overlays.forEach((overlay) => {
      overlay.window.close();
    });
  }
}

export const windowManager = new WindowManager();
```

#### 3.2 Create Preload Script
```typescript
// src/main/preload.ts
import { contextBridge, ipcRenderer } from 'electron';

const auriAPI = {
  onScreenshot: (callback: (data: { path: string; timestamp: number }) => void) => {
    const handler = (_event: any, data: any) => callback(data);
    ipcRenderer.on('screenshot:new', handler);
    return () => ipcRenderer.removeListener('screenshot:new', handler);
  },

  closeOverlay: () => {
    ipcRenderer.send('overlay:close');
  },

  resizeOverlay: (width: number, height: number) => {
    ipcRenderer.send('overlay:resize', { width, height });
  },
};

contextBridge.exposeInMainWorld('auriAPI', auriAPI);
```

#### 3.3 Create Basic Overlay UI
```tsx
// src/renderer/App.tsx
import { useState, useEffect } from 'react';
import './styles.css';

export function App() {
  const [screenshot, setScreenshot] = useState<{
    path: string;
    timestamp: number;
  } | null>(null);

  useEffect(() => {
    const unsubscribe = window.auriAPI.onScreenshot((data) => {
      setScreenshot(data);
    });
    return unsubscribe;
  }, []);

  return (
    <div className="overlay-container">
      <div className="overlay-header">
        <span>Auri</span>
        <button onClick={() => window.auriAPI.closeOverlay()}>×</button>
      </div>

      <div className="overlay-body">
        {screenshot ? (
          <>
            <p>Screenshot detected!</p>
            <p className="path">{screenshot.path}</p>
          </>
        ) : (
          <p>Waiting for screenshot...</p>
        )}
      </div>
    </div>
  );
}
```

#### 3.4 Add Overlay Styles
```css
/* src/renderer/styles.css */
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  background: transparent;
  font-family: system-ui, -apple-system, sans-serif;
}

.overlay-container {
  width: 360px;
  height: 420px;
  background: rgba(255, 255, 255, 0.95);
  backdrop-filter: blur(10px);
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.overlay-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background: rgba(0, 0, 0, 0.05);
  -webkit-app-region: drag;  /* Enable dragging */
}

.overlay-header button {
  -webkit-app-region: no-drag;
  background: none;
  border: none;
  font-size: 20px;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 4px;
}

.overlay-header button:hover {
  background: rgba(0, 0, 0, 0.1);
}

.overlay-body {
  flex: 1;
  padding: 16px;
  overflow-y: auto;
}

.path {
  font-size: 12px;
  color: #666;
  word-break: break-all;
  margin-top: 8px;
}
```

### Deliverable
- Overlay window appears near cursor when screenshot is taken
- Window is frameless and always on top
- Close button works
- Window is draggable

### Verification
```bash
npm run dev
# Take a screenshot
# Overlay should appear showing the screenshot path
```

---

## Phase 4: LLM Integration

### Goal
Send screenshots to LLM for classification and data extraction.

### Tasks

#### 4.1 Create LLM Service
```typescript
// src/main/services/llm.ts
import { GoogleGenerativeAI } from '@google/generative-ai';
import fs from 'fs/promises';
import path from 'path';

interface AnalysisResult {
  classification: {
    type: 'event' | 'checklist' | 'receipt' | 'note' | 'unknown';
    confidence: number;
  };
  component: string;
  props: Record<string, unknown>;
  suggestedActions: Array<{
    id: string;
    label: string;
    type: 'primary' | 'secondary';
  }>;
}

export class LLMService {
  private genAI: GoogleGenerativeAI;
  private model: string;

  constructor(apiKey: string, model = 'gemini-2.5-flash-lite') {
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.model = model;
  }

  async analyze(imagePath: string): Promise<AnalysisResult> {
    // Read and encode image
    const imageBuffer = await fs.readFile(imagePath);
    const base64Image = imageBuffer.toString('base64');

    // Detect mime type from extension
    const ext = path.extname(imagePath).toLowerCase();
    const mimeType = ext === '.png' ? 'image/png' :
                     ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' :
                     'image/png';

    const model = this.genAI.getGenerativeModel({ model: this.model });

    const result = await model.generateContent({
      contents: [{
        role: 'user',
        parts: [
          { text: this.getPrompt() },
          {
            inlineData: {
              mimeType,
              data: base64Image,
            },
          },
        ],
      }],
      generationConfig: {
        maxOutputTokens: 1000,
        responseMimeType: 'application/json',
      },
    });

    const content = result.response.text();
    if (!content) {
      throw new Error('Empty LLM response');
    }

    return JSON.parse(content) as AnalysisResult;
  }

  private getPrompt(): string {
    return `
Analyze this screenshot and classify its content.

CLASSIFICATION TYPES:
- event: Concert flyer, event poster, invitation, meeting notice
- checklist: Todo list, shopping list, task list
- receipt: Store receipt, invoice, bill, payment confirmation
- note: Study notes, educational content, diagrams
- unknown: Content that doesn't fit above categories

COMPONENTS (choose based on classification):
- EventToCalendar: For events
- ChecklistToTasks: For checklists
- ReceiptToExpense: For receipts
- NoteToFlashcards: For study notes
- GenericContent: For unknown

Extract relevant structured data as props for the component.

Respond ONLY with valid JSON in this exact format:
{
  "classification": {
    "type": "event|checklist|receipt|note|unknown",
    "confidence": 0.0-1.0
  },
  "component": "ComponentName",
  "props": {
    // Component-specific extracted data
  },
  "suggestedActions": [
    { "id": "action_id", "label": "Display Label", "type": "primary|secondary" }
  ]
}
`;
  }
}
```

#### 4.2 Add IPC Handler for Analysis
```typescript
// src/main/ipc.ts
import { ipcMain, BrowserWindow } from 'electron';
import { LLMService } from './services/llm';

let llmService: LLMService;

export function setupIPC() {
  // Initialize LLM service (get API key from env or keychain)
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    llmService = new LLMService(apiKey);
  }

  ipcMain.handle('llm:analyze', async (event, path: string) => {
    if (!llmService) {
      return {
        success: false,
        error: 'LLM not configured. Set GEMINI_API_KEY.',
      };
    }

    try {
      const result = await llmService.analyze(path);
      return { success: true, data: result };
    } catch (error: any) {
      console.error('LLM analysis error:', error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.on('overlay:close', (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    window?.close();
  });

  ipcMain.on('overlay:resize', (event, { width, height }) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    window?.setSize(width, height, true);
  });
}
```

#### 4.3 Update Preload with Analyze Method
```typescript
// Add to preload.ts
analyzeScreenshot: (path: string): Promise<any> => {
  return ipcRenderer.invoke('llm:analyze', path);
},
```

#### 4.4 Update Renderer to Show Analysis
```tsx
// Update App.tsx
useEffect(() => {
  const unsubscribe = window.auriAPI.onScreenshot(async (data) => {
    setScreenshot(data);
    setStatus('analyzing');

    try {
      const result = await window.auriAPI.analyzeScreenshot(data.path);
      if (result.success) {
        setAnalysis(result.data);
        setStatus('ready');
      } else {
        setError(result.error);
        setStatus('error');
      }
    } catch (err: any) {
      setError(err.message);
      setStatus('error');
    }
  });
  return unsubscribe;
}, []);
```

### Deliverable
- Screenshot is sent to Gemini 2.5 Flash Lite
- JSON response is parsed
- Classification and props are available

### Verification
```bash
GEMINI_API_KEY=your-api-key npm run dev
# Take screenshot of a concert flyer
# Should see classification and extracted data in overlay
```

---

## Phase 5: Tambo + UI Components

### Goal
Dynamically render UI components based on LLM classification using Tambo.

### Tasks

#### 5.1 Set Up Tambo Registry
Create registry as defined in `tambo-integration.md`.

#### 5.2 Create Domain Components
Implement all domain components as specified in `components.md`:
- `EventToCalendar`
- `ChecklistToTasks`
- `ReceiptToExpense`
- `NoteToFlashcards`
- `GenericContent`

#### 5.3 Integrate TamboRenderer
Wire up the renderer to use LLM analysis results.

#### 5.4 Add Inline Editing
Make all extracted fields editable.

### Deliverable
- Correct component renders based on screenshot type
- Props from LLM populate component
- Fields are editable

### Verification
```bash
npm run dev
# Screenshot an event flyer → EventToCalendar renders
# Screenshot a receipt → ReceiptToExpense renders
```

---

## Phase 6: Actions

### Goal
Execute actions (calendar, tasks, etc.) when user confirms.

### Tasks

#### 6.1 Create Action Registry
```typescript
// src/main/services/actions/index.ts
import { createCalendarEvent } from './calendar';
import { createTasks } from './tasks';
import { logExpense } from './expense';
import { exportFlashcards } from './flashcards';

const actionHandlers = new Map<string, Function>([
  ['calendar:create', createCalendarEvent],
  ['tasks:create', createTasks],
  ['expense:log', logExpense],
  ['flashcards:export', exportFlashcards],
]);

export function executeAction(type: string, payload: unknown) {
  const handler = actionHandlers.get(type);
  if (!handler) {
    throw new Error(`Unknown action: ${type}`);
  }
  return handler(payload);
}
```

#### 6.2 Implement Calendar Action
Generate .ics file and open with system handler.

#### 6.3 Implement Tasks Action
For MVP: Copy to clipboard as formatted list.

#### 6.4 Wire Up IPC
```typescript
ipcMain.handle('action:execute', async (event, { type, payload }) => {
  try {
    const result = await executeAction(type, payload);
    return { success: true, data: result };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
});
```

### Deliverable
- User can confirm action
- Action executes (e.g., calendar file opens)
- Success/error feedback shown

### Verification
```bash
npm run dev
# Screenshot event flyer
# Click "Add to Calendar"
# System calendar should open with event
```

---

## Phase 7: Polish

### Goal
Improve UX, add error handling, and prepare for demo.

### Tasks

#### 7.1 Loading States
- Add spinner during LLM analysis
- Show progress indicator

#### 7.2 Error Handling
- Graceful fallback for LLM errors
- Retry button for failed actions
- Timeout handling

#### 7.3 Visual Polish
- Smooth animations
- Consistent styling
- Icon additions

#### 7.4 Keyboard Shortcuts
- Escape to dismiss
- Enter to confirm primary action

#### 7.5 Testing
- Manual E2E testing of all flows
- Edge case handling

#### 7.6 Documentation
- Update README with setup instructions
- Add demo video/gif

### Deliverable
- Polished, demo-ready experience
- No crashes on edge cases
- Clear user feedback

---

## Implementation Checklist

### Day 1
- [ ] Phase 1: Project setup complete
- [ ] Phase 2: File watcher working
- [ ] Phase 3: Overlay spawning

### Day 2
- [ ] Phase 4: LLM integration working
- [ ] Phase 5: Tambo rendering components

### Day 3
- [ ] Phase 6: Actions executing
- [ ] Phase 7: Polish and demo prep

---

## Risk Mitigation

| Risk | Mitigation |
|------|------------|
| LLM API down | Implement mock mode with hardcoded responses |
| Slow LLM response | Show skeleton UI while loading |
| Vision misclassification | Allow manual component selection |
| Linux window quirks | Test on target Ubuntu version early |

---

## Demo Script

1. **Start app**: "Auri runs silently in background"
2. **Screenshot event flyer**: "Watch as overlay appears"
3. **Show classification**: "LLM identifies this as an event"
4. **Review extracted data**: "Title, date, location extracted"
5. **Edit if needed**: "Easy to correct any mistakes"
6. **Confirm action**: "One click to add to calendar"
7. **Show calendar**: "Event is created!"
8. **Repeat with checklist**: "Works for any content type"

---

## Post-Hackathon Roadmap

1. **System tray integration**
2. **Settings UI**
3. **Multiple LLM provider support**
4. **Local LLM (Ollama) support**
5. **Real integrations (Google Calendar, Todoist)**
6. **Cross-platform support**
7. **Plugin system**
