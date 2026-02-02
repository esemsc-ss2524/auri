# Tambo Integration Guide

## Overview

Tambo is the core technology that enables Auri's generative UI capabilities. Instead of hardcoding specific workflows for each screenshot type, Tambo dynamically renders the appropriate UI component based on LLM analysis.

This document explains how Tambo is integrated into Auri and how to extend it with new components.

---

## What is Tambo?

Tambo is a framework for building AI-powered generative interfaces. It allows:

1. **Component Registration**: Define UI components with schemas
2. **Dynamic Rendering**: LLM selects and configures components at runtime
3. **Type Safety**: Props are validated against registered schemas
4. **Extensibility**: Easy to add new component types

---

## Integration Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    LLM Response                          │
│  {                                                       │
│    "component": "EventToCalendar",                       │
│    "props": { "title": "...", "date": "..." }           │
│  }                                                       │
└─────────────────────────────┬───────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────┐
│                  Tambo Registry                          │
│  ┌───────────────────────────────────────────────────┐  │
│  │  EventToCalendar    → <EventToCalendar />         │  │
│  │  ChecklistToTasks   → <ChecklistToTasks />        │  │
│  │  ReceiptToExpense   → <ReceiptToExpense />        │  │
│  │  NoteToFlashcards   → <NoteToFlashcards />        │  │
│  │  GenericContent     → <GenericContent />          │  │
│  └───────────────────────────────────────────────────┘  │
└─────────────────────────────┬───────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────┐
│                  Tambo Renderer                          │
│  1. Lookup component by name                             │
│  2. Validate props against schema                        │
│  3. Render component with validated props                │
└─────────────────────────────────────────────────────────┘
```

---

## Setup

### Installation

```bash
npm install @anthropic-ai/tambo-react
```

### Provider Setup

```tsx
// src/renderer/App.tsx
import { TamboProvider } from '@anthropic-ai/tambo-react';
import { registry } from './tambo/registry';

function App() {
  return (
    <TamboProvider registry={registry}>
      <OverlayContainer />
    </TamboProvider>
  );
}
```

---

## Component Registration

### Registry File

```typescript
// src/renderer/tambo/registry.ts
import { TamboRegistry } from '@anthropic-ai/tambo-react';
import { z } from 'zod';

// Import domain components
import { EventToCalendar } from '../components/domain/EventToCalendar';
import { ChecklistToTasks } from '../components/domain/ChecklistToTasks';
import { ReceiptToExpense } from '../components/domain/ReceiptToExpense';
import { NoteToFlashcards } from '../components/domain/NoteToFlashcards';
import { GenericContent } from '../components/domain/GenericContent';

// Create registry
export const registry = new TamboRegistry();

// Register EventToCalendar
registry.register('EventToCalendar', {
  component: EventToCalendar,
  description: `
    Renders event information extracted from screenshots of flyers,
    posters, invitations, or meeting notices. Provides calendar
    integration options.
  `,
  schema: z.object({
    title: z.string().describe('Event title or name'),
    date: z.string().optional().describe('Event date (ISO or natural language)'),
    time: z.string().optional().describe('Event time'),
    location: z.string().optional().describe('Event venue or address'),
    description: z.string().optional().describe('Additional event details'),
    organizer: z.string().optional().describe('Event organizer or host'),
    url: z.string().url().optional().describe('Event website or ticket link'),
    imageUrl: z.string().optional().describe('Event image/flyer URL'),
  }),
  examples: [
    {
      props: {
        title: 'Live Jazz Night',
        date: '2026-02-12',
        time: '8:00 PM',
        location: 'London Jazz Club',
      },
    },
  ],
});

