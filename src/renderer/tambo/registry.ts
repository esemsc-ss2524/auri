import { z } from 'zod';
import type { TamboComponent } from '@tambo-ai/react';
import { withInteractable } from '@tambo-ai/react';

// Import domain components
import { EventToCalendar } from '../components/domain/EventToCalendar';
import { ChecklistToTasks } from '../components/domain/ChecklistToTasks';
import { ReceiptToExpense } from '../components/domain/ReceiptToExpense';
import { NoteToFlashcards } from '../components/domain/NoteToFlashcards';
import { GenericContent } from '../components/domain/GenericContent';
import { JourneyPlanner } from '../components/domain/JourneyPlanner';

// Import composable primitives for generative UI
import { SmartForm } from '../components/domain/SmartForm';
import { SmartList } from '../components/domain/SmartList';
import { EmailDraft } from '../components/domain/EmailDraft';
import { WorkflowCard } from '../components/domain/WorkflowCard';

// Component schemas using Zod
export const eventSchema = z.object({
  title: z.string().describe('Event title or name'),
  date: z.string().optional().describe('Event date in readable format'),
  time: z.string().optional().describe('Event time'),
  location: z.string().optional().describe('Event venue or address'),
  description: z.string().optional().describe('Additional event details'),
  organizer: z.string().optional().describe('Event organizer'),
  url: z.string().optional().describe('Event URL'),
});

export const checklistSchema = z.object({
  title: z.string().optional().describe('List title'),
  items: z.array(z.object({
    text: z.string().describe('Task description'),
    completed: z.boolean().default(false).describe('Whether task is done'),
    priority: z.enum(['low', 'medium', 'high']).optional(),
  })).describe('List of task items'),
  dueDate: z.string().optional().describe('Overall due date'),
});

export const receiptSchema = z.object({
  merchant: z.string().describe('Store or vendor name'),
  total: z.number().describe('Total amount'),
  currency: z.string().default('USD').describe('Currency code'),
  date: z.string().optional().describe('Transaction date'),
  items: z.array(z.object({
    name: z.string(),
    price: z.number(),
    quantity: z.number().default(1),
  })).optional().describe('Line items'),
  category: z.enum(['food', 'transport', 'shopping', 'entertainment', 'utilities', 'health', 'other']).optional(),
  paymentMethod: z.string().optional(),
});

export const flashcardsSchema = z.object({
  topic: z.string().optional().describe('Subject or topic'),
  cards: z.array(z.object({
    front: z.string().describe('Question or prompt'),
    back: z.string().describe('Answer'),
    tags: z.array(z.string()).optional(),
  })).describe('Generated flashcards'),
  source: z.string().optional().describe('Source reference'),
});

export const genericSchema = z.object({
  extractedText: z.string().optional().describe('Text extracted from image'),
  summary: z.string().optional().describe('Content summary'),
  suggestedActions: z.array(z.string()).optional(),
});

export const journeySchema = z.object({
  destination: z.string().describe('Destination address or place name'),
  destinationCoords: z.object({
    lat: z.number(),
    lng: z.number(),
  }).optional().describe('Optional coordinates for destination'),
  eventTitle: z.string().optional().describe('Optional event title'),
  eventDate: z.string().optional().describe('Optional event date'),
  eventTime: z.string().optional().describe('Optional event time'),
});

// Schemas for composable primitives (used in generative UI)
export const smartFormSchema = z.object({
  title: z.string().describe('Form title'),
  description: z.string().optional().describe('Form description or instructions'),
  fields: z.array(z.object({
    id: z.string().describe('Unique field identifier'),
    label: z.string().describe('Field label'),
    type: z.enum(['text', 'email', 'number', 'date', 'time', 'textarea', 'select']).describe('Field input type'),
    placeholder: z.string().optional().describe('Placeholder text'),
    required: z.boolean().optional().describe('Whether field is required'),
    options: z.array(z.string()).optional().describe('Options for select fields'),
    defaultValue: z.string().optional().describe('Default value'),
  })).describe('Form fields'),
  submitLabel: z.string().optional().describe('Submit button label'),
  actionType: z.string().optional().describe('Action to execute on submit'),
});

