import { GoogleGenerativeAI } from '@google/generative-ai';
import fs from 'fs/promises';
import path from 'path';
import type { NextStep, ActionNextStep, UINextStep } from '../../shared/types';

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
 * Capability manifest for the planning layer
 * Predefined UIs are specialized windows; generative UI is for dynamic composition
 */
const CAPABILITY_MANIFEST = {
  actions: [
    { type: 'calendar:create', description: 'Create a calendar event (.ics file)' },
    { type: 'tasks:create', description: 'Create tasks/todos in markdown format' },
    { type: 'expense:log', description: 'Log an expense to CSV tracker' },
    { type: 'flashcards:export', description: 'Export flashcards to Anki format' },
    { type: 'copy', description: 'Copy text to clipboard' },
    { type: 'search', description: 'Search the web for more information' },
  ],
  // Predefined UI types - complex specialized windows
  predefinedUIs: [
    { type: 'journey-planner', description: 'Open journey planner with interactive map to plan travel to a location' },
  ],
  // Generative UI - Tambo composes from primitives (SmartForm, SmartList, EmailDraft, etc.)
  generativeUI: {
    description: 'Open a generative task window where AI creates the UI from components (forms, lists, email drafts, workflows)',
    components: ['SmartForm', 'SmartList', 'EmailDraft', 'WorkflowCard'],
  },
};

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
          { kind: 'action', actionType: 'dismiss', label: 'Dismiss', payload: {}, primary: false },
        ],
      };
    }
  }

  /**
   * LAYER 2: Plan next steps based on extracted data and capabilities
   */
  private async planNextSteps(model: any, analysis: AnalysisResult): Promise<NextStep[]> {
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
      if (!Array.isArray(parsed)) {
        throw new Error('Expected array');
      }

      // Validate and normalize each step
      const predefinedTypes = CAPABILITY_MANIFEST.predefinedUIs.map(u => u.type);

      return parsed.map((step: any) => {
        if (step.kind === 'action') {
          return {
            kind: 'action',
            actionType: step.actionType || 'dismiss',
            label: step.label || 'Action',
            payload: step.payload || {},
            primary: step.primary === true,
          } as ActionNextStep;
        } else if (step.kind === 'ui') {
          // Check if it's a predefined UI type or generative
          const uiType = predefinedTypes.includes(step.uiType) ? step.uiType : 'generative';
          return {
            kind: 'ui',
            uiType,
            label: step.label || 'Open',
            data: step.data || {},
            primary: step.primary === true,
          } as UINextStep;
        }
        // Default to action
        return {
          kind: 'action',
          actionType: 'dismiss',
          label: step.label || 'Dismiss',
          payload: {},
          primary: false,
        } as ActionNextStep;
      }).slice(0, 4); // Max 4 steps
    } catch (error) {
      console.error('Failed to parse next steps:', error);
      return this.getDefaultNextSteps(analysis);
    }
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
          kind: 'action',
          actionType: 'calendar:create',
          label: 'Add to Calendar',
          payload: props,
          primary: true,
        });
        // If event has location, add journey planning
        if (props.location) {
          steps.push({
            kind: 'ui',
            uiType: 'journey-planner',
            label: 'Plan Journey',
            data: {
              destination: props.location,
              eventTitle: props.title,
              eventDate: props.date,
              eventTime: props.time,
            },
          });
        }
        // Add share option via generative UI
        steps.push({
          kind: 'ui',
          uiType: 'generative',
          label: 'Share Event',
          data: {
            task: 'Help the user share this event with friends or contacts',
            context: props,
          },
        });
        break;

      case 'checklist':
        steps.push({
          kind: 'action',
          actionType: 'tasks:create',
          label: 'Create Tasks',
          payload: props,
          primary: true,
        });
        break;

      case 'receipt':
        steps.push({
          kind: 'action',
          actionType: 'expense:log',
          label: 'Log Expense',
          payload: props,
          primary: true,
        });
        // Add expense report option
        steps.push({
          kind: 'ui',
          uiType: 'generative',
          label: 'Create Expense Report',
          data: {
            task: 'Help create an expense report including this receipt',
            context: props,
          },
        });
        break;

      case 'note':
        steps.push({
          kind: 'action',
          actionType: 'flashcards:export',
          label: 'Export Flashcards',
          payload: props,
          primary: true,
        });
        break;

      default:
        steps.push({
          kind: 'action',
          actionType: 'copy',
          label: 'Copy Text',
          payload: { text: props.extractedText || '' },
          primary: true,
        });
    }

    // Always add dismiss
    steps.push({
      kind: 'action',
      actionType: 'dismiss',
      label: 'Dismiss',
      payload: {},
    });

    return steps;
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