// Register ChecklistToTasks
registry.register('ChecklistToTasks', {
  component: ChecklistToTasks,
  description: `
    Converts handwritten or printed checklists into structured
    task items. Supports priority levels and completion states.
  `,
  schema: z.object({
    title: z.string().optional().describe('List title or category'),
    items: z.array(
      z.object({
        text: z.string().describe('Task description'),
        completed: z.boolean().default(false).describe('Whether task is done'),
        priority: z.enum(['low', 'medium', 'high']).optional(),
      })
    ).describe('List of task items'),
    dueDate: z.string().optional().describe('Overall due date for the list'),
  }),
  examples: [
    {
      props: {
        title: 'Shopping List',
        items: [
          { text: 'Milk', completed: false },
          { text: 'Eggs', completed: false },
          { text: 'Bread', completed: true },
        ],
      },
    },
  ],
});

// Register ReceiptToExpense
registry.register('ReceiptToExpense', {
  component: ReceiptToExpense,
  description: `
    Extracts merchant, amount, date, and line items from receipt
    screenshots. Supports expense categorization.
  `,
  schema: z.object({
    merchant: z.string().describe('Store or vendor name'),
    total: z.number().describe('Total amount'),
    currency: z.string().default('USD').describe('Currency code'),
    date: z.string().describe('Transaction date'),
    items: z.array(
      z.object({
        name: z.string(),
        price: z.number(),
        quantity: z.number().default(1),
      })
    ).optional().describe('Individual line items'),
    category: z.enum([
      'food', 'transport', 'shopping', 'entertainment',
      'utilities', 'health', 'other'
    ]).optional(),
    paymentMethod: z.string().optional().describe('Payment method used'),
  }),
  examples: [
    {
      props: {
        merchant: 'Whole Foods Market',
        total: 47.32,
        currency: 'USD',
        date: '2026-01-15',
        category: 'food',
      },
    },
  ],
});

// Register NoteToFlashcards
registry.register('NoteToFlashcards', {
  component: NoteToFlashcards,
  description: `
    Generates flashcards from study notes, diagrams, or
    educational content. Supports tagging and organization.
  `,
  schema: z.object({
    topic: z.string().optional().describe('Subject or topic'),
    cards: z.array(
      z.object({
        front: z.string().describe('Question or prompt'),
        back: z.string().describe('Answer or explanation'),
        tags: z.array(z.string()).optional(),
      })
    ).describe('Generated flashcards'),
    source: z.string().optional().describe('Source material reference'),
  }),
  examples: [
    {
      props: {
        topic: 'Cell Biology',
        cards: [
          {
            front: 'What is mitosis?',
            back: 'Cell division process that results in two identical daughter cells',
          },
        ],
      },
    },
  ],
});

// Register GenericContent (fallback)
registry.register('GenericContent', {
  component: GenericContent,
  description: `
    Fallback component for screenshots that don't match specific
    categories. Displays extracted text and offers generic actions.
  `,
  schema: z.object({
    extractedText: z.string().optional().describe('Any text found in image'),
    suggestedActions: z.array(z.string()).optional(),
    confidence: z.number().optional().describe('Classification confidence'),
  }),
  examples: [
    {
      props: {
        extractedText: 'Some text from the image...',
        suggestedActions: ['Copy text', 'Search web'],
      },
    },
  ],
});
```

---

## Using the Renderer

### TamboRenderer Component

```tsx
// src/renderer/components/TamboRenderer.tsx
import { useTambo } from '@anthropic-ai/tambo-react';

interface TamboRendererProps {
  componentName: string;
  props: Record<string, unknown>;
  onAction: (actionId: string, payload?: unknown) => void;
}

export function TamboRenderer({
  componentName,
  props,
  onAction,
}: TamboRendererProps) {
  const { registry, renderComponent } = useTambo();

  // Check if component exists
  const registration = registry.get(componentName);
  if (!registration) {
    return <UnknownComponentError name={componentName} />;
  }

  // Validate props
  const validationResult = registration.schema.safeParse(props);
  if (!validationResult.success) {
    return (
      <PropValidationError
        component={componentName}
        errors={validationResult.error.issues}
      />
    );
  }

  // Render the component
  return renderComponent(componentName, {
    ...validationResult.data,
    onAction,
  });
}
```

### Integration in Overlay

```tsx
// src/renderer/components/OverlayContainer.tsx
import { useState, useEffect } from 'react';
import { TamboRenderer } from './TamboRenderer';
import { LoadingState } from './LoadingState';
import { ErrorState } from './ErrorState';

