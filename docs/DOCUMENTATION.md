# Auri Documentation

> **Intelligent Screenshot Assistant for Linux**
>
> Transform any screenshot into actionable workflows with AI-powered generative interfaces.

---

## Table of Contents

1. [Overview](#overview)
2. [Core Concepts](#core-concepts)
3. [Architecture](#architecture)
4. [Domain Actions](#domain-actions)
5. [UI Components](#ui-components)
6. [How It Works](#how-it-works)
7. [Configuration](#configuration)
8. [Extending Auri](#extending-auri)
9. [API Reference](#api-reference)
10. [Troubleshooting](#troubleshooting)

---

## Overview

### What is Auri?

Auri is a Linux desktop assistant that transforms screenshots into intelligent, context-aware interfaces. Instead of manually processing screenshots, Auri automatically:

1. **Detects** when you take a screenshot
2. **Analyzes** the content using AI vision models
3. **Generates** a custom interactive UI based on what it sees
4. **Enables** one-click actions relevant to the content

### Key Features

- **Context-Aware**: Understands the *type* of content (event, receipt, checklist, etc.)
- **Generative UI**: Dynamically creates appropriate interfaces using Tambo
- **Zero-Friction**: Works automatically - no manual file selection
- **Action-Oriented**: Direct integrations (calendar, tasks, maps, etc.)
- **Conversational**: Chat with the AI to refine extracted data
- **Private**: All processing happens locally (except LLM API calls)

### Supported Use Cases

| Screenshot Type | What Auri Does | Example Actions |
|----------------|----------------|-----------------|
| **Event Flyers** | Extracts event details | Add to calendar, plan journey |
| **Checklists** | Converts to tasks | Create tasks, set due dates |
| **Receipts** | Itemizes expenses | Log expense, track spending |
| **Study Notes** | Generates flashcards | Export flashcards, review |
| **Navigation** | Plans journey | Open maps, add travel time |
| **Memes** | Extracts caption & template | Save to collection, copy text |
| **Book Covers** | Identifies book details | Add to reading list, ISBN lookup |
| **Math Equations** | Converts to LaTeX | Copy LaTeX, search formulas |
| **Recipes** | Extracts ingredients | Generate shopping list, save recipe |
| **Products** | Identifies price & details | Add to wishlist, search alternatives |
| **Social Posts** | Archives post content | Save bookmark, copy text |
| **QR Codes** | Decodes & expands URLs | Open link, verify safety |
| **Handwriting** | OCR transcription | Copy text, extract tasks |
| **Generic** | Extracts text | Copy, search, dismiss |

---

## Core Concepts

### 1. Screenshot Detection

Auri monitors `~/Pictures/Screenshots/` using a file watcher (chokidar). When a new image appears:

- Detects PNG, JPG, JPEG files
- Debounces rapid screenshots (300ms)
- Spawns overlay window near cursor
- Begins AI analysis immediately

### 2. AI Classification

Screenshots are sent to **Gemini 2.5 Flash** (vision model) which:

- Identifies the content type (`event`, `checklist`, `receipt`, `note`, etc.)
- Extracts structured data (dates, prices, locations, etc.)
- Suggests relevant components and actions
- Returns JSON with component name + props

**Example LLM Response:**
```json
{
  "classification": {
    "type": "event",
    "confidence": 0.95
  },
  "component": "EventToCalendar",
  "props": {
    "title": "Kendrick Lamar Concert",
    "date": "2025-03-15",
    "time": "20:00",
    "location": "Madison Square Garden, NYC",
    "organizer": "Live Nation"
  },
  "suggestedActions": [
    { "id": "calendar:create", "label": "Add to Calendar", "type": "primary" },
    { "id": "dismiss", "label": "Dismiss", "type": "secondary" }
  ]
}
```

### 3. Tambo Generative UI

**Tambo** is a framework for AI-driven interfaces that:

- Registers UI components with schemas (Zod validation)
- Maps component names to React components
- Renders components with AI-provided props
- Enables conversational updates (chat to modify fields)

**Component Registry Pattern:**
```typescript
export const tamboComponents: TamboComponent[] = [
  {
    name: 'EventToCalendar',
    description: 'Displays event details with calendar integration',
    component: EventToCalendar,
    propsSchema: eventSchema,  // Zod schema
  },
  // ... more components
];
```

### 4. Action Execution

When users trigger actions:

1. Component collects current state (user edits included)
2. Calls action handler with action ID + payload
3. Main process executes action (create .ics file, copy to clipboard, etc.)
4. Shows success/error feedback
5. Optionally closes overlay

**Supported Action Types:**
- `calendar:create` - Generate calendar event (.ics file)
- `tasks:create` - Create task list items
- `expense:log` - Log receipt as expense
- `flashcards:export` - Export flashcards
- `maps:open` - Open journey in maps app
- `copy` - Copy text to clipboard
- `search` - Search web for content
- `dismiss` - Close overlay

---

## Architecture

### System Diagram

```
┌─────────────────────────────────────────────────────────┐
│                    Ubuntu Desktop                        │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  ┌──────────────┐           ┌─────────────────────────┐ │
│  │ Screenshots  │           │   Auri (Electron)       │ │
│  │   Folder     │──watch──→ │                         │ │
│  │  ~/Pictures/ │           │  ┌──────────────────┐   │ │
│  │  Screenshots │           │  │  Main Process    │   │ │
│  └──────────────┘           │  │  • File watcher  │   │ │
│                             │  │  • Window mgr    │   │ │
│                             │  │  • LLM service   │   │ │
│                             │  └────────┬─────────┘   │ │
│                             │           │ IPC          │ │
│                             │  ┌────────▼─────────┐   │ │
│                             │  │ Renderer Process │   │ │
│                             │  │  • React + Tambo │   │ │
│                             │  │  • UI Components │   │ │
│                             │  └──────────────────┘   │ │
│                             └─────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
                                    │
                       ┌────────────▼────────────┐
                       │    External Services    │
                       │  • Gemini API (vision)  │
                       │  • Geocoding (maps)     │
                       └─────────────────────────┘
```

### Technology Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Desktop Framework** | Electron | Cross-platform desktop app |
| **UI Framework** | React 18 | Component-based UI |
| **Generative UI** | Tambo | Dynamic component rendering |
| **Vision AI** | Gemini 2.5 Flash | Screenshot analysis |
| **Build Tool** | Vite | Fast dev server & bundling |
| **File Watching** | Chokidar | Screenshot detection |
| **Maps** | Leaflet + OSM | Journey planning & visualization |
| **Validation** | Zod | Runtime schema validation |
| **State Management** | React hooks + Tambo state | Component state |

### Data Flow

```
1. User takes screenshot (Print Screen)
          ↓
2. Ubuntu saves to ~/Pictures/Screenshots/
          ↓
3. Chokidar detects new file
          ↓
4. Main process spawns overlay window at cursor
          ↓
5. Renderer loads, sends screenshot to Gemini API
          ↓
6. Gemini returns: classification + component + props
          ↓
7. Tambo validates props against schema
          ↓
8. Tambo renders appropriate component
          ↓
9. User edits fields / triggers action
          ↓
10. Component executes action (IPC → main process)
          ↓
11. Action completes (calendar opens, text copied, etc.)
          ↓
12. Overlay shows success and dismisses
```

---

## Domain Actions

### 1. Event to Calendar

**Trigger:** Concert flyers, invitations, event posters, meeting notices

**Extracted Data:**
- Event title
- Date and time
- Location/venue
- Organizer
- Description
- Event URL

**Actions:**
- `calendar:create` - Creates `.ics` file and opens in system calendar
- Journey planning integration (if location detected)

**UI Features:**
- All fields editable inline (click to edit)
- Auto-formatting of dates
- Location lookup for journey planning

---

### 2. Checklist to Tasks

**Trigger:** Todo lists, shopping lists, task lists

**Extracted Data:**
- List title
- Individual items with completion status
- Priority levels
- Due date

**Actions:**
- `tasks:create` - Creates tasks (currently copies formatted list)

**UI Features:**
- Add/remove items dynamically
- Toggle completion checkboxes
- Edit item text inline
- Set item priority

---

### 3. Receipt to Expense

**Trigger:** Store receipts, invoices, bills

**Extracted Data:**
- Merchant name
- Total amount
- Currency
- Transaction date
- Line items (name, price, quantity)
- Payment method
- Category (food, transport, shopping, etc.)

**Actions:**
- `expense:log` - Logs expense (currently copies structured data)

**UI Features:**
- Currency symbol detection (USD, EUR, GBP)
- Category dropdown
- Line item preview with expandable list
- Editable total and merchant fields

---

### 4. Note to Flashcards

**Trigger:** Study notes, educational content, diagrams

**Extracted Data:**
- Topic/subject
- Individual flashcards (question/answer pairs)
- Tags
- Source reference

**Actions:**
- `flashcards:export` - Exports as JSON or text format

**UI Features:**
- Flashcard viewer with flip animation
- Add/edit/delete cards
- Navigation (previous/next)
- Card counter display
- Editable front/back text

---

### 5. Journey Planner

**Trigger:** Event with location, or explicit "plan journey" request

**Extracted Data:**
- Destination address
- Destination coordinates (via geocoding)
- Event context (title, date, time)

**Actions:**
- `calendar:create` - Adds travel time to calendar
- `maps:open` - Opens destination in external maps app

**UI Features:**
- Interactive map (Leaflet + OpenStreetMap)
- Origin input with "Use Current Location" button
- Travel mode selector (driving/transit/walking)
- Route calculation with distance & duration
- Departure time calculator (based on event time)
- Real-time geocoding

---

### 6. Generic Content (Fallback)

**Trigger:** Unrecognized screenshot types

**Extracted Data:**
- Raw OCR text
- Content summary
- Suggested generic actions

**Actions:**
- `copy` - Copy extracted text
- `search` - Search web with text
- `dismiss` - Close overlay

**UI Features:**
- Truncated text preview (300 chars)
- Radio button action selection
- Simple, minimal interface

---

### 7. Meme Collector

**Trigger:** Image macros, memes, reaction images

**Extracted Data:**
- Caption/text overlay
- Meme template (if recognizable)
- Category (reaction, relatable, wholesome, etc.)
- Tags

**Actions:**
- `save:collection` - Save to organized meme collection
- `copy` - Copy meme text separately

**UI Features:**
- Caption extraction display
- Category selector
- Tag management
- Template identification

---

### 8. Book to Reading List

**Trigger:** Book covers, e-reader screenshots, book recommendation lists

**Extracted Data:**
- Title
- Author
- ISBN (if visible)
- Genre
- Synopsis (if visible)

**Actions:**
- `save:reading-list` - Add to personal reading list
- `copy` - Copy "Title by Author" formatted text

**UI Features:**
- Editable title and author fields
- ISBN display
- Genre tags
- Priority selection

---

### 9. Math to LaTeX

**Trigger:** Mathematical equations, formulas, scientific notation

**Extracted Data:**
- LaTeX code representation
- Plain text form
- Variables identified
- Equation type (algebra, calculus, etc.)
- Difficulty level

**Actions:**
- `copy` - Copy LaTeX code
- `search` - Search for similar equations

**UI Features:**
- Editable LaTeX textarea
- Equation preview
- Context display
- Difficulty indicator

---

### 10. Recipe to Shopping List

**Trigger:** Recipe cards, cookbook pages, online recipes

**Extracted Data:**
- Recipe title
- Servings
- Prep/cook time
- Ingredients (with quantities and units)
- Instructions
- Tags (vegetarian, quick, etc.)

**Actions:**
- `save:shopping-list` - Generate shopping list
- `save:recipe` - Save to recipe collection
- `copy` - Copy formatted recipe

**UI Features:**
- Editable ingredients list
- Instruction steps
- Servings adjuster
- Tag management

---

### 11. Product to Wishlist

**Trigger:** E-commerce product pages, price tags, product reviews

**Extracted Data:**
- Product name
- Brand
- Price (with currency)
- Rating
- Availability status
- Features

**Actions:**
- `save:wishlist` - Add to shopping wishlist
- `search` - Search for alternatives
- `copy` - Copy product details

**UI Features:**
- Editable name and price
- Rating display
- Feature list
- Availability indicator

---

### 12. Social Post Archive

**Trigger:** Twitter/X, Instagram, LinkedIn, Reddit, Facebook screenshots

**Extracted Data:**
- Platform identification
- Author/username
- Post content
- Timestamp
- Engagement metrics (likes, comments, shares)
- Hashtags and mentions

**Actions:**
- `save:bookmark` - Save as bookmark with tags
- `copy` - Copy post text
- `search` - Search related content

**UI Features:**
- Platform badge
- Author display
- Content preview
- Engagement metrics
- Timestamp

---

### 13. QR Code Handler

**Trigger:** QR codes, shortened URLs

**Extracted Data:**
- QR code type (URL, WiFi, contact, text)
- Decoded content
- Expanded URL (if shortened)
- Safety assessment

**Actions:**
- `url:open` - Open link in browser
- `url:expand` - Expand shortened URL (security check)
- `copy` - Copy URL or text content
- `search` - Search for link information

**UI Features:**
- Decoded content display
- URL expansion status
- Safety indicator
- QR type badge

---

### 14. Handwriting OCR

**Trigger:** Handwritten notes, whiteboard photos, sticky notes

**Extracted Data:**
- OCR transcription
- Confidence score
- Language detection
- Suggested type (meeting notes, ideas, todo, etc.)

**Actions:**
- `copy` - Copy transcription
- `save:tasks` - Extract action items
- `search` - Search transcribed content

**UI Features:**
- Editable transcription
- Confidence indicator
- Type classification
- Task extraction preview

---

## UI Components

### Shared Components

#### ActionBar
Consistent button layout for all domain components.

```typescript
<ActionBar
  actions={[
    { id: 'calendar:create', label: 'Add to Calendar', type: 'primary' },
    { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
  ]}
  onAction={(actionId) => handleAction(actionId)}
  disabled={isProcessing}
/>
```

#### EditableField
Inline click-to-edit text fields.

```typescript
<EditableField
  value={eventTitle}
  onChange={(newValue) => setEventTitle(newValue)}
  label="Title"
  placeholder="Enter event title"
  multiline={false}
/>
```

**Features:**
- Click anywhere to activate edit mode
- Auto-focus on activation
- Save on blur or Enter key
- Cancel on Escape key
- Visual feedback (border highlight)

#### MapEmbed
Lightweight map rendering using Leaflet.

```typescript
<MapEmbed
  destination={{ lat: 40.7505, lng: -73.9934 }}  // MSG NYC
  origin={{ lat: 40.7614, lng: -73.9776 }}       // Central Park
  route={calculatedRoute}
/>
```

**Features:**
- OpenStreetMap tiles (no API key needed)
- Route line drawing
- Origin/destination markers
- Auto fit-to-bounds
- Zoom controls

---

### Component State Management

All domain components use `useTamboComponentState()` for AI-editable fields:

```typescript
const [title, setTitle] = useTamboComponentState('title', initialTitle);
const [date, setDate] = useTamboComponentState('date', initialDate);
```

This allows the Tambo AI to modify fields through conversation:

```
User: "Change the date to next Friday"
Tambo: *Updates date field in real-time*
```

---

### UI Primitives

Auri includes 10 reusable UI primitives that Tambo can compose for complex layouts:

#### 1. DataTable
Displays structured data with CSV export functionality.

**Features:**
- Column headers with auto-generation
- Row-based data display (limits to 50 rows visible)
- CSV export via copy action
- Sortable and filterable

**Use cases:** Price comparisons, ingredient lists, inventory

#### 2. Timeline
Simple timeline for chronological events.

**Features:**
- Date-ordered event display
- Interactive event clicking
- Collapsible event details

**Use cases:** Project roadmaps, historical timelines, study schedules

#### 3. CodeEditor
Basic code display with syntax highlighting.

**Features:**
- Language detection
- Line numbers
- Monospace font
- Copy code action

**Use cases:** Code snippets, terminal commands, configuration files

#### 4. ComparisonView
Side-by-side text comparison.

**Features:**
- Two-column layout
- Synchronized scrolling
- Title for each pane

**Use cases:** Before/after text, code diffs, document comparison

#### 5. TagManager
Tag creation and management with AI suggestions.

**Features:**
- Create new tags
- Select/deselect existing tags
- AI-suggested tags
- Tag color coding

**Use cases:** Content organization, screenshot categorization

#### 6. DynamicFormBuilder
Type-safe form builder with validation.

**Features:**
- Multiple field types (text, number, email, date, select, checkbox)
- Required field validation
- Regex pattern validation
- Submit handler

**Use cases:** Contact forms, surveys, settings configuration

#### 7. ImageGallery
Multi-image display with layouts.

**Features:**
- Grid, carousel, or masonry layout
- Multi-select capability
- Delete and reorder
- Image actions

**Use cases:** Product galleries, before/after, design mockups

#### 8. ProgressTracker
Step-by-step progress visualization.

**Features:**
- Completed/in-progress/pending states
- Current step indicator
- Step labels
- Optional skip functionality

**Use cases:** Project milestones, course progress, recipe steps

#### 9. ReviewSummary
Rating aggregation and review display.

**Features:**
- Star rating display
- Rating breakdown (5-star to 1-star)
- Total review count
- Top reviews preview

**Use cases:** Product reviews, restaurant ratings, app ratings

#### 10. SmartDatePicker
Intelligent date selection with scheduling.

**Features:**
- Single, range, or multiple date modes
- AI-suggested dates
- Conflict detection
- Timezone support

**Use cases:** Event scheduling, deadline setting, travel planning

---

## How It Works

### File Watcher

**Location:** `src/main/watcher.ts`

```typescript
const watcher = chokidar.watch(screenshotDir, {
  ignored: /(^|[\/\\])\../,
  persistent: true,
  ignoreInitial: true,           // Don't process existing files
  awaitWriteFinish: {
    stabilityThreshold: 300,     // Wait 300ms after write
    pollInterval: 100,
  },
});

watcher.on('add', (filePath) => {
  const ext = path.extname(filePath).toLowerCase();
  if (['.png', '.jpg', '.jpeg'].includes(ext)) {
    windowManager.createOverlay(filePath);
  }
});
```

### Window Manager

**Location:** `src/main/windowManager.ts`

Creates overlay windows positioned near cursor:

```typescript
const cursorPoint = screen.getCursorScreenPoint();
const display = screen.getDisplayNearestPoint(cursorPoint);

const window = new BrowserWindow({
  width: 360,
  height: 420,
  x: cursorPoint.x + 20,         // Offset from cursor
  y: cursorPoint.y + 20,
  frame: false,                  // Frameless window
  transparent: true,             // Transparent background
  alwaysOnTop: true,             // Stay on top
  resizable: false,
  skipTaskbar: true,             // Don't show in taskbar
});
```

### LLM Service

**Location:** `src/main/services/llm.ts`

Sends screenshots to Gemini for analysis:

```typescript
const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-exp' });

const result = await model.generateContent({
  contents: [{
    role: 'user',
    parts: [
      { text: classificationPrompt },
      { inlineData: { mimeType: 'image/png', data: base64Image } },
    ],
  }],
  generationConfig: {
    responseMimeType: 'application/json',
  },
});
```

### Tambo Registry

**Location:** `src/renderer/tambo/registry.ts`

Registers components with validation schemas:

```typescript
export const eventSchema = z.object({
  title: z.string().describe('Event title or name'),
  date: z.string().optional().describe('Event date'),
  time: z.string().optional().describe('Event time'),
  location: z.string().optional().describe('Venue or address'),
  // ... more fields
});

export const tamboComponents: TamboComponent[] = [
  {
    name: 'EventToCalendar',
    description: 'Displays event details with calendar integration',
    component: EventToCalendar,
    propsSchema: eventSchema,
  },
  // ... more registrations
];
```

---

## Configuration

### Environment Variables

Create `.env` file in project root:

```bash
# Required: Gemini API key for vision analysis
GEMINI_API_KEY=your-api-key-here

# Optional: Screenshot directory override
SCREENSHOT_DIR=~/Pictures/Screenshots

# Optional: Overlay window size
OVERLAY_WIDTH=360
OVERLAY_HEIGHT=420

# Optional: Tambo configuration (for local deployment)
TAMBO_API_URL=http://localhost:3001
TAMBO_LOG_LEVEL=debug
```

### Screenshot Directory

Default: `~/Pictures/Screenshots/`

To change:
1. Set `SCREENSHOT_DIR` environment variable, or
2. Edit `src/main/watcher.ts`:

```typescript
const screenshotDir = process.env.SCREENSHOT_DIR ||
  path.join(os.homedir(), 'Pictures', 'Screenshots');
```

### Supported Image Formats

- PNG (`.png`)
- JPEG (`.jpg`, `.jpeg`)

Add more formats by editing the watcher filter:

```typescript
if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
  // ...
}
```

---

## Extending Auri

### Adding a New Domain Component

**Step 1: Create Component**

```typescript
// src/renderer/components/domain/MyComponent.tsx
export interface MyComponentProps {
  title: string;
  data: string[];
  onAction?: (actionId: string, payload?: unknown) => void;
}

export function MyComponent({ title, data, onAction }: MyComponentProps) {
  const [title, setTitle] = useTamboComponentState('title', initialTitle);

  const handlePrimaryAction = () => {
    onAction?.('my-action', { title, data });
  };

  return (
    <div className="domain-component">
      <EditableField value={title} onChange={setTitle} label="Title" />
      {/* Component UI */}
      <ActionBar
        actions={[
          { id: 'my-action', label: 'Execute', type: 'primary' },
        ]}
        onAction={handlePrimaryAction}
      />
    </div>
  );
}
```

**Step 2: Define Schema**

```typescript
// src/renderer/tambo/registry.ts
const myComponentSchema = z.object({
  title: z.string().describe('Component title'),
  data: z.array(z.string()).describe('Data array'),
});
```

**Step 3: Register Component**

```typescript
export const tamboComponents: TamboComponent[] = [
  // ... existing
  {
    name: 'MyComponent',
    description: 'When to use this component',
    component: MyComponent,
    propsSchema: myComponentSchema,
  },
];
```

**Step 4: Update LLM Prompt**

Edit `src/main/services/llm.ts` to include new component in classification prompt:

```typescript
COMPONENTS:
- MyComponent: For specific use case screenshots
```

**Step 5: Add Action Handler**

```typescript
// src/main/ipc.ts
ipcMain.handle('action:execute', async (event, { type, payload }) => {
  if (type === 'my-action') {
    // Handle your action
    return { success: true, data: result };
  }
  // ... other actions
});
```

### Adding a New Action Type

**Step 1: Define Action ID**

```typescript
// src/shared/actionIds.ts
export const ACTION_IDS = [
  // ... existing
  'my-new-action',
] as const;
```

**Step 2: Implement Handler**

```typescript
// src/main/services/actions.ts
export async function handleMyAction(payload: MyPayload) {
  // Implement action logic
  return { success: true };
}
```

**Step 3: Wire to IPC**

```typescript
// src/main/ipc.ts
ipcMain.handle('action:execute', async (event, { type, payload }) => {
  switch (type) {
    case 'my-new-action':
      return await handleMyAction(payload);
    // ... other cases
  }
});
```

---

## API Reference

### Window API (Renderer → Main)

Exposed via `window.auriAPI` in preload script:

```typescript
interface AuriAPI {
  // Screenshot events
  onScreenshot(callback: (data: ScreenshotData) => void): () => void;

  // Window controls
  closeWindow(): void;
  resizeWindow(width: number, height: number): void;

  // LLM analysis
  analyzeScreenshot(path: string): Promise<AnalysisResult>;

  // Action execution
  executeAction(actionId: string, payload: unknown): Promise<ActionResult>;

  // Geocoding (for maps)
  geocodeAddress(address: string): Promise<Coordinates>;
  calculateRoute(origin: string, dest: string, mode: TravelMode): Promise<Route>;
}
```

### IPC Channels

| Channel | Direction | Payload | Purpose |
|---------|-----------|---------|---------|
| `screenshot:new` | Main → Renderer | `{ path: string, timestamp: number }` | New screenshot detected |
| `window:close` | Renderer → Main | `void` | Request window close |
| `window:resize` | Renderer → Main | `{ width: number, height: number }` | Request window resize |
| `llm:analyze` | Renderer → Main | `string` (path) | Analyze screenshot |
| `action:execute` | Renderer → Main | `{ type: string, payload: unknown }` | Execute action |
| `geocode:address` | Renderer → Main | `string` (address) | Geocode address |
| `route:calculate` | Renderer → Main | `RouteRequest` | Calculate route |

---

## Troubleshooting

### Issue: Overlay doesn't appear

**Possible causes:**
1. Screenshot directory mismatch
2. Watcher not started
3. Window creation failed

**Debug steps:**
```bash
# Check console for errors
npm run dev

# Verify screenshot directory
ls ~/Pictures/Screenshots/

# Check if watcher is running (should see log on app start)
# "Watching for screenshots in: /home/user/Pictures/Screenshots"
```

### Issue: LLM analysis fails

**Possible causes:**
1. Missing/invalid Gemini API key
2. Network issues
3. Rate limiting

**Debug steps:**
```bash
# Verify API key
echo $GEMINI_API_KEY

# Check console for API errors
# Look for "LLM analysis error:"

# Test API key directly
curl https://generativelanguage.googleapis.com/v1beta/models?key=$GEMINI_API_KEY
```

### Issue: Actions don't execute

**Possible causes:**
1. Action handler not implemented
2. IPC channel mismatch
3. Payload validation failure

**Debug steps:**
```bash
# Check browser console (F12 in overlay window)
# Look for "Action execution failed"

# Check main process console for IPC errors
# Verify action ID is in whitelist (src/shared/actionIds.ts)
```

### Issue: Journey planning map doesn't load

**Possible causes:**
1. Network issues (OpenStreetMap tiles)
2. Geocoding failed
3. Invalid coordinates

**Debug steps:**
```bash
# Check browser console for map errors
# Verify geocoding response in network tab

# Test geocoding directly
# Should return coordinates for valid address
```

### Issue: Component doesn't render

**Possible causes:**
1. Component not registered in Tambo
2. Props schema validation failed
3. LLM returned invalid component name

**Debug steps:**
```bash
# Check console for Tambo errors
# "Component 'X' not found in registry"

# Verify component is in src/renderer/tambo/registry.ts
# Check props match schema

# Enable debug logging in LLM service
# Log LLM response before sending to Tambo
```

---

## Performance Considerations

### Overlay Spawn Time

**Target:** < 200ms from screenshot to visible overlay

Optimizations:
- Preload renderer bundle
- Lazy load heavy dependencies
- Minimize bundle size

### LLM Response Time

**Target:** < 3s for analysis

Optimizations:
- Use Gemini 2.0 Flash (fastest model)
- Compress images before sending (if > 2MB)
- Stream response if supported
- Show loading state immediately

### Memory Usage

**Target:** < 150MB per overlay window

Optimizations:
- Dispose overlays after dismissal
- Limit concurrent overlays (max 3)
- Clear image data after analysis
- Use React.memo for expensive components

---

## Security Considerations

### Context Isolation

- All renderer processes run with `contextIsolation: true`
- No direct Node.js access in renderer
- All IPC through type-safe preload script

### API Key Management

- Gemini API key stored in environment variables
- Never exposed to renderer process
- All API calls from main process only

### Image Handling

- Screenshots read as base64 for LLM
- No persistent storage of processed images
- Original screenshots remain in user folder untouched

### Action Validation

- All action IDs validated against whitelist
- Payload validation with Zod schemas
- No arbitrary code execution from LLM responses

---

## Contributing

To contribute to Auri:

1. **Fork the repository**
2. **Create a feature branch:** `git checkout -b feature/my-feature`
3. **Make changes** and test thoroughly
4. **Follow code style:** Use Prettier, ESLint configs
5. **Update documentation** if adding features
6. **Submit pull request** with clear description

### Code Style

- Use TypeScript strict mode
- Prefer functional components with hooks
- Use descriptive variable names
- Add JSDoc comments for public APIs
- Keep files under 300 lines

### Testing

Currently manual testing - automated tests coming soon:
- Test all screenshot types
- Verify action execution
- Check error handling
- Test on multiple Linux distros

---

## License

MIT License - see LICENSE file for details

---

## Credits

**Built with:**
- [Electron](https://www.electronjs.org/) - Desktop framework
- [React](https://react.dev/) - UI library
- [Tambo](https://tambo.ai/) - Generative UI framework
- [Gemini](https://ai.google.dev/) - Vision AI
- [Leaflet](https://leafletjs.com/) - Maps
- [Chokidar](https://github.com/paulmillr/chokidar) - File watcher
- [Zod](https://zod.dev/) - Schema validation

---

**Last Updated:** February 2025
