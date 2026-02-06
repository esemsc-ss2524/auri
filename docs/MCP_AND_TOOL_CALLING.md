# Auri: MCP & Tambo Tool Calling Integration

## Overview

This document demonstrates how Auri leverages **Model Context Protocol (MCP)** and **Tambo's tool calling capabilities** to create an intelligent, extensible screenshot assistant.

Auri showcases:
- **Tambo's generative UI** - Dynamic component rendering based on AI analysis
- **Tool calling** - Structured actions executed by Tambo agents
- **MCP-ready architecture** - Designed for future MCP server integration
- **Context-aware AI** - Multi-turn conversations that maintain state

---

## Tambo Integration Architecture

### 1. Component Registry with Tool Definitions

Auri registers 18+ domain components and 10+ UI primitives with Tambo, each with strongly-typed schemas:

```typescript
// src/renderer/tambo/registry.ts

export const tamboComponents: TamboComponent[] = [
  {
    name: 'EventToCalendar',
    description: 'Renders event information extracted from screenshots...',
    component: EventToCalendar,
    propsSchema: eventSchema,  // Zod schema for validation
  },
  {
    name: 'MathToLatex',
    description: 'Extracts math equations and provides LaTeX...',
    component: MathToLatex,
    propsSchema: mathSchema,
  },
  // ... 16 more domain components
  // ... 10 UI primitives (DataTable, Timeline, CodeEditor, etc.)
];
```

### 2. Tambo Component State Management

All components use Tambo's `useTamboComponentState()` hook for AI-editable fields:

```typescript
export function EventToCalendar({ title: initialTitle, ... }: EventToCalendarProps) {
  // Tambo-managed state - AI can update via conversation
  const [title = initialTitle] = useTamboComponentState<string>(
    'title',
    initialTitle,
    initialTitle
  );
  const [date = initialDate] = useTamboComponentState<string>(
    'date',
    initialDate,
    initialDate
  );

  // ... more Tambo-managed fields
}
```

**Conversational Editing Example:**
```
User: "Change the event date to next Friday"
Tambo Agent: *Updates date field in real-time*
User: "And move the time to 7 PM"
Tambo Agent: *Updates time field*
```

### 3. Structured Tool Calling via Actions

Auri implements tool calling through structured action execution:

```typescript
// Each component defines available actions
const actions: Action[] = [
  { id: 'calendar:create', label: 'Add to Calendar', type: 'primary' },
  { id: 'maps:open', label: 'Open in Maps', type: 'secondary' },
  { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
];

// Action execution with validated payloads
const handleAction = (actionId: string) => {
  const payload = {
    title,
    date,
    time,
    location,
    description
  };

  // Execute through Tambo or fallback handler
  if (!onAction) {
    runAuriActionFallback(actionId, payload);
  } else {
    onAction(actionId, payload);
  }
};
```

**Implemented Action Types:**
- `calendar:create` - Create calendar events
- `tasks:create` - Generate task lists
- `expense:log` - Log expenses
- `flashcards:export` - Export flashcards
- `maps:open` - Open maps with destination
- `copy` - Copy structured data to clipboard
- `search` - Search web with extracted content
- `save:collection` - Save to organized collections
- `url:expand` - Expand/verify shortened URLs

---

## Tool Calling Examples

### Example 1: Event Extraction with Multi-Tool Chain

**User Action:** Screenshots a concert flyer

**Tambo Agent Flow:**

1. **Vision Tool** - Analyzes screenshot
   ```json
   {
     "tool": "analyze_image",
     "result": {
       "type": "event",
       "confidence": 0.95,
       "extracted_data": {
         "title": "Kendrick Lamar Concert",
         "date": "2025-03-15",
         "time": "20:00",
         "location": "Madison Square Garden, NYC"
       }
     }
   }
   ```

2. **Component Selection Tool** - Selects appropriate UI
   ```json
   {
     "tool": "select_component",
     "component": "EventToCalendar",
     "props": {
       "title": "Kendrick Lamar Concert",
       "date": "2025-03-15",
       "time": "20:00",
       "location": "Madison Square Garden, NYC"
     }
   }
   ```

3. **User Interaction:** "Plan my journey there"

4. **Geocoding Tool** - Resolves destination
   ```json
   {
     "tool": "geocode_address",
     "input": "Madison Square Garden, NYC",
     "result": {
       "lat": 40.7505,
       "lng": -73.9934,
       "formatted": "4 Pennsylvania Plaza, New York, NY 10001"
     }
   }
   ```