export const smartListSchema = z.object({
  title: z.string().describe('List title'),
  description: z.string().optional().describe('Optional list description'),
  items: z.array(z.object({
    id: z.string().describe('Unique item identifier'),
    primary: z.string().describe('Primary text'),
    secondary: z.string().optional().describe('Secondary text'),
    icon: z.string().optional().describe('Optional icon (single character or short string)'),
    selected: z.boolean().optional().describe('Whether this item is selected'),
    metadata: z.array(z.object({
      key: z.string().describe('Metadata key'),
      value: z.string().describe('Metadata value'),
    })).optional().describe('Optional metadata as key/value pairs'),
  })).describe('List items'),
  selectionMode: z.enum(['none', 'single', 'multi']).optional().describe('Selection mode'),
  editable: z.boolean().optional().describe('Whether items can be edited'),
  allowAdd: z.boolean().optional().describe('Whether user can add new items'),
  actions: z.array(z.object({
    id: z.string(),
    label: z.string(),
    icon: z.string().optional(),
  })).optional().describe('Available actions'),
});

export const emailDraftSchema = z.object({
  to: z.array(z.string()).optional().describe('Recipient email addresses'),
  cc: z.array(z.string()).optional().describe('CC recipients'),
  subject: z.string().optional().describe('Email subject'),
  body: z.string().optional().describe('Email body content'),
});

export const workflowCardSchema = z.object({
  title: z.string().describe('Workflow title'),
  description: z.string().optional().describe('Workflow description'),
  steps: z.array(z.object({
    id: z.string().describe('Step identifier'),
    title: z.string().describe('Step title'),
    description: z.string().optional().describe('Step description'),
    status: z.enum(['pending', 'current', 'completed', 'skipped']).describe('Step status'),
    action: z.object({
      type: z.string(),
      payload: z.array(z.object({
        key: z.string(),
        value: z.string(),
      })).optional(),
    }).optional().describe('Action to execute for this step'),
  })).describe('Workflow steps'),
  interactive: z.boolean().optional().describe('Whether steps are clickable'),
});

/**
 * Create interactable versions of domain components
 * These can be pre-placed in UI and updated via conversation
 */
export const InteractableEvent = withInteractable(EventToCalendar, {
  componentName: 'EventToCalendar',
  description: 'An event component showing title, date, time, location. User can ask to change the date, time, location, or other details through conversation.',
  propsSchema: eventSchema,
  stateSchema: z.object({
    title: z.string(),
    date: z.string(),
    time: z.string(),
    location: z.string(),
    description: z.string(),
  }),
});

export const InteractableChecklist = withInteractable(ChecklistToTasks, {
  componentName: 'ChecklistToTasks',
  description: 'A checklist/task list component. User can ask to add, remove, complete items, or change the title through conversation.',
  propsSchema: checklistSchema,
  stateSchema: z.object({
    title: z.string(),
    items: z.array(z.object({
      text: z.string(),
      completed: z.boolean(),
    })),
    dueDate: z.string(),
  }),
});

export const InteractableReceipt = withInteractable(ReceiptToExpense, {
  componentName: 'ReceiptToExpense',
  description: 'A receipt/expense component showing merchant, total, date, category. User can ask to change the amount, category, or date through conversation.',
  propsSchema: receiptSchema,
  stateSchema: z.object({
    merchant: z.string(),
    total: z.string(),
    currency: z.string(),
    date: z.string(),
    category: z.string(),
  }),
});

export const InteractableFlashcards = withInteractable(NoteToFlashcards, {
  componentName: 'NoteToFlashcards',
  description: 'A flashcards component for studying. User can ask to add, edit, or remove cards through conversation.',
  propsSchema: flashcardsSchema,
  stateSchema: z.object({
    topic: z.string(),
    cards: z.array(z.object({
      front: z.string(),
      back: z.string(),
    })),
  }),
});

export const InteractableGeneric = withInteractable(GenericContent, {
  componentName: 'GenericContent',
  description: 'Generic content display for unclassified screenshots. Shows extracted text and summary.',
  propsSchema: genericSchema,
  stateSchema: z.object({
    extractedText: z.string(),
    summary: z.string(),
    selectedAction: z.string(),
  }),
});

