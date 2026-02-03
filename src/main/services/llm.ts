import { GoogleGenerativeAI } from '@google/generative-ai';
import fs from 'fs/promises';
import path from 'path';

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
  | 'GenericContent';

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
}

/**
 * LLM Service using Gemini 2.5 Flash Lite for screenshot analysis
 */
export class LLMService {
  private genAI: GoogleGenerativeAI;
  private modelName: string;

  constructor(apiKey: string, modelName = 'gemini-2.5-flash-preview-04-17') {
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.modelName = modelName;
  }

  /**
   * Analyze a screenshot and return classification + extracted data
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

    // Build the prompt
    const prompt = this.buildPrompt();

    console.log(`Analyzing screenshot with Gemini: ${imagePath}`);

    try {
      // Send to Gemini
      const result = await model.generateContent({
        contents: [{
          role: 'user',
          parts: [
            { text: prompt },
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
          temperature: 0.1, // Low temperature for more consistent classification
        },
      });

      const response = result.response;
      const text = response.text();

      console.log('Gemini raw response:', text);

      // Parse the JSON response
      const parsed = this.parseResponse(text);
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
      };
    }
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