export function OverlayContainer() {
  const [state, setState] = useState<OverlayState>({ status: 'loading' });
  const [screenshotPath, setScreenshotPath] = useState<string | null>(null);

  useEffect(() => {
    // Listen for new screenshots
    const unsubscribe = window.auriAPI.onScreenshot(async (data) => {
      setScreenshotPath(data.path);
      setState({ status: 'loading' });

      try {
        // Send to LLM for analysis
        const result = await window.auriAPI.analyzeScreenshot(data.path);

        if (result.success) {
          setState({
            status: 'ready',
            component: result.data.component,
            props: result.data.props,
            actions: result.data.suggestedActions,
          });
        } else {
          setState({
            status: 'error',
            error: new Error(result.error),
          });
        }
      } catch (error) {
        setState({ status: 'error', error });
      }
    });

    return unsubscribe;
  }, []);

  const handleAction = async (actionId: string, payload?: unknown) => {
    setState(prev => ({ ...prev, status: 'executing' }));

    try {
      const result = await window.auriAPI.executeAction(actionId, payload);
      if (result.success) {
        setState({ status: 'success', result: result.data });
      } else {
        setState({
          status: 'error',
          error: new Error(result.error),
        });
      }
    } catch (error) {
      setState({ status: 'error', error });
    }
  };

  const handleRetry = () => {
    if (screenshotPath) {
      // Re-analyze
      setState({ status: 'loading' });
      window.auriAPI.analyzeScreenshot(screenshotPath);
    }
  };

  // Render based on state
  switch (state.status) {
    case 'loading':
      return <LoadingState screenshotPath={screenshotPath} />;

    case 'error':
      return (
        <ErrorState
          error={state.error}
          onRetry={handleRetry}
          onDismiss={() => window.auriAPI.closeOverlay()}
        />
      );

    case 'ready':
    case 'executing':
      return (
        <TamboRenderer
          componentName={state.component}
          props={state.props}
          onAction={handleAction}
        />
      );

    case 'success':
      return (
        <SuccessState
          onDismiss={() => window.auriAPI.closeOverlay()}
        />
      );

    default:
      return null;
  }
}
```

---

## Creating New Components

### Step 1: Create the Component

```tsx
// src/renderer/components/domain/NewComponent.tsx
import React, { useState } from 'react';
import { ActionBar } from '../ActionBar';

interface NewComponentProps {
  // Props defined in schema
  field1: string;
  field2?: number;
  onAction: (actionId: string, payload?: unknown) => void;
}

export function NewComponent({ field1, field2, onAction }: NewComponentProps) {
  const [editedField1, setEditedField1] = useState(field1);

  const actions = [
    { id: 'confirm', label: 'Confirm', type: 'primary' as const },
    { id: 'dismiss', label: 'Cancel', type: 'secondary' as const },
  ];

  const handleAction = (actionId: string) => {
    if (actionId === 'confirm') {
      onAction('new:create', { field1: editedField1, field2 });
    } else if (actionId === 'dismiss') {
      onAction('overlay:close');
    }
  };

  return (
    <div className="new-component">
      <header className="component-header">
        <span className="icon">🆕</span>
        <h2>New Content Type</h2>
      </header>

      <div className="component-body">
        <div className="field">
          <label>Field 1</label>
          <input
            value={editedField1}
            onChange={e => setEditedField1(e.target.value)}
          />
        </div>

        {field2 && (
          <div className="field">
            <label>Field 2</label>
            <span>{field2}</span>
          </div>
        )}
      </div>

      <ActionBar actions={actions} onAction={handleAction} />
    </div>
  );
}
```

### Step 2: Define the Schema

```typescript
// In registry.ts
import { NewComponent } from '../components/domain/NewComponent';