/**
 * Tambo components for Auri
 * These are registered with TamboProvider for dynamic rendering
 */
export const tamboComponents: TamboComponent[] = [
  {
    name: 'EventToCalendar',
    description: 'Renders event information extracted from screenshots of flyers, posters, or invitations. Provides calendar integration. Use when the user has a screenshot of an event, concert, meeting, or invitation. Can update title, date, time, location, description.',
    component: EventToCalendar,
    propsSchema: eventSchema,
  },
  {
    name: 'ChecklistToTasks',
    description: 'Converts handwritten or printed checklists into structured task items with completion tracking. Use when the user has a screenshot of a todo list, shopping list, or checklist. Can add, remove, or update items.',
    component: ChecklistToTasks,
    propsSchema: checklistSchema,
  },
  {
    name: 'ReceiptToExpense',
    description: 'Extracts merchant, amount, date, and line items from receipt screenshots for expense tracking. Use when the user has a screenshot of a receipt, invoice, or bill. Can update merchant, total, date, category.',
    component: ReceiptToExpense,
    propsSchema: receiptSchema,
  },
  {
    name: 'NoteToFlashcards',
    description: 'Generates flashcards from study notes, diagrams, or educational content. Use when the user has a screenshot of study materials, lecture notes, or educational content. Can add, edit, or remove cards.',
    component: NoteToFlashcards,
    propsSchema: flashcardsSchema,
  },
  {
    name: 'JourneyPlanner',
    description: 'Plans a journey to a destination, with travel mode selection and travel-time-to-calendar support. Use when the user asks for directions, to plan a trip, or to figure out how to get somewhere.',
    component: JourneyPlanner,
    propsSchema: journeySchema,
  },
  {
    name: 'GenericContent',
    description: 'Fallback component for screenshots that do not match specific categories. Displays extracted text and offers generic actions like copy, search, or save.',
    component: GenericContent,
    propsSchema: genericSchema,
  },
  // Composable primitives for generative UI
  {
    name: 'SmartForm',
    description: 'A dynamic form component for collecting user input. Supports various field types (text, email, number, date, time, textarea, select). Use when you need to collect structured data from the user, such as contact details, booking information, or any multi-field input.',
    component: SmartForm,
    propsSchema: smartFormSchema,
  },
  {
    name: 'SmartList',
    description: 'An interactive list component with selection, editing, and action capabilities. Use for displaying contacts, items to choose from, search results, or any collection where the user needs to select, edit, or act on items.',
    component: SmartList,
    propsSchema: smartListSchema,
  },
  {
    name: 'EmailDraft',
    description: 'An email composition component for drafting and sending emails. Pre-populates to, cc, subject, and body fields. Use when the user wants to compose, reply to, or forward an email.',
    component: EmailDraft,
    propsSchema: emailDraftSchema,
  },
  {
    name: 'WorkflowCard',
    description: 'A multi-step workflow display showing progress through a sequence of steps. Each step can have an associated action. Use for guiding users through multi-step processes like booking, registration, or any sequential task.',
    component: WorkflowCard,
    propsSchema: workflowCardSchema,
  },
];

/**
 * Map classification type to component name
 */
export function getComponentForType(classificationType: string): string {
  const typeToComponent: Record<string, string> = {
    event: 'EventToCalendar',
    checklist: 'ChecklistToTasks',
    receipt: 'ReceiptToExpense',
    note: 'NoteToFlashcards',
    unknown: 'GenericContent',
  };
  return typeToComponent[classificationType] || 'GenericContent';
}

/**
 * Get the interactable component for a classification type
 */
export function getInteractableForType(classificationType: string) {
  const typeToInteractable: Record<string, typeof InteractableEvent | typeof InteractableChecklist | typeof InteractableReceipt | typeof InteractableFlashcards | typeof InteractableGeneric> = {
    event: InteractableEvent,
    checklist: InteractableChecklist,
    receipt: InteractableReceipt,
    note: InteractableFlashcards,
    unknown: InteractableGeneric,
  };
  return typeToInteractable[classificationType] || InteractableGeneric;
}
