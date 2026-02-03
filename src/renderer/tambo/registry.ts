import { z } from 'zod';
import type { ComponentType } from 'react';

// Import domain components
import { EventToCalendar } from '../components/domain/EventToCalendar';
import { ChecklistToTasks } from '../components/domain/ChecklistToTasks';
import { ReceiptToExpense } from '../components/domain/ReceiptToExpense';
import { NoteToFlashcards } from '../components/domain/NoteToFlashcards';
import { GenericContent } from '../components/domain/GenericContent';

/**
 * Tambo-style component registration
 * Compatible with @tambo-ai/react TamboComponent type
 */
export interface TamboComponent<T extends z.ZodType = z.ZodType> {
  name: string;
  description: string;
  component: ComponentType<z.infer<T> & { onAction: (actionId: string, payload?: unknown) => void }>;
  propsSchema: T;
}

// Component schemas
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
 * Registered Tambo components for Auri
 * These map to LLM classification types
 */
export const components: TamboComponent[] = [
  {
    name: 'EventToCalendar',
    description: 'Renders event information extracted from screenshots of flyers, posters, or invitations. Provides calendar integration.',
    component: EventToCalendar as ComponentType<any>,
    propsSchema: eventSchema,
  },
  {
    name: 'ChecklistToTasks',
    description: 'Converts handwritten or printed checklists into structured task items with completion tracking.',
    component: ChecklistToTasks as ComponentType<any>,
    propsSchema: checklistSchema,
  },
  {
    name: 'ReceiptToExpense',
    description: 'Extracts merchant, amount, date, and line items from receipt screenshots for expense tracking.',
    component: ReceiptToExpense as ComponentType<any>,
    propsSchema: receiptSchema,
  },
  {
    name: 'NoteToFlashcards',
    description: 'Generates flashcards from study notes, diagrams, or educational content.',
    component: NoteToFlashcards as ComponentType<any>,
    propsSchema: flashcardsSchema,
  },
  {
    name: 'GenericContent',
    description: 'Fallback component for screenshots that do not match specific categories. Displays extracted text and offers generic actions.',
    component: GenericContent as ComponentType<any>,
    propsSchema: genericSchema,
  },
];

/**
 * Component registry class for lookup and validation
 */
class ComponentRegistry {
  private componentMap = new Map<string, TamboComponent>();

  constructor(componentList: TamboComponent[]) {
    componentList.forEach(comp => {
      this.componentMap.set(comp.name, comp);
    });
  }

  /**
   * Get component by name
   */
  get(name: string): TamboComponent | undefined {
    return this.componentMap.get(name);
  }

  /**
   * Check if component exists
   */
  has(name: string): boolean {
    return this.componentMap.has(name);
  }

  /**
   * Validate props against component schema
   */
  validateProps(name: string, props: unknown): { success: true; data: unknown } | { success: false; errors: z.ZodIssue[] } {
    const comp = this.componentMap.get(name);
    if (!comp) {
      return {
        success: false,
        errors: [{ code: 'custom', message: `Component ${name} not found`, path: [] }]
      };
    }

    const result = comp.propsSchema.safeParse(props);
    if (result.success) {
      return { success: true, data: result.data };
    }
    return { success: false, errors: result.error.issues };
  }

  /**
   * Get all component names
   */
  getNames(): string[] {
    return Array.from(this.componentMap.keys());
  }
}

// Export singleton registry
export const registry = new ComponentRegistry(components);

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