5. **Component Switch** - Spawns JourneyPlanner
   ```json
   {
     "tool": "render_component",
     "component": "JourneyPlanner",
     "props": {
       "destination": "Madison Square Garden, NYC",
       "destinationCoords": { "lat": 40.7505, "lng": -73.9934 },
       "eventTitle": "Kendrick Lamar Concert",
       "eventDate": "2025-03-15",
       "eventTime": "20:00"
     }
   }
   ```

6. **Routing Tool** - Calculates travel
   ```json
   {
     "tool": "calculate_route",
     "mode": "transit",
     "result": {
       "duration": "45 minutes",
       "distance": "12 miles",
       "departBy": "19:15"
     }
   }
   ```

7. **Action Execution** - User clicks "Add to Calendar"
   ```json
   {
     "tool": "execute_action",
     "action": "calendar:create",
     "payload": {
       "title": "Travel to Kendrick Lamar Concert",
       "date": "2025-03-15",
       "time": "19:15",
       "description": "45 min via transit"
     }
   }
   ```

---

### Example 2: Recipe Extraction with Data Transformation

**User Action:** Screenshots a recipe

**Tool Chain:**

1. **OCR Tool** - Extract text
   ```json
   {
     "tool": "extract_text",
     "result": {
       "text": "Chocolate Chip Cookies\n2 cups flour\n1 cup butter..."
     }
   }
   ```

2. **Structure Extraction Tool** - Parse recipe
   ```json
   {
     "tool": "extract_structured_data",
     "schema": "recipe",
     "result": {
       "title": "Chocolate Chip Cookies",
       "ingredients": [
         { "item": "flour", "quantity": "2", "unit": "cups" },
         { "item": "butter", "quantity": "1", "unit": "cup" }
       ],
       "instructions": ["Preheat oven...", "Mix ingredients..."]
     }
   }
   ```

3. **UI Rendering** - Display with DataTable primitive
   ```json
   {
     "tool": "render_component",
     "component": "RecipeToShoppingList",
     "props": {
       "title": "Chocolate Chip Cookies",
       "ingredients": [...],
       "instructions": [...]
     }
   }
   ```

4. **User:** "Generate shopping list"

5. **Data Transform Tool** - Format for export
   ```json
   {
     "tool": "transform_data",
     "format": "shopping_list",
     "result": {
       "items": [
         "2 cups flour",
         "1 cup butter",
         "1 cup sugar"
       ]
     }
   }
   ```

6. **File Save Tool** - Save to file system
   ```json
   {
     "tool": "save_file",
     "path": "~/Documents/shopping-list.txt",
     "content": "Shopping List for Chocolate Chip Cookies\n..."
   }
   ```

---

### Example 3: QR Code with Safety Validation

**User Action:** Screenshots QR code

**Tool Chain with Safety Checks:**

1. **QR Decode Tool**
   ```json
   {
     "tool": "decode_qr",
     "result": {
       "type": "url",
       "content": "https://bit.ly/abc123"
     }
   }
   ```

2. **URL Expansion Tool** - Security check
   ```json
   {
     "tool": "expand_shortened_url",
     "input": "https://bit.ly/abc123",
     "result": {
       "expanded": "https://example.com/promo/summer-sale",
       "safe": true,
       "redirects": 1
     }
   }
   ```

3. **Safety Assessment** - Tambo evaluates
   ```json
   {
     "tool": "assess_url_safety",
     "url": "https://example.com/promo/summer-sale",
     "result": {
       "safe": true,
       "confidence": 0.92,
       "warnings": []
     }
   }
   ```

4. **UI with Safety Context**
   ```json
   {
     "tool": "render_component",
     "component": "QRCodeHandler",
     "props": {
       "type": "url",
       "content": "https://bit.ly/abc123",
       "decodedUrl": "https://example.com/promo/summer-sale",
       "safe": true
     }
   }
   ```

5. **Next Step Suggestion**
   ```
   Tambo: "This QR code links to example.com (verified safe). Want me to open it?"
   ```

---

## MCP Integration Opportunities

### Current Architecture (MCP-Ready)

Auri's design is naturally compatible with Model Context Protocol:

```
┌─────────────────────────────────────────────────────┐
│                  Auri (Electron)                    │
│  ┌────────────────────────────────────────────────┐ │
│  │  Tambo Agent (React)                          │ │
│  │  - Component registry                          │ │
│  │  - State management                            │ │
│  │  - Tool calling                                │ │
│  └────────────────┬───────────────────────────────┘ │
│                   │                                  │
│  ┌────────────────▼───────────────────────────────┐ │
│  │  Action Handlers (Main Process)               │ │
│  │  - File system operations                      │ │
│  │  - Calendar integration                        │ │
│  │  - External API calls                          │ │
│  └────────────────┬───────────────────────────────┘ │
└───────────────────┼──────────────────────────────────┘
                    │
          ┌─────────▼──────────┐
          │  MCP Servers       │
          │  (Future)          │
          ├────────────────────┤
          │  • Calendar MCP    │
          │  • Files MCP       │
          │  • Maps MCP        │
          │  • Notes MCP       │
          └────────────────────┘
```

### Proposed MCP Server Integrations

#### 1. **File System MCP Server**

**Purpose:** Manage screenshot collections and saved data

**Tools:**
```typescript
{
  "name": "save_meme",
  "description": "Save meme to organized collection",
  "inputSchema": {
    "type": "object",
    "properties": {
      "imagePath": { "type": "string" },
      "category": { "type": "string", "enum": ["reaction", "relatable", "wholesome"] },
      "tags": { "type": "array", "items": { "type": "string" } }
    }
  }
}
```

**Integration Point:**
```typescript
// src/main/services/actions/index.ts
export async function handleSaveMeme(payload: MemePayload) {
  // Call MCP server via stdio or HTTP
  const result = await mcpClient.callTool('save_meme', {
    imagePath: payload.imagePath,
    category: payload.category,
    tags: payload.tags
  });

  return result;
}
```

#### 2. **Calendar MCP Server**

**Purpose:** True calendar integration (Google Calendar, Outlook, etc.)

**Tools:**
```typescript
{
  "name": "create_event",
  "description": "Create calendar event with travel time",
  "inputSchema": {
    "type": "object",
    "properties": {
      "title": { "type": "string" },
      "start": { "type": "string", "format": "date-time" },
      "end": { "type": "string", "format": "date-time" },
      "location": { "type": "string" },
      "description": { "type": "string" }
    },
    "required": ["title", "start"]
  }
}
```

#### 3. **Web Search MCP Server**

**Purpose:** Enhanced search with context

**Tools:**
```typescript
{
  "name": "search_with_context",
  "description": "Search web with screenshot context",
  "inputSchema": {
    "type": "object",
    "properties": {
      "query": { "type": "string" },
      "context": { "type": "string" },
      "domain": { "type": "string", "enum": ["stackoverflow", "github", "general"] }
    }
  }
}
```

#### 4. **Knowledge Base MCP Server**

**Purpose:** Store and retrieve user's screenshot history

**Tools:**
```typescript
{
  "name": "query_screenshot_history",
  "description": "Search through past screenshots",
  "inputSchema": {
    "type": "object",
    "properties": {
      "query": { "type": "string" },
      "type": { "type": "string", "enum": ["recipe", "event", "note"] },
      "dateRange": {
        "type": "object",
        "properties": {
          "start": { "type": "string", "format": "date" },
          "end": { "type": "string", "format": "date" }
        }
      }
    }
  }
}
```

**Example Usage:**
```
User: "Show me that pasta recipe I saved last month"
Tambo → query_screenshot_history({
  query: "pasta recipe",
  type: "recipe",
  dateRange: { start: "2025-01-01", end: "2025-01-31" }
})
```

---

## Demonstrating Tool Calling for Hackathon

### Quick Demo Script

**Scenario 1: Multi-Tool Event Planning**

```bash
# 1. Take screenshot of event flyer
# 2. Auri analyzes and shows EventToCalendar

# User says: "Plan my journey there"
# Tambo chains tools:
#   - Geocode destination
#   - Switch to JourneyPlanner component
#   - Calculate route
#   - Offer to add travel time to calendar
```

**Scenario 2: Recipe with Dynamic Data Table**

```bash
# 1. Screenshot a recipe
# 2. Auri shows RecipeToShoppingList

# User says: "Show me just the ingredients as a table"
# Tambo chains tools:
#   - Extract ingredients data
#   - Render DataTable primitive
#   - Format as CSV-exportable
```

**Scenario 3: Math Equation with Conversational Refinement**

```bash
# 1. Screenshot handwritten equation
# 2. Auri shows MathToLatex with extracted LaTeX

# User says: "That integral should be from 0 to infinity, not 1"
# Tambo:
#   - Updates latex field via useTamboComponentState
#   - Re-renders with corrected equation
#   - User can copy corrected LaTeX
```

---

## Implementation Highlights

