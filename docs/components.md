# Auri Component Specifications

## Overview

This document specifies all React components used in Auri, including both structural components and Tambo-registered domain components.

---

## Structural Components

### OverlayContainer

**Purpose**: Root container for all overlay content

**Props**:
```typescript
interface OverlayContainerProps {
  screenshotPath: string;
  onClose: () => void;
  onResize?: (width: number, height: number) => void;
}
```

**Behavior**:
- Renders loading state while LLM processes
- Handles drag-to-move functionality
- Provides close button
- Manages transitions between states

**States**:
1. `loading` - Analyzing screenshot
2. `ready` - UI rendered
3. `executing` - Action in progress
4. `success` - Action completed
5. `error` - Something went wrong

**Styling**:
```css
.overlay-container {
  background: rgba(255, 255, 255, 0.95);
  backdrop-filter: blur(10px);
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
  overflow: hidden;
}
```

---

### LoadingState

**Purpose**: Display while LLM analyzes screenshot

**Props**:
```typescript
interface LoadingStateProps {
  screenshotPath: string;
  message?: string;
}
```

**Visual Elements**:
- Thumbnail of screenshot (blurred/dimmed)
- Animated spinner or progress indicator
- "Analyzing..." text
- Subtle pulse animation

---

### ErrorState

**Purpose**: Display when processing fails

**Props**:
```typescript
interface ErrorStateProps {
  error: Error;
  onRetry: () => void;
  onDismiss: () => void;
}
```

**Visual Elements**:
- Error icon
- Brief error message
- "Retry" button (primary)
- "Dismiss" button (secondary)

---

### ActionBar

**Purpose**: Consistent action buttons across all domain components

**Props**:
```typescript
interface ActionBarProps {
  actions: Action[];
  onAction: (actionId: string) => void;
  disabled?: boolean;
  loading?: boolean;
}

interface Action {
  id: string;
  label: string;
  type: 'primary' | 'secondary' | 'destructive';
  icon?: string;
}
```

---

### ScreenshotPreview

**Purpose**: Display thumbnail of the original screenshot

**Props**:
```typescript
interface ScreenshotPreviewProps {
  path: string;
  onClick?: () => void;  // Expand to full view
  size?: 'small' | 'medium' | 'large';
}
```

---

## Domain Components (Tambo-Registered)

These components are registered with Tambo and dynamically rendered based on LLM classification.

---

### EventToCalendar

**Purpose**: Display extracted event details and offer calendar integration

**Tambo Registration**:
```typescript
registry.register('EventToCalendar', {
  component: EventToCalendar,
  description: 'Renders event information extracted from screenshots of flyers, posters, or invitations',
  schema: z.object({
    title: z.string(),
    date: z.string().optional(),
    time: z.string().optional(),
    location: z.string().optional(),
    description: z.string().optional(),
    organizer: z.string().optional(),
    url: z.string().url().optional(),
  })
});
```

**Props**:
```typescript
interface EventToCalendarProps {
  title: string;
  date?: string;        // ISO date or natural language
  time?: string;        // Time string
  location?: string;
  description?: string;
  organizer?: string;
  url?: string;
}
```

**UI Layout**:
```
┌────────────────────────────────┐
│  📅 Event Detected             │
├────────────────────────────────┤
│                                │
│  Title: Live Jazz Night        │
│  Date:  Feb 12, 2026           │
│  Time:  8:00 PM                │
│  📍 London Jazz Club           │
│                                │
│  [Edit Details]                │
│                                │
├────────────────────────────────┤
│  [Add to Calendar]  [Dismiss]  │
└────────────────────────────────┘
```

**Actions**:
- `addToCalendar` - Creates calendar event (Google Calendar, system calendar)
- `editDetails` - Allows manual correction of extracted data
- `dismiss` - Close overlay

**Editable Fields**: All fields are editable inline before confirmation

---

### ChecklistToTasks

**Purpose**: Convert checklist/todo items from screenshots into actionable tasks

