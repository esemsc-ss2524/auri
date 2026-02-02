# Auri API & IPC Design

## Overview

This document defines the internal APIs, IPC protocols, and external service integrations for Auri.

---

## IPC Protocol

Auri uses Electron's IPC (Inter-Process Communication) for communication between the main process and renderer processes.

### Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Main Process                            │
│  ┌─────────────────────────────────────────────────────┐    │
│  │                  IPC Handlers                        │    │
│  │  - screenshot:new                                    │    │
│  │  - overlay:*                                         │    │
│  │  - action:*                                          │    │
│  │  - llm:*                                             │    │
│  └─────────────────────────────────────────────────────┘    │
└──────────────────────────┬──────────────────────────────────┘
                           │ contextBridge
                           │
┌──────────────────────────▼──────────────────────────────────┐
│                     Preload Script                           │
│  ┌─────────────────────────────────────────────────────┐    │
│  │              window.auriAPI                          │    │
│  │  - onScreenshot(callback)                            │    │
│  │  - closeOverlay()                                    │    │
│  │  - resizeOverlay(width, height)                      │    │
│  │  - analyzeScreenshot(path)                           │    │
│  │  - executeAction(type, payload)                      │    │
│  └─────────────────────────────────────────────────────┘    │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│                    Renderer Process                          │
│  ┌─────────────────────────────────────────────────────┐    │
│  │              React Application                       │    │
│  │  Uses window.auriAPI for all main process            │    │
│  │  communication                                       │    │
│  └─────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────┘
```

---

## IPC Channels

### Screenshot Events

#### `screenshot:new`
**Direction**: Main → Renderer
**Purpose**: Notify overlay of new screenshot to process

```typescript
// Main process (send)
overlayWindow.webContents.send('screenshot:new', {
  path: '/home/user/Pictures/Screenshots/screenshot-2026-01-15.png',
  timestamp: 1705334400000,
  dimensions: { width: 1920, height: 1080 }
});

// Renderer (receive via preload)
window.auriAPI.onScreenshot((data: ScreenshotData) => {
  console.log('New screenshot:', data.path);
});

// Type definitions
interface ScreenshotData {
  path: string;
  timestamp: number;
  dimensions: {
    width: number;
    height: number;
  };
}
```

---

### Overlay Control

#### `overlay:close`
**Direction**: Renderer → Main
**Purpose**: Request overlay window closure

```typescript
// Preload exposure
closeOverlay: () => void;

// Renderer usage
window.auriAPI.closeOverlay();

// Main handler
ipcMain.on('overlay:close', (event) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  window?.close();
});
```

#### `overlay:resize`
**Direction**: Renderer → Main
**Purpose**: Dynamically resize overlay based on content

```typescript
// Preload exposure
resizeOverlay: (width: number, height: number) => void;

// Renderer usage
window.auriAPI.resizeOverlay(400, 500);

// Main handler
ipcMain.on('overlay:resize', (event, { width, height }) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  if (window) {
    // Animate resize for smooth UX
    window.setSize(width, height, true);
  }
});

// Constraints
const OVERLAY_CONSTRAINTS = {
  minWidth: 280,
  maxWidth: 500,
  minHeight: 200,
  maxHeight: 600,
};
```

#### `overlay:move`
**Direction**: Renderer → Main
**Purpose**: Move overlay window (for drag functionality)

```typescript
// Preload exposure
moveOverlay: (x: number, y: number) => void;

// Main handler
ipcMain.on('overlay:move', (event, { x, y }) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  window?.setPosition(x, y);
});
```

---

### LLM Operations

#### `llm:analyze`
**Direction**: Renderer → Main → Renderer
**Purpose**: Send screenshot for LLM analysis

```typescript
// Preload exposure
analyzeScreenshot: (path: string) => Promise<LLMAnalysisResult>;

// Renderer usage
const result = await window.auriAPI.analyzeScreenshot(screenshotPath);

