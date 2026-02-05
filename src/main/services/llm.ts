import { GoogleGenerativeAI, type GenerativeModel } from '@google/generative-ai';
import fs from 'fs/promises';
import path from 'path';
import { z } from 'zod';
import type { NextStep, ActionNextStep, UINextStep } from '../../shared/types';
import {
  CAPABILITY_MANIFEST,
  ALLOWED_ACTION_TYPES,
  ALLOWED_UI_TYPES,
} from '../../shared/capabilities';

/**
 * Classification types for screenshots
 */
export type ClassificationType = 'event' | 'checklist' | 'receipt' | 'note' | 'unknown';

/**
 * Component names that Tambo will render
 */
export type ComponentType =
  | 'EventToCalendar'
  | 'ChecklistToTasks'
  | 'ReceiptToExpense'
  | 'NoteToFlashcards'
  | 'GenericContent'
  // New composable primitives
  | 'SmartForm'
  | 'SmartList'
  | 'EmailDraft'
  | 'WorkflowCard';

/**
 * Suggested action for the UI
 */
export interface SuggestedAction {
  id: string;
  label: string;
  type: 'primary' | 'secondary';
}

/**
 * Result from LLM analysis
 */
export interface AnalysisResult {
  classification: {
    type: ClassificationType;
    confidence: number;
  };
  component: ComponentType;
  props: Record<string, unknown>;
  suggestedActions: SuggestedAction[];
  rawText?: string;
  /** Natural language message describing the analysis - used as initial Tambo message */
  message: string;
  /** Next steps the user can take */
  nextSteps?: NextStep[];
}

/**
 * LLM Service using Gemini 2.5 Flash Lite for screenshot analysis
 */
export class LLMService {
  private genAI: GoogleGenerativeAI;
  private modelName: string;

  constructor(apiKey: string, modelName = 'gemini-2.5-flash-lite') {
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.modelName = modelName;
  }