**Tambo Registration**:
```typescript
registry.register('ChecklistToTasks', {
  component: ChecklistToTasks,
  description: 'Converts handwritten or printed checklists into structured task items',
  schema: z.object({
    title: z.string().optional(),
    items: z.array(z.object({
      text: z.string(),
      completed: z.boolean().default(false),
      priority: z.enum(['low', 'medium', 'high']).optional(),
    })),
    dueDate: z.string().optional(),
  })
});
```

**Props**:
```typescript
interface ChecklistToTasksProps {
  title?: string;
  items: TaskItem[];
  dueDate?: string;
}

interface TaskItem {
  text: string;
  completed: boolean;
  priority?: 'low' | 'medium' | 'high';
}
```

**UI Layout**:
```
┌────────────────────────────────┐
│  ✅ Checklist Detected         │
├────────────────────────────────┤
│  Shopping List                 │
│                                │
│  ☐ Milk                        │
│  ☐ Eggs                        │
│  ☐ Bread                       │
│  ☑ Butter (checked in image)   │
│                                │
│  [+ Add Item]                  │
│                                │
├────────────────────────────────┤
│  Export to: [Todoist ▼]        │
│  [Create Tasks]     [Dismiss]  │
└────────────────────────────────┘
```

**Actions**:
- `createTasks` - Export to task manager (Todoist, Things, system reminders)
- `addItem` - Manually add missed items
- `toggleItem` - Mark items complete/incomplete
- `dismiss` - Close overlay

---

### ReceiptToExpense

**Purpose**: Extract receipt data and create expense entries

**Tambo Registration**:
```typescript
registry.register('ReceiptToExpense', {
  component: ReceiptToExpense,
  description: 'Extracts merchant, amount, date, and items from receipt screenshots',
  schema: z.object({
    merchant: z.string(),
    total: z.number(),
    currency: z.string().default('USD'),
    date: z.string(),
    items: z.array(z.object({
      name: z.string(),
      price: z.number(),
      quantity: z.number().default(1),
    })).optional(),
    category: z.enum([
      'food', 'transport', 'shopping', 'entertainment',
      'utilities', 'health', 'other'
    ]).optional(),
    paymentMethod: z.string().optional(),
  })
});
```

**Props**:
```typescript
interface ReceiptToExpenseProps {
  merchant: string;
  total: number;
  currency: string;
  date: string;
  items?: ReceiptItem[];
  category?: ExpenseCategory;
  paymentMethod?: string;
}
```

**UI Layout**:
```
┌────────────────────────────────┐
│  🧾 Receipt Detected           │
├────────────────────────────────┤
│                                │
│  Whole Foods Market            │
│  $47.32 USD                    │
│  Jan 15, 2026                  │
│                                │
│  Category: [Food & Dining ▼]   │
│                                │
│  Items (3):                    │
│    Organic Milk    $6.99       │
│    Avocados        $4.50       │
│    ... +1 more                 │
│                                │
├────────────────────────────────┤
│  [Log Expense]      [Dismiss]  │
└────────────────────────────────┘
```

**Actions**:
- `logExpense` - Save to expense tracker
- `editAmount` - Correct extracted total
- `changeCategory` - Recategorize expense
- `dismiss` - Close overlay

---

### NoteToFlashcards

**Purpose**: Convert study notes/diagrams into flashcards

**Tambo Registration**:
```typescript
registry.register('NoteToFlashcards', {
  component: NoteToFlashcards,
  description: 'Generates flashcards from study notes, diagrams, or educational content',
  schema: z.object({
    topic: z.string().optional(),
    cards: z.array(z.object({
      front: z.string(),
      back: z.string(),
      tags: z.array(z.string()).optional(),
    })),
    source: z.string().optional(),
  })
});
```

**Props**:
```typescript
interface NoteToFlashcardsProps {
  topic?: string;
  cards: Flashcard[];
  source?: string;
}

interface Flashcard {
  front: string;
  back: string;
  tags?: string[];
}
```