// Main handler
ipcMain.handle('llm:analyze', async (event, path: string) => {
  try {
    const imageData = await fs.readFile(path);
    const base64 = imageData.toString('base64');

    const result = await llmService.analyze(base64);
    return { success: true, data: result };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// Response type
interface LLMAnalysisResult {
  success: boolean;
  data?: {
    classification: Classification;
    component: string;
    props: Record<string, unknown>;
    suggestedActions: Action[];
  };
  error?: string;
}

interface Classification {
  type: 'event' | 'checklist' | 'receipt' | 'note' | 'unknown';
  confidence: number;
}
```

---

### Action Execution

#### `action:execute`
**Direction**: Renderer → Main → Renderer
**Purpose**: Execute an action (calendar, task creation, etc.)

```typescript
// Preload exposure
executeAction: (type: string, payload: unknown) => Promise<ActionResult>;

// Renderer usage
const result = await window.auriAPI.executeAction('calendar:create', {
  title: 'Jazz Night',
  date: '2026-02-12',
  time: '20:00',
  location: 'London Jazz Club'
});

// Main handler
ipcMain.handle('action:execute', async (event, { type, payload }) => {
  const handler = actionHandlers.get(type);
  if (!handler) {
    return { success: false, error: `Unknown action: ${type}` };
  }

  try {
    const result = await handler(payload);
    return { success: true, data: result };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// Response type
interface ActionResult {
  success: boolean;
  data?: unknown;
  error?: string;
}
```

---

## Preload Script API

The preload script exposes a safe API to the renderer via `contextBridge`:

```typescript
// preload.ts
import { contextBridge, ipcRenderer } from 'electron';

const auriAPI = {
  // Screenshot events
  onScreenshot: (callback: (data: ScreenshotData) => void) => {
    const handler = (_event: IpcRendererEvent, data: ScreenshotData) => {
      callback(data);
    };
    ipcRenderer.on('screenshot:new', handler);
    return () => ipcRenderer.removeListener('screenshot:new', handler);
  },

  // Overlay control
  closeOverlay: () => {
    ipcRenderer.send('overlay:close');
  },

  resizeOverlay: (width: number, height: number) => {
    ipcRenderer.send('overlay:resize', { width, height });
  },

  moveOverlay: (x: number, y: number) => {
    ipcRenderer.send('overlay:move', { x, y });
  },

  // LLM operations
  analyzeScreenshot: (path: string): Promise<LLMAnalysisResult> => {
    return ipcRenderer.invoke('llm:analyze', path);
  },

  // Action execution
  executeAction: (type: string, payload: unknown): Promise<ActionResult> => {
    return ipcRenderer.invoke('action:execute', { type, payload });
  },

  // App info
  getVersion: (): Promise<string> => {
    return ipcRenderer.invoke('app:version');
  },
};

contextBridge.exposeInMainWorld('auriAPI', auriAPI);

// TypeScript declaration for renderer
declare global {
  interface Window {
    auriAPI: typeof auriAPI;
  }
}
```

---

## LLM Service API

### Internal LLM Service

```typescript
// services/llm.ts

interface LLMService {
  analyze(imageBase64: string): Promise<AnalysisResult>;
  setProvider(provider: 'gemini' | 'anthropic' | 'local'): void;
  setModel(model: string): void;
}

class LLMServiceImpl implements LLMService {
  private provider: LLMProvider;

  async analyze(imageBase64: string): Promise<AnalysisResult> {
    const prompt = this.buildPrompt();
    const response = await this.provider.complete({
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            {
              type: 'image_url',
              image_url: { url: `data:image/png;base64,${imageBase64}` }
            }
          ]
        }
      ],
      response_format: { type: 'json_object' }
    });

    return this.parseResponse(response);
  }

  private buildPrompt(): string {
    return `
Analyze this screenshot and determine what type of content it contains.

Classify it as one of:
- event: Concert flyer, event poster, invitation, meeting notice
- checklist: Todo list, shopping list, task list, checklist
- receipt: Store receipt, invoice, bill, payment confirmation
- note: Study notes, handwritten notes, educational content
- unknown: Anything that doesn't fit above categories

For each classification, extract relevant structured data.

Respond with JSON in this exact format:
{
  "classification": {
    "type": "event|checklist|receipt|note|unknown",
    "confidence": 0.0-1.0
  },
  "component": "EventToCalendar|ChecklistToTasks|ReceiptToExpense|NoteToFlashcards|GenericContent",
  "props": {
    // Component-specific extracted data
  },
  "suggestedActions": [
    { "id": "action_id", "label": "Action Label", "type": "primary|secondary" }
  ]
}
`;
  }
}
```

### LLM Provider Abstraction

```typescript
// services/llm/providers.ts

interface LLMProvider {
  complete(request: CompletionRequest): Promise<CompletionResponse>;
}

interface CompletionRequest {
  messages: Message[];
  response_format?: { type: 'json_object' | 'text' };
  max_tokens?: number;
  temperature?: number;
}

// Gemini Provider (Primary - using Gemini 2.5 Flash Lite)
class GeminiProvider implements LLMProvider {
  private apiKey: string;
  private model: string;

  constructor(apiKey: string, model = 'gemini-2.5-flash-lite') {
    this.apiKey = apiKey;
    this.model = model;
  }

  async complete(request: CompletionRequest): Promise<CompletionResponse> {
    const { GoogleGenerativeAI } = await import('@google/generative-ai');
    const genAI = new GoogleGenerativeAI(this.apiKey);
    const model = genAI.getGenerativeModel({ model: this.model });

    // Convert messages to Gemini format
    const parts = request.messages.flatMap(msg => {
      if (Array.isArray(msg.content)) {
        return msg.content.map(part => {
          if (part.type === 'text') {
            return { text: part.text };
          } else if (part.type === 'image_url') {
            // Extract base64 data from data URL
            const base64Data = part.image_url.url.split(',')[1];
            return {
              inlineData: {
                mimeType: 'image/png',
                data: base64Data,
              },
            };
          }
          return { text: '' };
        });
      }
      return [{ text: msg.content as string }];
    });

    const result = await model.generateContent({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        maxOutputTokens: request.max_tokens ?? 1000,
        responseMimeType: request.response_format?.type === 'json_object'
          ? 'application/json'
          : 'text/plain',
      },
    });

    return {
      content: result.response.text(),
      usage: {
        promptTokens: result.response.usageMetadata?.promptTokenCount,
        completionTokens: result.response.usageMetadata?.candidatesTokenCount,
      },
    };
  }
}

// Anthropic Provider
class AnthropicProvider implements LLMProvider {
  private client: Anthropic;

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey });
  }

  async complete(request: CompletionRequest): Promise<CompletionResponse> {
    const response = await this.client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: request.max_tokens ?? 1000,
      messages: this.convertMessages(request.messages),
    });

    return {
      content: response.content[0].text,
      usage: { /* map usage */ },
    };
  }
}