### 1. **18 Domain-Specific Components**

Each with specialized tool calling:

| Component | Primary Tools Used |
|-----------|-------------------|
| EventToCalendar | Image analysis, date parsing, calendar creation |
| MathToLatex | OCR, LaTeX generation, equation validation |
| RecipeToShoppingList | Text extraction, list formatting, file saving |
| ProductToWishlist | Price extraction, web search, comparison |
| QRCodeHandler | QR decode, URL expansion, safety validation |
| HandwritingOcr | OCR, text correction, task extraction |
| MemeCollector | Image classification, caption extraction |
| BookToReadingList | ISBN lookup, metadata fetching |

### 2. **10 Reusable UI Primitives**

Composable by Tambo for complex layouts:

- **DataTable** - Structured data with CSV export
- **Timeline** - Chronological events
- **CodeEditor** - Syntax-highlighted code
- **ComparisonView** - Side-by-side diffs
- **TagManager** - Categorization with AI suggestions
- **DynamicFormBuilder** - Type-safe forms
- **ImageGallery** - Multi-image views
- **ProgressTracker** - Step-by-step flows
- **ReviewSummary** - Rating aggregation
- **SmartDatePicker** - Intelligent date selection

### 3. **Conversational State Management**

Every Tambo-managed field can be updated via natural language:

```typescript
// Before: useTamboComponentState enables AI updates
const [title] = useTamboComponentState('title', 'Original Title', 'Original Title');

// User: "Change the title to 'My Updated Event'"
// After: title = 'My Updated Event' (updated by Tambo agent)
```

### 4. **Action Validation & Fallbacks**

All actions go through type-safe validation:

```typescript
// src/shared/actionIds.ts
export const ANALYSIS_ACTION_IDS = [
  'calendar:create',
  'tasks:create',
  'expense:log',
  'flashcards:export',
  'maps:open',
  'copy',
  'search',
  'dismiss',
  'save:collection',
  'url:expand',
  // ... more
] as const;

// Only whitelisted actions can execute
if (!ANALYSIS_ACTION_IDS.includes(actionId)) {
  throw new Error(`Invalid action: ${actionId}`);
}
```

---

## Future Enhancements (Post-Hackathon)

### 1. **Full MCP Server Suite**

- Calendar MCP for real Google Calendar/Outlook integration
- Files MCP for structured storage
- Knowledge Base MCP for screenshot search
- Browser MCP for web scraping and verification

### 2. **Multi-Agent Workflows**

```typescript
// Coordinate multiple MCP servers
const workflow = {
  1: { server: 'vision', tool: 'analyze_image' },
  2: { server: 'knowledge', tool: 'find_similar' },
  3: { server: 'calendar', tool: 'check_conflicts' },
  4: { server: 'maps', tool: 'calculate_travel' },
  5: { server: 'calendar', tool: 'create_event' },
};
```

### 3. **Tool Calling Analytics**

Track which tool chains are most effective:

```typescript
interface ToolCallMetrics {
  toolName: string;
  avgLatency: number;
  successRate: number;
  commonChains: string[][];  // Frequently used tool sequences
}
```

---

## Hackathon Submission Summary

**What We Built:**
- **18 AI-powered components** with Tambo integration
- **10 reusable UI primitives** for composition
- **Multi-tool workflows** with state management
- **Conversational editing** via Tambo hooks
- **Type-safe action execution** with validation
- **MCP-ready architecture** for future expansion

**Tambo Features Demonstrated:**
- Dynamic component selection based on AI analysis
- Real-time field updates via `useTamboComponentState`
- Tool calling through structured actions
- Multi-turn conversations with context preservation
- Zod schema validation for type safety

**Key Innovation:**
Auri shows how **generative UI + tool calling** creates magical user experiences - screenshot anything, and the perfect interface appears with all the right actions pre-configured. Tambo makes this possible with zero UI boilerplate.

---

## Running the Demo

```bash
# 1. Install dependencies
npm install

# 2. Set API key
export GEMINI_API_KEY=your-key

# 3. Start Auri
npm run dev

# 4. Take screenshots and watch Tambo work!
# Try:
#  - Event flyers (shows EventToCalendar → JourneyPlanner)
#  - Math equations (shows MathToLatex with LaTeX editing)
#  - Recipes (shows RecipeToShoppingList → DataTable)
#  - QR codes (shows QRCodeHandler with URL expansion)
```

---

**Built for the Tambo Hackathon 2025**

Demonstrating the power of AI-driven generative interfaces with structured tool calling.