const newComponentSchema = z.object({
  field1: z.string().describe('Description of field 1'),
  field2: z.number().optional().describe('Optional numeric field'),
});
```

### Step 3: Register the Component

```typescript
// In registry.ts
registry.register('NewComponent', {
  component: NewComponent,
  description: `
    Brief description of what this component does and when
    the LLM should select it.
  `,
  schema: newComponentSchema,
  examples: [
    {
      props: {
        field1: 'Example value',
        field2: 42,
      },
    },
  ],
});
```

### Step 4: Update LLM Prompt

The LLM needs to know about new components. Update the prompt in `services/llm.ts`:

```typescript
const CLASSIFICATION_TYPES = `
- event: Concert flyer, event poster, invitation
- checklist: Todo list, shopping list, task list
- receipt: Store receipt, invoice, bill
- note: Study notes, educational content
- newtype: Description of new type        // ADD NEW TYPE
- unknown: Anything else
`;

const COMPONENTS = `
- EventToCalendar: For event content
- ChecklistToTasks: For checklist content
- ReceiptToExpense: For receipt content
- NoteToFlashcards: For study notes
- NewComponent: For new content type      // ADD NEW COMPONENT
- GenericContent: Fallback
`;
```

---

## Best Practices

### Schema Design

1. **Use descriptive field names**: Make intent clear
2. **Add descriptions**: Help LLM understand each field
3. **Set sensible defaults**: Use `.default()` for optional fields
4. **Validate thoroughly**: Use Zod refinements for complex validation

```typescript
schema: z.object({
  email: z.string().email().describe('Contact email address'),
  amount: z.number().positive().describe('Positive monetary amount'),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
}).refine(data => data.amount < 10000, {
  message: 'Amount seems unusually high - please verify',
})
```

### Component Design

1. **Inline editing**: All LLM-extracted fields should be editable
2. **Clear actions**: Primary action should be obvious
3. **Error handling**: Show validation errors inline
4. **Loading states**: Disable actions during execution

### LLM Integration

1. **Provide examples**: Include example props in registration
2. **Clear descriptions**: Help LLM select correct component
3. **Handle ambiguity**: Use GenericContent for uncertain cases
4. **Confidence thresholds**: Consider showing manual selection below threshold

---

## Debugging

### Debug Mode

```tsx
// Enable debug mode in development
<TamboProvider
  registry={registry}
  debug={process.env.NODE_ENV === 'development'}
>
  {children}
</TamboProvider>
```

### Logging

```typescript
// Log LLM responses for debugging
const result = await window.auriAPI.analyzeScreenshot(path);
console.log('LLM Response:', JSON.stringify(result, null, 2));
console.log('Selected component:', result.data.component);
console.log('Props:', result.data.props);
```

### Schema Validation Testing

```typescript
// Test schema validation
import { registry } from './registry';

function testSchema(componentName: string, props: unknown) {
  const registration = registry.get(componentName);
  const result = registration.schema.safeParse(props);

  if (!result.success) {
    console.error('Validation errors:', result.error.issues);
  } else {
    console.log('Valid props:', result.data);
  }
}
```

---

## Future Enhancements

### Dynamic Component Loading

```typescript
// Load components dynamically for plugins
registry.registerDynamic('PluginComponent', async () => {
  const module = await import('./plugins/PluginComponent');
  return {
    component: module.default,
    schema: module.schema,
  };
});
```

### Component Composition

```typescript
// Compose components for complex UIs
registry.register('ComposedComponent', {
  component: ({ items }) => (
    <div>
      {items.map((item, i) => (
        <TamboRenderer key={i} componentName={item.type} props={item.props} />
      ))}
    </div>
  ),
  schema: z.object({
    items: z.array(z.object({
      type: z.string(),
      props: z.record(z.unknown()),
    })),
  }),
});
```

### AI-Assisted Props

```typescript
// Let Tambo suggest prop completions
const suggestions = await registry.suggestProps('EventToCalendar', {
  title: 'Jazz Night',
  // Tambo suggests: date, time, location based on context
});
```