// Local Provider (Ollama)
class OllamaProvider implements LLMProvider {
  private baseUrl: string;

  constructor(baseUrl = 'http://localhost:11434') {
    this.baseUrl = baseUrl;
  }

  async complete(request: CompletionRequest): Promise<CompletionResponse> {
    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llava',  // Vision model
        messages: request.messages,
        stream: false,
      }),
    });

    const data = await response.json();
    return { content: data.message.content };
  }
}
```

---

## Action Handlers

### Handler Registry

```typescript
// services/actions/registry.ts

type ActionHandler = (payload: unknown) => Promise<unknown>;

class ActionRegistry {
  private handlers = new Map<string, ActionHandler>();

  register(type: string, handler: ActionHandler): void {
    this.handlers.set(type, handler);
  }

  get(type: string): ActionHandler | undefined {
    return this.handlers.get(type);
  }

  async execute(type: string, payload: unknown): Promise<unknown> {
    const handler = this.handlers.get(type);
    if (!handler) {
      throw new Error(`No handler registered for action: ${type}`);
    }
    return handler(payload);
  }
}
```

### Calendar Actions

```typescript
// services/actions/calendar.ts

interface CalendarEventPayload {
  title: string;
  date: string;
  time?: string;
  location?: string;
  description?: string;
  duration?: number;  // minutes
}