  /**
   * Analyze a screenshot and return classification + extracted data
   * Two-layer approach:
   * 1. Understanding layer: Extract data from screenshot (low temp, stable)
   * 2. Planning layer: Suggest next steps based on capabilities (more creative)
   */
  async analyze(imagePath: string): Promise<AnalysisResult> {
    // Read and encode the image
    const imageBuffer = await fs.readFile(imagePath);
    const base64Image = imageBuffer.toString('base64');

    // Detect mime type from extension
    const ext = path.extname(imagePath).toLowerCase();
    const mimeType = this.getMimeType(ext);

    // Get the model
    const model = this.genAI.getGenerativeModel({ model: this.modelName });

    console.log(`Analyzing screenshot with Gemini: ${imagePath}`);

    try {
      // LAYER 1: Understanding - Extract data from screenshot
      const understandingPrompt = this.buildPrompt();
      const understandingResult = await model.generateContent({
        contents: [{
          role: 'user',
          parts: [
            { text: understandingPrompt },
            {
              inlineData: {
                mimeType,
                data: base64Image,
              },
            },
          ],
        }],
        generationConfig: {
          maxOutputTokens: 2000,
          temperature: 0.1, // Low temperature for consistent extraction
        },
      });

      const understandingText = understandingResult.response.text();
      console.log('Layer 1 (Understanding) response:', understandingText);

      // Parse the understanding response
      const parsed = this.parseResponse(understandingText);

      // LAYER 2: Planning - Suggest next steps based on extracted data
      const nextSteps = await this.planNextSteps(model, parsed);
      parsed.nextSteps = nextSteps;

      return parsed;

    } catch (error) {
      console.error('Gemini analysis error:', error);

      // Return a fallback response
      return {
        classification: {
          type: 'unknown',
          confidence: 0,
        },
        component: 'GenericContent',
        props: {
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        suggestedActions: [
          { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
        ],
        message: "I had trouble analyzing this screenshot. Please try again or take a clearer photo.",
        nextSteps: [
          {
            id: 'action:dismiss:Dismiss',
            kind: 'action',
            actionType: 'dismiss',
            label: 'Dismiss',
            payload: {},
            primary: false,
          },
        ],
      };
    }
  }

  /**
   * LAYER 2: Plan next steps based on extracted data and capabilities
   */
  private async planNextSteps(model: GenerativeModel, analysis: AnalysisResult): Promise<NextStep[]> {
    const planningPrompt = `Based on the following extracted data, suggest 2-4 helpful next steps the user might want to take.

EXTRACTED DATA:
Type: ${analysis.classification.type}
Component: ${analysis.component}
Props: ${JSON.stringify(analysis.props, null, 2)}
Message: ${analysis.message}

AVAILABLE CAPABILITIES:

Actions (run immediately, no new UI):
${CAPABILITY_MANIFEST.actions.map(a => `- ${a.type}: ${a.description}`).join('\n')}

Predefined UIs (specialized windows):
${CAPABILITY_MANIFEST.predefinedUIs.map(u => `- ${u.type}: ${u.description}`).join('\n')}

Generative UI (AI composes the interface from primitives):
- generative: ${CAPABILITY_MANIFEST.generativeUI.description}
  Available components: ${CAPABILITY_MANIFEST.generativeUI.components.join(', ')}

RULES:
1. For events/content with a physical location: ALWAYS include "journey-planner" UI step
2. For content that could be shared/emailed: include "generative" UI step with task description
3. Include the most relevant action as the primary step
4. Be creative with "generative" UI - describe the task and Tambo will compose the UI

Respond with ONLY valid JSON array (no markdown):
[
  {
    "kind": "action",
    "actionType": "calendar:create",
    "label": "Add to Calendar",
    "payload": { /* relevant data from props */ },
    "primary": true
  },
  {
    "kind": "ui",
    "uiType": "journey-planner",
    "label": "Plan Journey",
    "data": { "destination": "location from props", "eventTitle": "...", "eventTime": "..." },
    "primary": false
  },
  {
    "kind": "ui",
    "uiType": "generative",
    "label": "Share with Friends",
    "data": { "task": "Create a shareable summary and let user pick contacts to share with", "context": { /* relevant props */ } },
    "primary": false
  }
]`;

    try {
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: planningPrompt }] }],
        generationConfig: {
          maxOutputTokens: 1000,
          temperature: 0.4, // Slightly higher temp for creative suggestions
        },
      });

      const text = result.response.text();
      console.log('Layer 2 (Planning) response:', text);

      // Parse and validate next steps
      return this.parseNextSteps(text, analysis);
    } catch (error) {
      console.error('Planning layer error:', error);
      // Return default next steps based on classification
      return this.getDefaultNextSteps(analysis);
    }
  }

  /**
   * Parse next steps from LLM response
   */
  private parseNextSteps(text: string, analysis: AnalysisResult): NextStep[] {
    const jsonStr = this.stripCodeFences(text);
    const maxResponseChars = 20_000;
    if (jsonStr.length > maxResponseChars) {
      console.warn('Planning response exceeded size limit, falling back to defaults');
      return this.getDefaultNextSteps(analysis);
    }

    const rawActionStepSchema = z
      .object({
        kind: z.literal('action'),
        actionType: z.string(),
        label: z.string().optional(),
        payload: z.unknown().optional(),
        primary: z.boolean().optional(),
      })
      .passthrough();

    const rawUiStepSchema = z
      .object({
        kind: z.literal('ui'),
        uiType: z.string(),
        label: z.string().optional(),
        data: z.unknown().optional(),
        primary: z.boolean().optional(),
      })
      .passthrough();

    const maxSteps = 4;
    const maxLabelLength = 80;
    const maxJsonChars = 8_000;

    const steps: NextStep[] = [];

    try {
      const parsed = JSON.parse(jsonStr);
      if (!Array.isArray(parsed)) {
        throw new Error('Expected array');
      }

      for (const raw of parsed) {
        if (steps.length >= maxSteps) break;

        const action = rawActionStepSchema.safeParse(raw);
        if (action.success) {
          const actionType = action.data.actionType.trim();
          if (!ALLOWED_ACTION_TYPES.has(actionType as any)) continue;

          const label = this.capString(
            (action.data.label || this.defaultActionLabel(actionType)).trim(),
            maxLabelLength
          );

          steps.push({
            id: this.actionStepId(actionType, label),
            kind: 'action',
            actionType: actionType as ActionNextStep['actionType'],
            label,
            payload: this.capJsonObject(action.data.payload, maxJsonChars),
            primary: action.data.primary === true,
          });
          continue;
        }

        const ui = rawUiStepSchema.safeParse(raw);
        if (ui.success) {
          const uiType = ui.data.uiType.trim();
          if (!ALLOWED_UI_TYPES.has(uiType as any)) continue;

          const label = this.capString(
            (ui.data.label || this.defaultUiLabel(uiType)).trim(),
            maxLabelLength
          );

          steps.push({
            id: this.uiStepId(uiType, label),
            kind: 'ui',
            uiType: uiType as UINextStep['uiType'],
            label,
            data: this.capJsonObject(ui.data.data, maxJsonChars),
            primary: ui.data.primary === true,
          });
        }
      }
    } catch (error) {
      console.error('Failed to parse next steps:', error);
      return this.getDefaultNextSteps(analysis);
    }

    this.ensureCriticalNextSteps(steps, analysis);
    this.ensureDismissNextStep(steps);

    return steps.slice(0, maxSteps);
  }

  /**
   * Get default next steps based on classification
   */
  private getDefaultNextSteps(analysis: AnalysisResult): NextStep[] {
    const steps: NextStep[] = [];
    const props = analysis.props;

    switch (analysis.classification.type) {
      case 'event':
        steps.push({
          id: 'action:calendar:create:Add to Calendar',
          kind: 'action',
          actionType: 'calendar:create',
          label: 'Add to Calendar',
          payload: this.calendarPayload(props),
          primary: true,
        });
        // If event has location, add journey planning
        if (typeof props.location === 'string' && props.location.trim()) {
          steps.push({
            id: 'ui:journey-planner:Plan Journey',
            kind: 'ui',
            uiType: 'journey-planner',
            label: 'Plan Journey',
            data: {
              destination: props.location,
              eventTitle: typeof props.title === 'string' ? props.title : undefined,
              eventDate: typeof props.date === 'string' ? props.date : undefined,
              eventTime: typeof props.time === 'string' ? props.time : undefined,
            },
          });
        }
        // Add share option via generative UI
        steps.push({
          id: 'ui:generative:Share Event',
          kind: 'ui',
          uiType: 'generative',
          label: 'Share Event',
          data: {
            task: 'Help the user share this event with friends or contacts',
            context: this.calendarPayload(props),
          },
        });
        break;

      case 'checklist':
        steps.push({
          id: 'action:tasks:create:Create Tasks',
          kind: 'action',
          actionType: 'tasks:create',
          label: 'Create Tasks',
          payload: this.tasksPayload(props),
          primary: true,
        });
        break;

      case 'receipt':
        steps.push({
          id: 'action:expense:log:Log Expense',
          kind: 'action',
          actionType: 'expense:log',
          label: 'Log Expense',
          payload: this.expensePayload(props),
          primary: true,
        });
        // Add expense report option
        steps.push({
          id: 'ui:generative:Create Expense Report',
          kind: 'ui',
          uiType: 'generative',
          label: 'Create Expense Report',
          data: {
            task: 'Help create an expense report including this receipt',
            context: this.expensePayload(props),
          },
        });
        break;

      case 'note':
        steps.push({
          id: 'action:flashcards:export:Export Flashcards',
          kind: 'action',
          actionType: 'flashcards:export',
          label: 'Export Flashcards',
          payload: this.flashcardsPayload(props),
          primary: true,
        });
        break;

      default:
        steps.push({
          id: 'action:copy:Copy Text',
          kind: 'action',
          actionType: 'copy',
          label: 'Copy Text',
          payload: {
            text: this.capString(typeof props.extractedText === 'string' ? props.extractedText : '', 4_000),
          },
          primary: true,
        });
    }

    // Always add dismiss
    steps.push({
      id: 'action:dismiss:Dismiss',
      kind: 'action',
      actionType: 'dismiss',
      label: 'Dismiss',
      payload: {},
    });

    return steps;
  }

  private stripCodeFences(text: string): string {
    let jsonStr = text.trim();
    if (jsonStr.startsWith('```json')) {
      jsonStr = jsonStr.slice(7);
    } else if (jsonStr.startsWith('```')) {
      jsonStr = jsonStr.slice(3);
    }
    if (jsonStr.endsWith('```')) {
      jsonStr = jsonStr.slice(0, -3);
    }
    return jsonStr.trim();
  }

  private capString(value: string, maxLen: number): string {
    if (value.length <= maxLen) return value;
    return value.slice(0, maxLen);
  }

  private capJsonObject(value: unknown, maxChars: number): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    try {
      const serialized = JSON.stringify(value);
      if (serialized.length > maxChars) return {};
      return value as Record<string, unknown>;
    } catch {
      return {};
    }
  }

  private actionStepId(actionType: string, label: string): string {
    return `action:${actionType}:${label}`;
  }

  private uiStepId(uiType: string, label: string): string {
    return `ui:${uiType}:${label}`;
  }

  private defaultActionLabel(actionType: string): string {
    switch (actionType) {
      case 'calendar:create':
        return 'Add to Calendar';
      case 'tasks:create':
        return 'Create Tasks';
      case 'expense:log':
        return 'Log Expense';
      case 'flashcards:export':
        return 'Export Flashcards';
      case 'copy':
        return 'Copy Text';
      case 'search':
        return 'Search';
      case 'dismiss':
        return 'Dismiss';
      default:
        return 'Action';
    }
  }

  private defaultUiLabel(uiType: string): string {
    if (uiType === 'generative') return 'Open Task';
    if (uiType === 'journey-planner') return 'Plan Journey';
    return 'Open';
  }

  private ensureCriticalNextSteps(steps: NextStep[], analysis: AnalysisResult) {
    const location = (analysis.props as any)?.location;
    const hasLocation = typeof location === 'string' && location.trim().length > 0;
    if (!hasLocation) return;

    const hasJourney = steps.some(s => s.kind === 'ui' && s.uiType === 'journey-planner');
    if (hasJourney) return;

    const step: UINextStep = {
      id: 'ui:journey-planner:Plan Journey',
      kind: 'ui',
      uiType: 'journey-planner',
      label: 'Plan Journey',
      data: { destination: location },
      primary: false,
    };

    this.appendStepWithRoom(steps, step, 4);
  }

  private ensureDismissNextStep(steps: NextStep[]) {
    const hasDismiss = steps.some(s => s.kind === 'action' && s.actionType === 'dismiss');
    if (hasDismiss) return;

    const dismiss: ActionNextStep = {
      id: 'action:dismiss:Dismiss',
      kind: 'action',
      actionType: 'dismiss',
      label: 'Dismiss',
      payload: {},
      primary: false,
    };
    this.appendStepWithRoom(steps, dismiss, 4);
  }

  private appendStepWithRoom(steps: NextStep[], step: NextStep, max: number) {
    if (steps.some(s => s.id === step.id)) return;
    if (steps.length < max) {
      steps.push(step);
      return;
    }

    const dropIndex = [...steps]
      .reverse()
      .findIndex(s => !s.primary && !(s.kind === 'action' && s.actionType === 'dismiss'));

    if (dropIndex >= 0) {
      const idx = steps.length - 1 - dropIndex;
      steps.splice(idx, 1);
    } else {
      steps.pop();
    }

    steps.push(step);
  }

  private calendarPayload(props: Record<string, unknown>): Record<string, unknown> {
    return {
      title: typeof props.title === 'string' ? this.capString(props.title, 200) : undefined,
      date: typeof props.date === 'string' ? this.capString(props.date, 50) : undefined,
      time: typeof props.time === 'string' ? this.capString(props.time, 50) : undefined,
      location: typeof props.location === 'string' ? this.capString(props.location, 200) : undefined,
      description: typeof props.description === 'string' ? this.capString(props.description, 2_000) : undefined,
    };
  }

  private tasksPayload(props: Record<string, unknown>): Record<string, unknown> {
    const rawItems = Array.isArray(props.items) ? props.items : [];
    const items = rawItems
      .slice(0, 50)
      .map(i => {
        if (!i || typeof i !== 'object' || Array.isArray(i)) return null;
        const text = (i as any).text;
        const completed = (i as any).completed;
        if (typeof text !== 'string') return null;
        return {
          text: this.capString(text, 400),
          completed: completed === true,
        };
      })
      .filter(Boolean);

    return {
      title: typeof props.title === 'string' ? this.capString(props.title, 200) : undefined,
      items,
      dueDate: typeof props.dueDate === 'string' ? this.capString(props.dueDate, 50) : undefined,
    };
  }

  private expensePayload(props: Record<string, unknown>): Record<string, unknown> {
    return {
      merchant: typeof props.merchant === 'string' ? this.capString(props.merchant, 200) : undefined,
      total: typeof props.total === 'number' ? props.total : undefined,
      currency: typeof props.currency === 'string' ? this.capString(props.currency, 10) : undefined,
      date: typeof props.date === 'string' ? this.capString(props.date, 50) : undefined,
      category: typeof props.category === 'string' ? this.capString(props.category, 50) : undefined,
    };
  }

  private flashcardsPayload(props: Record<string, unknown>): Record<string, unknown> {
    const rawCards = Array.isArray(props.cards) ? props.cards : [];
    const cards = rawCards
      .slice(0, 50)
      .map(c => {
        if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
        const front = (c as any).front;
        const back = (c as any).back;
        if (typeof front !== 'string' || typeof back !== 'string') return null;
        return {
          front: this.capString(front, 1_000),
          back: this.capString(back, 2_000),
        };
      })
      .filter(Boolean);

    return {
      topic: typeof props.topic === 'string' ? this.capString(props.topic, 200) : undefined,
      cards,
      source: typeof props.source === 'string' ? this.capString(props.source, 200) : undefined,
    };
  }

  /**
   * Build the analysis prompt
   */
  private buildPrompt(): string {
    return `Analyze this screenshot and determine what type of content it contains.

CLASSIFICATION TYPES:
- event: Concert flyer, event poster, invitation, meeting notice, conference info, party invitation
- checklist: Todo list, shopping list, task list, checklist, bullet points of items to do
- receipt: Store receipt, invoice, bill, payment confirmation, order summary
- note: Study notes, educational content, diagrams, handwritten notes, lecture slides
- unknown: Anything that doesn't clearly fit the above categories

COMPONENTS (choose based on classification):
- EventToCalendar: For events - extract title, date, time, location, description
- ChecklistToTasks: For checklists - extract list title and individual items with completion status
- ReceiptToExpense: For receipts - extract merchant, total, date, currency, line items
- NoteToFlashcards: For study notes - extract topic and generate Q&A flashcards
- GenericContent: For unknown content - extract any visible text

EXTRACTION GUIDELINES:
- For events: Look for event name, date/time, venue/location, organizer
- For checklists: Extract each item, mark as completed if checked/crossed
- For receipts: Find store name, total amount, date, individual items if visible
- For notes: Identify the topic and create 2-5 flashcard Q&A pairs from the content

Respond with ONLY valid JSON in this exact format (no markdown, no explanation):
{
  "classification": {
    "type": "event|checklist|receipt|note|unknown",
    "confidence": 0.0-1.0
  },
  "component": "EventToCalendar|ChecklistToTasks|ReceiptToExpense|NoteToFlashcards|GenericContent",
  "props": {
    // Component-specific extracted data - see examples below
  },
  "suggestedActions": [
    { "id": "action_id", "label": "Display Label", "type": "primary|secondary" }
  ],
  "message": "A brief, friendly 1-2 sentence description of what you found. Example: 'I found an event! It looks like a jazz concert at Blue Note on February 15th.'"
}

PROPS EXAMPLES:

For EventToCalendar:
{
  "title": "Concert Name",
  "date": "2026-02-15",
  "time": "8:00 PM",
  "location": "Venue Name, City",
  "description": "Optional description"
}

For ChecklistToTasks:
{
  "title": "List Name",
  "items": [
    { "text": "Item 1", "completed": false },
    { "text": "Item 2", "completed": true }
  ]
}

For ReceiptToExpense:
{
  "merchant": "Store Name",
  "total": 42.99,
  "currency": "USD",
  "date": "2026-01-15",
  "items": [
    { "name": "Item 1", "price": 10.99 }
  ]
}

For NoteToFlashcards:
{
  "topic": "Subject Name",
  "cards": [
    { "front": "Question?", "back": "Answer" }
  ]
}

For GenericContent:
{
  "extractedText": "Any visible text from the image",
  "summary": "Brief description of what the image shows"
}`;
  }

  /**
   * Parse the LLM response into structured data
   */
  private parseResponse(text: string): AnalysisResult {
    // Try to extract JSON from the response
    let jsonStr = text.trim();

    // Remove markdown code blocks if present
    if (jsonStr.startsWith('```json')) {
      jsonStr = jsonStr.slice(7);
    } else if (jsonStr.startsWith('```')) {
      jsonStr = jsonStr.slice(3);
    }
    if (jsonStr.endsWith('```')) {
      jsonStr = jsonStr.slice(0, -3);
    }
    jsonStr = jsonStr.trim();

    try {
      const parsed = JSON.parse(jsonStr);
      const classificationType = this.validateClassificationType(parsed.classification?.type);

      // Validate and normalize the response
      return {
        classification: {
          type: classificationType,
          confidence: Math.max(0, Math.min(1, parsed.classification?.confidence ?? 0.5)),
        },
        component: this.validateComponentType(parsed.component),
        props: parsed.props ?? {},
        suggestedActions: this.normalizeActions(parsed.suggestedActions, classificationType),
        rawText: text,
        message: parsed.message || this.generateDefaultMessage(classificationType, parsed.props),
      };
    } catch (parseError) {
      console.error('Failed to parse LLM response:', parseError);
      console.log('Raw response:', text);

      // Return a fallback with the raw text
      return {
        classification: {
          type: 'unknown',
          confidence: 0.3,
        },
        component: 'GenericContent',
        props: {
          extractedText: text,
          parseError: true,
        },
        suggestedActions: [
          { id: 'copy', label: 'Copy Text', type: 'primary' },
          { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
        ],
        rawText: text,
        message: "I found some content in your screenshot. You can copy the text or let me know what you'd like to do with it.",
      };
    }
  }

  /**
   * Validate classification type
   */
  private validateClassificationType(type: string | undefined): ClassificationType {
    const validTypes: ClassificationType[] = ['event', 'checklist', 'receipt', 'note', 'unknown'];
    if (type && validTypes.includes(type as ClassificationType)) {
      return type as ClassificationType;
    }
    return 'unknown';
  }

  /**
   * Validate component type
   */
  private validateComponentType(component: string | undefined): ComponentType {
    const validComponents: ComponentType[] = [
      'EventToCalendar',
      'ChecklistToTasks',
      'ReceiptToExpense',
      'NoteToFlashcards',
      'GenericContent',
    ];
    if (component && validComponents.includes(component as ComponentType)) {
      return component as ComponentType;
    }
    return 'GenericContent';
  }

  /**
   * Normalize and add default actions if missing
   */
  private normalizeActions(actions: unknown, type: ClassificationType): SuggestedAction[] {
    if (Array.isArray(actions) && actions.length > 0) {
      return actions.map(a => ({
        id: a.id || 'action',
        label: a.label || 'Action',
        type: a.type === 'primary' ? 'primary' : 'secondary',
      }));
    }

    // Default actions based on classification type
    switch (type) {
      case 'event':
        return [
          { id: 'calendar:create', label: 'Add to Calendar', type: 'primary' },
          { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
        ];
      case 'checklist':
        return [
          { id: 'tasks:create', label: 'Create Tasks', type: 'primary' },
          { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
        ];
      case 'receipt':
        return [
          { id: 'expense:log', label: 'Log Expense', type: 'primary' },
          { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
        ];
      case 'note':
        return [
          { id: 'flashcards:export', label: 'Create Flashcards', type: 'primary' },
          { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
        ];
      default:
        return [
          { id: 'copy', label: 'Copy Text', type: 'primary' },
          { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
        ];
    }
  }

  /**
   * Generate a default message if LLM didn't provide one
   */
  private generateDefaultMessage(type: ClassificationType, props: Record<string, unknown>): string {
    switch (type) {
      case 'event':
        const eventTitle = props.title || 'an event';
        const eventDate = props.date ? ` on ${props.date}` : '';
        return `I found an event: "${eventTitle}"${eventDate}. Would you like to add it to your calendar?`;
      case 'checklist':
        const itemCount = Array.isArray(props.items) ? props.items.length : 0;
        const listTitle = props.title || 'a checklist';
        return `I found ${listTitle} with ${itemCount} items. Want me to create tasks from these?`;
      case 'receipt':
        const merchant = props.merchant || 'a store';
        const total = props.total ? ` for $${props.total}` : '';
        return `I found a receipt from ${merchant}${total}. Would you like to log this expense?`;
      case 'note':
        const topic = props.topic || 'some study notes';
        const cardCount = Array.isArray(props.cards) ? props.cards.length : 0;
        return `I found ${topic} and created ${cardCount} flashcards. Want to review or export them?`;
      default:
        return "I analyzed your screenshot. Let me know what you'd like to do with this content.";
    }
  }

  /**
   * Get MIME type from file extension
   */
  private getMimeType(ext: string): string {
    switch (ext) {
      case '.png':
        return 'image/png';
      case '.jpg':
      case '.jpeg':
        return 'image/jpeg';
      case '.webp':
        return 'image/webp';
      case '.gif':
        return 'image/gif';
      default:
        return 'image/png';
    }
  }
}

// Singleton instance
let llmServiceInstance: LLMService | null = null;

/**
 * Get or create the LLM service instance
 */
export function getLLMService(): LLMService | null {
  if (llmServiceInstance) {
    return llmServiceInstance;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn('GEMINI_API_KEY not set - LLM analysis will not work');
    return null;
  }

  llmServiceInstance = new LLMService(apiKey);
  return llmServiceInstance;
}

/**
 * Initialize the LLM service with an API key
 */
export function initLLMService(apiKey: string): LLMService {
  llmServiceInstance = new LLMService(apiKey);
  return llmServiceInstance;
}
