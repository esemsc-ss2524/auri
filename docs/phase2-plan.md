# Auri Phase 2: Technical Implementation Plan

## Overview

This document outlines the implementation plan for Auri's next phase, focusing on local Tambo deployment, multi-window architecture, expanded component types, and journey planning features.

---

## Priority Summary

| Priority | Feature | Complexity | Impact |
|----------|---------|------------|--------|
| **P0** | Local Tambo Deployment | High | Critical - eliminates latency, enables logging |
| **P1** | Multi-Window Architecture | Medium | Enables journey planning & dockable UI |
| **P2** | Journey Planning Feature | Medium | Key differentiator |
| **P3** | Expanded Component Types | Low | More use cases |
| **P4** | Dockable Windows UX | Medium | Polish |

---

## Phase 2.1: Local Tambo Deployment (P0 - TOP PRIORITY)

### Goal
Replace Tambo Cloud with self-hosted Tambo running locally, eliminating network latency and enabling full visibility into agent actions.

### Why Local?
- **Speed**: No network round-trips to Tambo Cloud
- **Visibility**: Full logging of agent decisions and component rendering
- **Privacy**: All data stays on local machine
- **Control**: Customize agent behavior, add custom tools
- **Reliability**: No dependency on external service availability

### Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Auri (Electron)                       │
├─────────────────────────────────────────────────────────────┤
│  Main Process                                                │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ Screenshot  │  │   Gemini    │  │   Tambo Local API   │  │
│  │   Watcher   │  │   Service   │  │  (localhost:3001)   │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
├─────────────────────────────────────────────────────────────┤
│  Renderer Process(es)                                        │
│  ┌──────────────────────┐  ┌──────────────────────┐         │
│  │   Component Window   │  │     Chat Window      │         │
│  │   (TamboProvider)    │  │   (TamboProvider)    │         │
│  └──────────────────────┘  └──────────────────────┘         │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│              Tambo Local Stack (Docker)                      │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │  Tambo API  │  │  PostgreSQL │  │    Redis (optional) │  │
│  │   NestJS    │  │   Database  │  │       Cache         │  │
│  │  :3001      │  │   :5432     │  │       :6379         │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### Implementation Steps

#### 2.1.1 Set Up Local Tambo Infrastructure

```bash
# Clone Tambo repo
git clone https://github.com/tambo-ai/tambo.git ~/tambo-local

# Install dependencies (requires Node 22+, npm 11+)
cd ~/tambo-local
npm install

# Start Docker services (PostgreSQL, etc.)
./scripts/tambo-setup.sh
# Edit docker.env with your LLM API keys (OpenAI/Anthropic)
./scripts/tambo-start.sh
./scripts/init-database.sh

# Start Tambo API
npm run dev
```

#### 2.1.2 Create Auri Tambo Service

```typescript
// src/main/services/tambo-local.ts
import { spawn, ChildProcess } from 'child_process';
import path from 'path';

interface TamboLocalConfig {
  tamboPath: string;          // Path to tambo repo
  apiPort: number;            // Default: 3001
  llmProvider: 'openai' | 'anthropic' | 'gemini';
  llmApiKey: string;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
}

export class TamboLocalService {
  private process: ChildProcess | null = null;
  private config: TamboLocalConfig;
  private ready: boolean = false;

  constructor(config: TamboLocalConfig) {
    this.config = config;
  }

  async start(): Promise<void> {
    // Start Tambo API process
    this.process = spawn('npm', ['run', 'start:api'], {
      cwd: this.config.tamboPath,
      env: {
        ...process.env,
        PORT: String(this.config.apiPort),
        LLM_PROVIDER: this.config.llmProvider,
        LLM_API_KEY: this.config.llmApiKey,
        LOG_LEVEL: this.config.logLevel,
      },
    });

    // Log output for debugging
    this.process.stdout?.on('data', (data) => {
      console.log(`[Tambo] ${data}`);
    });

    this.process.stderr?.on('data', (data) => {
      console.error(`[Tambo Error] ${data}`);
    });

    // Wait for API to be ready
    await this.waitForReady();
    this.ready = true;
  }

  private async waitForReady(timeout = 30000): Promise<void> {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      try {
        const response = await fetch(`http://localhost:${this.config.apiPort}/health`);
        if (response.ok) return;
      } catch {
        // Not ready yet
      }
      await new Promise(r => setTimeout(r, 500));
    }
    throw new Error('Tambo API failed to start');
  }

  async stop(): Promise<void> {
    if (this.process) {
      this.process.kill();
      this.process = null;
      this.ready = false;
    }
  }

  getApiUrl(): string {
    return `http://localhost:${this.config.apiPort}`;
  }

  isReady(): boolean {
    return this.ready;
  }
}
```

#### 2.1.3 Update TamboProvider Configuration

```typescript
// src/renderer/App.tsx - Update to use local API
const TAMBO_API_URL = (window as any).__TAMBO_API_URL__ || 'http://localhost:3001';
const TAMBO_API_KEY = (window as any).__TAMBO_API_KEY__ || 'local-dev-key';