// Google Calendar integration
async function createGoogleCalendarEvent(payload: CalendarEventPayload) {
  // For MVP: Generate .ics file and open
  const icsContent = generateICS(payload);
  const tempPath = path.join(app.getPath('temp'), `auri-event-${Date.now()}.ics`);
  await fs.writeFile(tempPath, icsContent);
  await shell.openPath(tempPath);

  return { success: true, method: 'ics' };
}

// System calendar (GNOME)
async function createSystemCalendarEvent(payload: CalendarEventPayload) {
  // Use GNOME Calendar D-Bus API or evolution-data-server
  // Fallback to .ics file method
}

function generateICS(event: CalendarEventPayload): string {
  const startDate = parseDate(event.date, event.time);
  const endDate = addMinutes(startDate, event.duration ?? 60);

  return `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Auri//Desktop Assistant//EN
BEGIN:VEVENT
DTSTART:${formatICSDate(startDate)}
DTEND:${formatICSDate(endDate)}
SUMMARY:${event.title}
LOCATION:${event.location ?? ''}
DESCRIPTION:${event.description ?? ''}
END:VEVENT
END:VCALENDAR`;
}
```

### Task Actions

```typescript
// services/actions/tasks.ts

interface TasksPayload {
  title?: string;
  items: Array<{
    text: string;
    completed: boolean;
    priority?: 'low' | 'medium' | 'high';
  }>;
}

// Todoist integration
async function createTodoistTasks(payload: TasksPayload) {
  const apiKey = await keytar.getPassword('auri', 'todoist');
  if (!apiKey) {
    throw new Error('Todoist API key not configured');
  }

  const results = await Promise.all(
    payload.items
      .filter(item => !item.completed)
      .map(item =>
        fetch('https://api.todoist.com/rest/v2/tasks', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            content: item.text,
            priority: mapPriority(item.priority),
          }),
        })
      )
  );

  return {
    success: true,
    created: results.filter(r => r.ok).length
  };
}

// System reminders (for MVP - copy to clipboard)
async function copyTasksToClipboard(payload: TasksPayload) {
  const text = payload.items
    .map(item => `${item.completed ? '✓' : '☐'} ${item.text}`)
    .join('\n');

  clipboard.writeText(text);
  return { success: true, method: 'clipboard' };
}
```

### Expense Actions

```typescript
// services/actions/expense.ts

interface ExpensePayload {
  merchant: string;
  total: number;
  currency: string;
  date: string;
  category?: string;
  items?: Array<{ name: string; price: number }>;
}

// For MVP: Export as CSV
async function exportExpenseCSV(payload: ExpensePayload) {
  const csv = [
    'Date,Merchant,Amount,Currency,Category',
    `${payload.date},${payload.merchant},${payload.total},${payload.currency},${payload.category ?? 'Other'}`
  ].join('\n');

  const result = await dialog.showSaveDialog({
    defaultPath: `expense-${Date.now()}.csv`,
    filters: [{ name: 'CSV', extensions: ['csv'] }],
  });

  if (result.filePath) {
    await fs.writeFile(result.filePath, csv);
    return { success: true, path: result.filePath };
  }

  return { success: false, error: 'Cancelled' };
}
```

---

## Error Handling

### Error Types

```typescript
// errors.ts

