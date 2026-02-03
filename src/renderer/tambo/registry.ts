import { z } from 'zod';
import type { TamboComponent } from '@tambo-ai/react';

// Import domain components
import { EventToCalendar } from '../components/domain/EventToCalendar';
import { ChecklistToTasks } from '../components/domain/ChecklistToTasks';
import { ReceiptToExpense } from '../components/domain/ReceiptToExpense';
import { NoteToFlashcards } from '../components/domain/NoteToFlashcards';
import { GenericContent } from '../components/domain/GenericContent';

// Component schemas using Zod
const eventSchema = z.object({
  title: z.string().describe('Event title or name'),
  date: z.string().optional().describe('Event date'),
  time: z.string().optional().describe('Event time'),
  location: z.string().optional().describe('Event venue or address'),
  description: z.string().optional().describe('Additional event details'),
  organizer: z.string().optional().describe('Event organizer'),
  url: z.string().optional().describe('Event URL'),
});

const checklistSchema = z.object({
  title: z.string().optional().describe('List title'),
  items: z.array(z.object({
    text: z.string().describe('Task description'),
    completed: z.boolean().default(false).describe('Whether task is done'),
    priority: z.enum(['low', 'medium', 'high']).optional(),
  })).describe('List of task items'),
  dueDate: z.string().optional().describe('Overall due date'),
});

const receiptSchema = z.object({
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

const flashcardsSchema = z.object({
  topic: z.string().optional().describe('Subject or topic'),
  cards: z.array(z.object({
    front: z.string().describe('Question or prompt'),
    back: z.string().describe('Answer'),
    tags: z.array(z.string()).optional(),
  })).describe('Generated flashcards'),
  source: z.string().optional().describe('Source reference'),
});

const genericSchema = z.object({
  extractedText: z.string().optional().describe('Text extracted from image'),
  summary: z.string().optional().describe('Content summary'),
  suggestedActions: z.array(z.string()).optional(),
});

/**
 * Tambo components for Auri
 * These are registered with TamboProvider for dynamic rendering
 */
export const tamboComponents: TamboComponent[] = [
  {
    name: 'EventToCalendar',
    description: 'Renders event information extracted from screenshots of flyers, posters, or invitations. Provides calendar integration. Use when the user has a screenshot of an event, concert, meeting, or invitation.',
    component: EventToCalendar,
    propsSchema: eventSchema,
  },
  {
    name: 'ChecklistToTasks',
    description: 'Converts handwritten or printed checklists into structured task items with completion tracking. Use when the user has a screenshot of a todo list, shopping list, or checklist.',
    component: ChecklistToTasks,
    propsSchema: checklistSchema,
  },
  {
    name: 'ReceiptToExpense',
    description: 'Extracts merchant, amount, date, and line items from receipt screenshots for expense tracking. Use when the user has a screenshot of a receipt, invoice, or bill.',
    component: ReceiptToExpense,
    propsSchema: receiptSchema,
  },
  {
    name: 'NoteToFlashcards',
    description: 'Generates flashcards from study notes, diagrams, or educational content. Use when the user has a screenshot of study materials, lecture notes, or educational content.',
    component: NoteToFlashcards,
    propsSchema: flashcardsSchema,
  },
  {
    name: 'GenericContent',
    description: 'Fallback component for screenshots that do not match specific categories. Displays extracted text and offers generic actions like copy, search, or save.',
    component: GenericContent,
    propsSchema: genericSchema,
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