**UI Layout**:
```
┌────────────────────────────────┐
│  📚 Study Notes Detected       │
├────────────────────────────────┤
│  Topic: Cell Biology           │
│                                │
│  Generated 5 flashcards:       │
│                                │
│  ┌──────────────────────────┐  │
│  │ Q: What is mitosis?      │  │
│  │ A: Cell division process │  │
│  │    [Edit] [Delete]       │  │
│  └──────────────────────────┘  │
│        1 of 5    [< >]         │
│                                │
│  [+ Add Card]                  │
│                                │
├────────────────────────────────┤
│  Export to: [Anki ▼]           │
│  [Export Cards]     [Dismiss]  │
└────────────────────────────────┘
```

**Actions**:
- `exportCards` - Export to flashcard app (Anki, Quizlet)
- `addCard` - Create additional card
- `editCard` - Modify question/answer
- `deleteCard` - Remove incorrect card
- `dismiss` - Close overlay

---

### GenericContent

**Purpose**: Fallback for unclassified screenshots

**Tambo Registration**:
```typescript
registry.register('GenericContent', {
  component: GenericContent,
  description: 'Fallback component for screenshots that do not match specific categories',
  schema: z.object({
    extractedText: z.string().optional(),
    suggestedActions: z.array(z.string()).optional(),
  })
});
```

**Props**:
```typescript
interface GenericContentProps {
  extractedText?: string;
  suggestedActions?: string[];
}
```

**UI Layout**:
```
┌────────────────────────────────┐
│  🔍 Content Analyzed           │
├────────────────────────────────┤
│                                │
│  [Screenshot Thumbnail]        │
│                                │
│  Extracted text:               │
│  "Lorem ipsum dolor sit..."    │
│                                │
│  What would you like to do?    │
│                                │
│  ○ Create note                 │
│  ○ Copy text                   │
│  ○ Search web                  │
│  ○ Translate                   │
│                                │
├────────────────────────────────┤
│  [Continue]         [Dismiss]  │
└────────────────────────────────┘
```

---

## Component Design Guidelines

### Visual Consistency

1. **Colors**:
   - Primary: `#6366f1` (Indigo)
   - Success: `#22c55e` (Green)
   - Warning: `#f59e0b` (Amber)
   - Error: `#ef4444` (Red)
   - Background: `rgba(255, 255, 255, 0.95)`

2. **Typography**:
   - Font: System UI stack
   - Headings: 16px semibold
   - Body: 14px regular
   - Small: 12px regular

3. **Spacing**:
   - Container padding: 16px
   - Section gap: 12px
   - Element gap: 8px

4. **Borders**:
   - Radius: 8px (buttons), 12px (container)
   - Dividers: 1px `rgba(0, 0, 0, 0.1)`

### Interaction Patterns

1. **Loading States**: Always show spinner + message
2. **Error States**: Always offer retry + dismiss
3. **Confirmations**: Primary action should be obvious
4. **Inline Editing**: Click-to-edit for all extracted fields
5. **Keyboard**: Support Escape to dismiss, Enter to confirm

### Accessibility

1. Focus indicators on all interactive elements
2. ARIA labels for icons
3. Sufficient color contrast (WCAG AA)
4. Keyboard navigation support

---

## State Management

### Component State Flow

```typescript
// Each domain component follows this pattern
type ComponentState =
  | { status: 'idle' }
  | { status: 'editing'; field: string }
  | { status: 'confirming' }
  | { status: 'executing' }
  | { status: 'success'; result: unknown }
  | { status: 'error'; error: Error };
```

### Shared Context

```typescript
// OverlayContext provides common functionality
interface OverlayContextValue {
  screenshotPath: string;
  close: () => void;
  resize: (width: number, height: number) => void;
  executeAction: (action: string, payload: unknown) => Promise<unknown>;
}
```

---

## Testing Requirements

### Unit Tests
- Each component renders without crashing
- Props are validated correctly
- State transitions work as expected

### Integration Tests
- LLM response renders correct component
- Actions trigger correct handlers
- IPC communication works

### Visual Tests
- Snapshot tests for each component state
- Responsive behavior within overlay bounds