// In TamboProvider
<TamboProvider
  apiKey={TAMBO_API_KEY}
  baseUrl={TAMBO_API_URL}  // Point to local instance
  components={tamboComponents}
  contextHelpers={contextHelpers}
>
```

#### 2.1.4 Add Logging/Debugging Panel

```typescript
// src/renderer/components/TamboDebugPanel.tsx
import { useTamboThread } from '@tambo-ai/react';

export function TamboDebugPanel() {
  const { thread } = useTamboThread();

  return (
    <div className="debug-panel">
      <h4>Agent Activity</h4>
      <ul>
        {thread.messages.map((msg, i) => (
          <li key={i}>
            <span className="role">{msg.role}</span>
            <span className="action">{msg.componentName || 'text'}</span>
            <pre>{JSON.stringify(msg.componentProps, null, 2)}</pre>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

### Deliverables
- [ ] Tambo running locally via Docker
- [ ] Auri connects to local Tambo API
- [ ] Full logging of agent decisions
- [ ] Sub-100ms response times for component rendering
- [ ] Fallback to cloud if local unavailable

---

## Phase 2.2: Multi-Window Architecture (P1)

### Goal
Enable Auri to spawn multiple independent windows for different purposes (component view, chat, maps, etc.).

### Architecture

```
┌────────────────────────────────────────────────────────────────┐
│                    Window Manager (Enhanced)                    │
├────────────────────────────────────────────────────────────────┤
│  Window Registry                                                │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐ │
│  │ Component   │  │    Chat     │  │      Map/Journey        │ │
│  │   Window    │  │   Window    │  │        Window           │ │
│  │  (primary)  │  │ (secondary) │  │      (spawned)          │ │
│  └─────────────┘  └─────────────┘  └─────────────────────────┘ │
│         │                │                    │                 │
│         └────────────────┴────────────────────┘                 │
│                          │                                      │
│                    IPC Message Bus                              │
│            (window:sync, state:update, action:*)                │
└────────────────────────────────────────────────────────────────┘
```

### Implementation

#### 2.2.1 Enhanced Window Manager

```typescript
// src/main/windowManager.ts - Enhanced
export type WindowType = 'component' | 'chat' | 'map' | 'debug';

export interface ManagedWindow {
  id: number;
  type: WindowType;
  window: BrowserWindow;
  parentId?: number;
  data?: unknown;
}

export class WindowManager {
  private windows: Map<number, ManagedWindow> = new Map();

  createWindow(type: WindowType, options: WindowOptions): BrowserWindow {
    const window = new BrowserWindow({
      width: this.getDefaultWidth(type),
      height: this.getDefaultHeight(type),
      ...options,
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
      },
    });

    // Load appropriate route based on type
    const route = this.getRouteForType(type);
    if (isDev) {
      window.loadURL(`http://localhost:5173${route}`);
    } else {
      window.loadFile(path.join(__dirname, '../renderer/index.html'), { hash: route });
    }

    this.windows.set(window.id, { id: window.id, type, window });
    return window;
  }

  // Spawn child window linked to parent
  spawnChildWindow(parentId: number, type: WindowType, data?: unknown): BrowserWindow {
    const parent = this.windows.get(parentId);
    if (!parent) throw new Error('Parent window not found');

    const child = this.createWindow(type, {
      parent: parent.window,
      modal: false,
    });

    const managed = this.windows.get(child.id)!;
    managed.parentId = parentId;
    managed.data = data;

    // Sync state to child
    child.webContents.on('did-finish-load', () => {
      child.webContents.send('window:init', { parentId, type, data });
    });

    return child;
  }

  // Broadcast message to all windows
  broadcast(channel: string, data: unknown): void {
    for (const { window } of this.windows.values()) {
      if (!window.isDestroyed()) {
        window.webContents.send(channel, data);
      }
    }
  }

  // Send to specific window
  sendTo(windowId: number, channel: string, data: unknown): void {
    const managed = this.windows.get(windowId);
    if (managed && !managed.window.isDestroyed()) {
      managed.window.webContents.send(channel, data);
    }
  }
}
```

#### 2.2.2 Window Communication IPC

```typescript
// src/main/ipc-windows.ts
import { ipcMain, BrowserWindow } from 'electron';
import { windowManager } from './windowManager';

export function setupWindowIPC(): void {
  // Spawn new window
  ipcMain.handle('window:spawn', async (event, { type, data }) => {
    const parentWindow = BrowserWindow.fromWebContents(event.sender);
    if (!parentWindow) return { success: false, error: 'No parent window' };

    const child = windowManager.spawnChildWindow(parentWindow.id, type, data);
    return { success: true, windowId: child.id };
  });

  // Send message to sibling window
  ipcMain.on('window:message', (event, { targetId, channel, data }) => {
    windowManager.sendTo(targetId, channel, data);
  });

  // Dock/undock window
  ipcMain.on('window:dock', (event, { targetId, position }) => {
    // Implementation for docking windows together
  });
}
```

#### 2.2.3 Shared State Context

```typescript
// src/renderer/contexts/SharedStateContext.tsx
import { createContext, useContext, useEffect, useState } from 'react';

interface SharedState {
  analysis: AnalysisResult | null;
  selectedEvent: EventData | null;
  journey: JourneyData | null;
}

const SharedStateContext = createContext<{
  state: SharedState;
  updateState: (partial: Partial<SharedState>) => void;
}>({ state: { analysis: null, selectedEvent: null, journey: null }, updateState: () => {} });

export function SharedStateProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<SharedState>({
    analysis: null,
    selectedEvent: null,
    journey: null,
  });

  // Listen for state updates from other windows
  useEffect(() => {
    const handleStateUpdate = (_: any, newState: Partial<SharedState>) => {
      setState(prev => ({ ...prev, ...newState }));
    };

    window.auriAPI.onStateUpdate(handleStateUpdate);
    return () => window.auriAPI.offStateUpdate(handleStateUpdate);
  }, []);

  const updateState = (partial: Partial<SharedState>) => {
    setState(prev => ({ ...prev, ...partial }));
    // Broadcast to other windows
    window.auriAPI.broadcastState(partial);
  };

  return (
    <SharedStateContext.Provider value={{ state, updateState }}>
      {children}
    </SharedStateContext.Provider>
  );
}
```

### Deliverables
- [ ] Window manager supports multiple window types
- [ ] Windows can spawn child windows
- [ ] IPC communication between windows
- [ ] Shared state synchronization
- [ ] Docking/undocking support

---

## Phase 2.3: Journey Planning Feature (P2)

### Goal
After detecting an event, allow users to plan their journey with integrated maps.

### User Flow

```
1. Screenshot event flyer
2. Auri detects event with location "Madison Square Garden, NYC"
3. User: "Help me plan my journey there"
4. Auri spawns Map Window showing:
   - Event location as destination
   - User can set start location (current/custom)
   - Transport options (driving, transit, walking)
   - Estimated travel time
   - "Add travel time to calendar" action
```

### Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Journey Planning Flow                     │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────┐    "plan my journey"    ┌──────────────┐  │
│  │    Event     │ ─────────────────────▶  │   Journey    │  │
│  │   Window     │                         │  Planner     │  │
│  │              │ ◀───────────────────── │   Window     │  │
│  │  Location:   │    journey details      │              │  │
│  │  MSG, NYC    │                         │  ┌────────┐  │  │
│  └──────────────┘                         │  │  Map   │  │  │
│                                           │  │ Embed  │  │  │
│                                           │  └────────┘  │  │
│                                           │              │  │
│                                           │  From: [   ] │  │
│                                           │  Mode: 🚗🚌🚶 │  │
│                                           │  Time: 45min │  │
│                                           └──────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### Implementation

#### 2.3.1 Journey Planning Component

```typescript
// src/renderer/components/domain/JourneyPlanner.tsx
import { useState, useEffect } from 'react';
import { useTamboComponentState } from '@tambo-ai/react';

export interface JourneyPlannerProps {
  destination: string;
  destinationCoords?: { lat: number; lng: number };
  eventTitle?: string;
  eventDate?: string;
  eventTime?: string;
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function JourneyPlanner({
  destination,
  destinationCoords,
  eventTitle,
  eventDate,
  eventTime,
  onAction,
}: JourneyPlannerProps) {
  const [origin, setOrigin] = useTamboComponentState('origin', '');
  const [travelMode, setTravelMode] = useTamboComponentState<'driving' | 'transit' | 'walking'>('travelMode', 'transit');
  const [journeyDetails, setJourneyDetails] = useState<JourneyDetails | null>(null);

  // Geocode destination if no coords provided
  useEffect(() => {
    if (!destinationCoords && destination) {
      geocodeAddress(destination).then(coords => {
        // Store coords
      });
    }
  }, [destination, destinationCoords]);

  // Calculate route when origin/mode changes
  useEffect(() => {
    if (origin && destinationCoords) {
      calculateRoute(origin, destinationCoords, travelMode).then(setJourneyDetails);
    }
  }, [origin, destinationCoords, travelMode]);

  const handleUseCurrentLocation = async () => {
    const coords = await getCurrentLocation();
    setOrigin(`${coords.lat},${coords.lng}`);
  };

  const handleAddTravelToCalendar = () => {
    if (!journeyDetails || !eventTime) return;

    // Calculate departure time
    const eventDateTime = parseDateTime(eventDate, eventTime);
    const departureTime = new Date(eventDateTime.getTime() - journeyDetails.durationMs);

    onAction?.('calendar:create', {
      title: `Travel to ${eventTitle || destination}`,
      date: formatDate(departureTime),
      time: formatTime(departureTime),
      description: `${journeyDetails.duration} via ${travelMode}\n${journeyDetails.summary}`,
    });
  };

  return (
    <div className="domain-component journey-planner">
      <header className="component-header">
        <span className="type-icon">🗺️</span>
        <div className="type-info">
          <h2>Journey Planner</h2>
          <span className="hint">Plan your trip to {destination}</span>
        </div>
      </header>

      <div className="component-body">
        {/* Map Embed */}
        <div className="map-container">
          <MapEmbed
            destination={destinationCoords}
            origin={origin}
            mode={travelMode}
          />
        </div>

        {/* Origin Input */}
        <div className="journey-form">
          <label>From:</label>
          <div className="origin-input">
            <input
              type="text"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              placeholder="Enter starting location"
            />
            <button onClick={handleUseCurrentLocation}>
              📍 Current
            </button>
          </div>

          {/* Travel Mode Selector */}
          <div className="travel-modes">
            <button
              className={travelMode === 'driving' ? 'active' : ''}
              onClick={() => setTravelMode('driving')}
            >🚗 Drive</button>
            <button
              className={travelMode === 'transit' ? 'active' : ''}
              onClick={() => setTravelMode('transit')}
            >🚌 Transit</button>
            <button
              className={travelMode === 'walking' ? 'active' : ''}
              onClick={() => setTravelMode('walking')}
            >🚶 Walk</button>
          </div>

          {/* Journey Details */}
          {journeyDetails && (
            <div className="journey-details">
              <p><strong>Duration:</strong> {journeyDetails.duration}</p>
              <p><strong>Distance:</strong> {journeyDetails.distance}</p>
              {eventTime && (
                <p><strong>Leave by:</strong> {journeyDetails.departBy}</p>
              )}
            </div>
          )}
        </div>
      </div>

      <ActionBar
        actions={[
          { id: 'journey:add-travel', label: 'Add Travel to Calendar', type: 'primary' },
          { id: 'journey:directions', label: 'Open in Maps', type: 'secondary' },
        ]}
        onAction={(id) => {
          if (id === 'journey:add-travel') handleAddTravelToCalendar();
          else if (id === 'journey:directions') openInMaps(destination);
        }}
      />
    </div>
  );
}
```

#### 2.3.2 Map Embed Component

```typescript
// src/renderer/components/shared/MapEmbed.tsx
interface MapEmbedProps {
  destination?: { lat: number; lng: number };
  origin?: string;
  mode?: 'driving' | 'transit' | 'walking';
}

export function MapEmbed({ destination, origin, mode }: MapEmbedProps) {
  // Option 1: Google Maps Embed (requires API key)
  const googleMapsUrl = useMemo(() => {
    if (!destination) return '';

    const params = new URLSearchParams({
      key: GOOGLE_MAPS_API_KEY,
      destination: `${destination.lat},${destination.lng}`,
      mode: mode || 'transit',
    });

    if (origin) {
      params.set('origin', origin);
    }

    return `https://www.google.com/maps/embed/v1/directions?${params}`;
  }, [destination, origin, mode]);

  // Option 2: OpenStreetMap (no API key needed)
  const osmUrl = useMemo(() => {
    if (!destination) return '';
    return `https://www.openstreetmap.org/export/embed.html?bbox=${destination.lng-0.01},${destination.lat-0.01},${destination.lng+0.01},${destination.lat+0.01}&layer=mapnik&marker=${destination.lat},${destination.lng}`;
  }, [destination]);

  return (
    <iframe
      src={googleMapsUrl || osmUrl}
      className="map-iframe"
      allowFullScreen
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
    />
  );
}
```

#### 2.3.3 Geocoding & Routing Services

```typescript
// src/main/services/maps.ts
import { shell } from 'electron';

interface GeocodingResult {
  lat: number;
  lng: number;
  formattedAddress: string;
}

interface RouteResult {
  duration: string;
  durationMs: number;
  distance: string;
  summary: string;
  steps: RouteStep[];
}

export class MapsService {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  // Geocode address to coordinates
  async geocode(address: string): Promise<GeocodingResult> {
    const response = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${this.apiKey}`
    );
    const data = await response.json();

    if (data.results?.[0]) {
      const result = data.results[0];
      return {
        lat: result.geometry.location.lat,
        lng: result.geometry.location.lng,
        formattedAddress: result.formatted_address,
      };
    }
    throw new Error('Address not found');
  }

  // Get directions
  async getDirections(
    origin: string,
    destination: string,
    mode: 'driving' | 'transit' | 'walking'
  ): Promise<RouteResult> {
    const response = await fetch(
      `https://maps.googleapis.com/maps/api/directions/json?origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&mode=${mode}&key=${this.apiKey}`
    );
    const data = await response.json();

    if (data.routes?.[0]) {
      const route = data.routes[0];
      const leg = route.legs[0];
      return {
        duration: leg.duration.text,
        durationMs: leg.duration.value * 1000,
        distance: leg.distance.text,
        summary: route.summary,
        steps: leg.steps.map((s: any) => ({
          instruction: s.html_instructions,
          distance: s.distance.text,
          duration: s.duration.text,
        })),
      };
    }
    throw new Error('No route found');
  }

  // Open in system maps app
  openInMaps(destination: string): void {
    // Works on Linux with GNOME Maps or opens in browser
    const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
    shell.openExternal(url);
  }
}
```

### Deliverables
- [ ] JourneyPlanner component registered with Tambo
- [ ] Map embed with route visualization
- [ ] Geocoding service for address lookup
- [ ] Travel mode selection (drive/transit/walk)
- [ ] "Add travel time to calendar" action
- [ ] "Open in Maps" action

---

## Phase 2.4: Expanded Component Types (P3)

### New Components to Add

| Component | Use Case | Props |
|-----------|----------|-------|
| `ContactCard` | Business cards, contact info | name, phone, email, company, address |
| `ProductInfo` | Product screenshots | name, price, description, url, reviews |
| `CodeSnippet` | Code screenshots | language, code, filename, explanation |
| `MeetingNotes` | Meeting screenshots | title, attendees, date, notes, actionItems |
| `BookmarkSave` | Articles, webpages | title, url, excerpt, tags |
| `TranslateText` | Foreign language text | originalText, language, translation |

### Implementation Template

```typescript
// src/renderer/components/domain/ContactCard.tsx
export interface ContactCardProps {
  name: string;
  phone?: string;
  email?: string;
  company?: string;
  title?: string;
  address?: string;
  website?: string;
  linkedin?: string;
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function ContactCard({ ... }: ContactCardProps) {
  // Use Tambo state for AI-editable fields
  const [name, setName] = useTamboComponentState('name', initialName);
  // ... etc

  return (
    <div className="domain-component contact-card">
      {/* Component UI */}
    </div>
  );
}
```

### Registry Updates

```typescript
// src/renderer/tambo/registry.ts - Add new schemas and components
export const contactSchema = z.object({
  name: z.string().describe('Person name'),
  phone: z.string().optional(),
  email: z.string().optional(),
  company: z.string().optional(),
  title: z.string().optional(),
  address: z.string().optional(),
});

export const tamboComponents: TamboComponent[] = [
  // ... existing
  {
    name: 'ContactCard',
    description: 'Displays contact information from business cards or contact screenshots. Can save to contacts or share.',
    component: ContactCard,
    propsSchema: contactSchema,
  },
  {
    name: 'JourneyPlanner',
    description: 'Plans journey to a location. Use when user asks to plan travel, get directions, or figure out how to get somewhere.',
    component: JourneyPlanner,
    propsSchema: journeySchema,
  },
  // ... more
];
```

### Deliverables
- [ ] 6 new domain components
- [ ] Zod schemas for each
- [ ] Registered with Tambo
- [ ] LLM prompt updated to recognize new types

---

## Phase 2.5: Dockable Windows UX (P4)

### Goal
Allow users to dock/undock component and chat windows, creating a flexible workspace.

### Docking Modes

```
┌─────────────────────────────────────────────┐
│ Mode 1: Combined (Current)                  │
│ ┌─────────────────┬───────────────────────┐ │
│ │   Component     │        Chat           │ │
│ │                 │                       │ │
│ └─────────────────┴───────────────────────┘ │
└─────────────────────────────────────────────┘

┌─────────────────────────────────────────────┐
│ Mode 2: Separate Windows                    │
│ ┌─────────────────┐   ┌───────────────────┐ │
│ │   Component     │   │      Chat         │ │
│ │    Window       │   │     Window        │ │
│ │                 │   │                   │ │
│ └─────────────────┘   └───────────────────┘ │
└─────────────────────────────────────────────┘

┌─────────────────────────────────────────────┐
│ Mode 3: Stacked                             │
│ ┌─────────────────────────────────────────┐ │
│ │           Component Window              │ │
│ ├─────────────────────────────────────────┤ │
│ │             Chat Window                 │ │
│ └─────────────────────────────────────────┘ │
└─────────────────────────────────────────────┘
```

### Implementation

```typescript
// src/renderer/components/DockControls.tsx
export function DockControls({ windowType }: { windowType: 'component' | 'chat' }) {
  const handleUndock = () => {
    window.auriAPI.undockWindow(windowType);
  };

  const handleDock = (target: 'left' | 'right' | 'top' | 'bottom') => {
    window.auriAPI.dockWindow(windowType, target);
  };

  return (
    <div className="dock-controls">
      <button onClick={handleUndock} title="Undock">⧉</button>
      <button onClick={() => handleDock('left')} title="Dock Left">◧</button>
      <button onClick={() => handleDock('right')} title="Dock Right">◨</button>
    </div>
  );
}
```

---

## Environment Variables

```bash
# .env.local
# Gemini (Vision)
GEMINI_API_KEY=your-gemini-key

# Tambo Local
TAMBO_LOCAL_ENABLED=true
TAMBO_API_URL=http://localhost:3001
TAMBO_LOG_LEVEL=debug

# Tambo Cloud (fallback)
TAMBO_API_KEY=your-tambo-cloud-key

# Maps
GOOGLE_MAPS_API_KEY=your-google-maps-key
# Or use OpenStreetMap (free, no key needed)
USE_OPENSTREETMAP=true
```

---

## Implementation Timeline

### Week 1: Local Tambo (P0)
- Day 1-2: Set up Tambo infrastructure locally
- Day 3-4: Integrate with Auri, test connectivity
- Day 5: Add debug panel, logging

### Week 2: Multi-Window + Journey (P1-P2)
- Day 1-2: Enhanced window manager
- Day 3-4: Journey planner component
- Day 5: Maps integration

### Week 3: Polish (P3-P4)
- Day 1-3: New component types
- Day 4-5: Dockable windows UX

---

## Risk Mitigation

| Risk | Mitigation |
|------|------------|
| Tambo local setup complex | Provide Docker compose, detailed setup script |
| Google Maps API costs | Support OpenStreetMap as free alternative |
| Multi-window sync issues | Use IPC message bus with versioned state |
| Component state lost on undock | Persist state in main process, restore on dock |

---

## References

- [Tambo GitHub](https://github.com/tambo-ai/tambo)
- [Tambo Documentation](https://docs.tambo.co)
- [Google Maps Embed API](https://developers.google.com/maps/documentation/embed/get-started)
- [OpenStreetMap Embed](https://wiki.openstreetmap.org/wiki/Export)