class AuriError extends Error {
  constructor(
    message: string,
    public code: string,
    public recoverable: boolean = true
  ) {
    super(message);
    this.name = 'AuriError';
  }
}

class LLMError extends AuriError {
  constructor(message: string, public provider: string) {
    super(message, 'LLM_ERROR', true);
  }
}

class ActionError extends AuriError {
  constructor(message: string, public actionType: string) {
    super(message, 'ACTION_ERROR', true);
  }
}

class ConfigurationError extends AuriError {
  constructor(message: string) {
    super(message, 'CONFIG_ERROR', false);
  }
}
```

### Error Response Format

```typescript
interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    recoverable: boolean;
    details?: unknown;
  };
}

// All IPC handlers should catch and format errors:
ipcMain.handle('some:channel', async (event, payload) => {
  try {
    const result = await doSomething(payload);
    return { success: true, data: result };
  } catch (error) {
    if (error instanceof AuriError) {
      return {
        success: false,
        error: {
          code: error.code,
          message: error.message,
          recoverable: error.recoverable,
        },
      };
    }
    return {
      success: false,
      error: {
        code: 'UNKNOWN_ERROR',
        message: error.message,
        recoverable: false,
      },
    };
  }
});
```

---

## Configuration API

### Settings Storage

```typescript
// services/config.ts
import Store from 'electron-store';

interface AuriConfig {
  llm: {
    provider: 'openai' | 'anthropic' | 'local';
    model: string;
    // API keys stored separately in keytar
  };
  overlay: {
    defaultWidth: number;
    defaultHeight: number;
    position: 'cursor' | 'center' | 'corner';
    autoDismissMs: number | null;
  };
  watcher: {
    path: string;
    debounceMs: number;
  };
  integrations: {
    calendar: 'google' | 'system' | 'ics';
    tasks: 'todoist' | 'clipboard';
  };
}

const store = new Store<AuriConfig>({
  defaults: {
    llm: {
      provider: 'openai',
      model: 'gpt-4o',
    },
    overlay: {
      defaultWidth: 360,
      defaultHeight: 420,
      position: 'cursor',
      autoDismissMs: null,
    },
    watcher: {
      path: '~/Pictures/Screenshots',
      debounceMs: 300,
    },
    integrations: {
      calendar: 'ics',
      tasks: 'clipboard',
    },
  },
});
```

### Settings IPC

```typescript
// IPC channels for settings
ipcMain.handle('config:get', async (event, key?: string) => {
  if (key) {
    return store.get(key);
  }
  return store.store;
});

ipcMain.handle('config:set', async (event, key: string, value: unknown) => {
  store.set(key, value);
  return { success: true };
});

// Preload exposure
getConfig: (key?: string) => ipcRenderer.invoke('config:get', key),
setConfig: (key: string, value: unknown) => ipcRenderer.invoke('config:set', key, value),
```

---

## Security Considerations

### API Key Storage

```typescript
// Use electron-keytar for secure credential storage
import keytar from 'keytar';

const SERVICE_NAME = 'auri';

async function setApiKey(provider: string, key: string): Promise<void> {
  await keytar.setPassword(SERVICE_NAME, provider, key);
}

async function getApiKey(provider: string): Promise<string | null> {
  return keytar.getPassword(SERVICE_NAME, provider);
}

async function deleteApiKey(provider: string): Promise<boolean> {
  return keytar.deletePassword(SERVICE_NAME, provider);
}
```

### Input Validation

```typescript
// Validate all IPC inputs with zod
import { z } from 'zod';

const ResizePayloadSchema = z.object({
  width: z.number().min(280).max(500),
  height: z.number().min(200).max(600),
});

ipcMain.on('overlay:resize', (event, payload) => {
  const result = ResizePayloadSchema.safeParse(payload);
  if (!result.success) {
    console.error('Invalid resize payload:', result.error);
    return;
  }
  // ... proceed with validated data
});
```
