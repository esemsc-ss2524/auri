import { GoogleGenerativeAI } from '@google/generative-ai';
import fs from 'fs/promises';
import path from 'path';
import type { NextStep } from '../../shared/types';
import { ANALYSIS_ACTION_IDS, NEXT_STEP_ACTION_IDS } from '../../shared/actionIds';
import { sanitizeNextStepPayload as sanitizeNextStepPayloadShared } from '../../shared/nextStepPayload';

const NEXT_STEP_UI_TYPES = ['map', 'tambo'] as const;

const NEXT_STEP_TAMBO_COMPONENTS = [
  'EventToCalendar',
  'ChecklistToTasks',
  'ReceiptToExpense',
  'NoteToFlashcards',
  'JourneyPlanner',
  'MemeCollector',
  'BookToReadingList',
  'MathToLatex',
  'RecipeToShoppingList',
  'ProductToWishlist',
  'SocialPostArchive',
  'QRCodeHandler',
  'HandwritingOcr',
  'DynamicFormBuilder',
  'DataTable',
  'Timeline',
  'ImageGallery',
  'CodeEditor',
  'ComparisonView',
  'TagManager',
  'ProgressTracker',
  'ReviewSummary',
  'SmartDatePicker',
  'GenericContent',
] as const;

/**
 * Classification types for screenshots
 */
export type ClassificationType =
  | 'event'
  | 'checklist'
  | 'receipt'
  | 'note'
  | 'meme'
  | 'book'
  | 'math'
  | 'recipe'
  | 'product'
  | 'social-post'
  | 'qr-code'
  | 'handwriting'
  | 'unknown';

/**
 * Component names that Tambo will render
 */
export type ComponentType =
  | 'EventToCalendar'
  | 'ChecklistToTasks'
  | 'ReceiptToExpense'
  | 'NoteToFlashcards'
  | 'MemeCollector'
  | 'BookToReadingList'
  | 'MathToLatex'
  | 'RecipeToShoppingList'
  | 'ProductToWishlist'
  | 'SocialPostArchive'
  | 'QRCodeHandler'
  | 'HandwritingOcr'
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
  nextSteps?: NextStep[];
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
  private analysisHistory: Array<{
    timestamp: number;
    type: ClassificationType;
    message: string;
    props: Record<string, string | number | boolean>;
  }> = [];

  constructor(apiKey: string, modelName = 'gemini-2.5-flash-lite') {
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.modelName = modelName;
  }

  getAnalysisHistorySnapshot(): Array<{
    minutesAgo: number;
    type: ClassificationType;
    message: string;
    props: Record<string, string | number | boolean>;
  }> {
    const now = Date.now();
    return this.analysisHistory
      .slice(-25)
      .map((entry) => ({
        minutesAgo: Math.max(0, Math.round((now - entry.timestamp) / 60000)),
        type: entry.type,
        message: entry.message,
        props: entry.props,
      }));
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
      const geminiResult = await model.generateContent({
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

      const response = geminiResult.response;
      const text = response.text();

      console.log('Gemini raw response:', text);

      // Parse the JSON response
      const parsed = this.parseResponse(text);

      let nextSteps: NextStep[] | undefined;
      const enableNextSteps = process.env.AURI_ENABLE_NEXT_STEPS !== 'false'
        && process.env.AURI_ENABLE_NEXT_STEPS !== '0';

      if (enableNextSteps) {
        try {
          nextSteps = await this.suggestNextSteps(parsed);
        } catch (error) {
          console.warn('Next-step suggestion failed:', error);
        }
      }

      const analysisResult: AnalysisResult = {
        ...parsed,
        nextSteps,
      };

      this.recordAnalysisHistory(analysisResult);
      return analysisResult;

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
    const actionIds = ANALYSIS_ACTION_IDS;

    return `Analyze this screenshot and determine what type of content it contains.

CLASSIFICATION TYPES:
- event: Concert flyer, event poster, invitation, meeting notice, conference info, party invitation
- checklist: Todo list, shopping list, task list, checklist, bullet points of items to do
- receipt: Store receipt, invoice, bill, payment confirmation, order summary
- note: Study notes, educational content, diagrams, handwritten notes, lecture slides
- meme: Meme images, funny social media screenshots, reaction images, image macros
- book: Book covers, e-reader screenshots, book recommendation lists
- math: Mathematical equations, formulas, homework problems, handwritten math
- recipe: Recipe screenshots, ingredient lists, cooking instructions
- product: Product listings, price tags, e-commerce pages, marketplace listings
- social-post: Social media posts (Twitter/X, Instagram, Reddit, LinkedIn, Facebook)
- qr-code: QR codes, shortened links, WiFi QR codes, event registration QR codes
- handwriting: Handwritten notes, whiteboards, sticky notes, sketches with text
- unknown: Anything that doesn't clearly fit the above categories

COMPONENTS (choose based on classification):
- EventToCalendar: For events - extract title, date, time, location, description
- ChecklistToTasks: For checklists - extract list title and individual items with completion status
- ReceiptToExpense: For receipts - extract merchant, total, date, currency, line items
- NoteToFlashcards: For study notes - extract topic and generate Q&A flashcards
- MemeCollector: For memes - extract caption/joke text, tags, category
- BookToReadingList: For books - extract title/author/isbn and any visible synopsis
- MathToLatex: For math - extract one or more LaTeX equations and surrounding context
- RecipeToShoppingList: For recipes - extract title, ingredients, and instructions
- ProductToWishlist: For products - extract name, price, merchant, and key features
- SocialPostArchive: For social posts - extract platform, author, content, and URL if visible
- QRCodeHandler: For QR codes/links - extract type and content, and URL if present
- HandwritingOcr: For handwriting - extract transcription and detect lists/action items when possible
- GenericContent: For unknown content - extract any visible text

EXTRACTION GUIDELINES:
- For events: Look for event name, date/time, venue/location, organizer
- For checklists: Extract each item, mark as completed if checked/crossed
- For receipts: Find store name, total amount, date, individual items if visible
- For notes: Identify the topic and create 2-5 flashcard Q&A pairs from the content
- For memes: Extract the main caption/joke text and a short set of tags
- For books: Extract title/author, and ISBN if clearly visible
- For math: Prefer valid LaTeX. If uncertain, output best-effort LaTeX and include plainText.
- For recipes: Extract ingredients as structured items and instructions as ordered steps
- For products: Extract the displayed price and currency if visible
- For social-posts: Extract the visible post content as plain text
- For qr-codes: If you can read the QR/link, include it in props
- For handwriting: Transcribe the text and infer if it contains lists

Respond with ONLY valid JSON in this exact format (no markdown, no explanation):
{
  "classification": {
    "type": "event|checklist|receipt|note|meme|book|math|recipe|product|social-post|qr-code|handwriting|unknown",
    "confidence": 0.0-1.0
  },
  "component": "EventToCalendar|ChecklistToTasks|ReceiptToExpense|NoteToFlashcards|MemeCollector|BookToReadingList|MathToLatex|RecipeToShoppingList|ProductToWishlist|SocialPostArchive|QRCodeHandler|HandwritingOcr|GenericContent",
  "props": {
    // Component-specific extracted data - see examples below
  },
  "suggestedActions": [
    { "id": "action_id", "label": "Display Label", "type": "primary|secondary" }
  ],
  "message": "A brief, friendly 1-2 sentence description of what you found. Example: 'I found an event! It looks like a jazz concert at Blue Note on February 15th.'"
}

ACTION IDS (for suggestedActions):
${JSON.stringify(actionIds, null, 2)}

Rules for suggestedActions:
- Use ONLY action ids from ACTION IDS.
- Never invent new action ids.
- Prefer the primary action that matches the classification:
  - event -> calendar:create
  - checklist/recipe/handwriting -> tasks:create
  - receipt -> expense:log
  - note/math -> copy
  - meme -> file:save
  - book -> reading-list:add
  - product -> wishlist:add
  - social-post -> bookmark:save
  - qr-code -> url:open (or url:expand if it is shortened)
- Always include a secondary "dismiss" action.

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

For MathToLatex:
{
  "equations": [
    { "latex": "\\\\int_{-\\\\infty}^{\\\\infty} e^{-x^2} dx = \\\\sqrt{\\\\pi}", "plainText": "integral from -inf to inf of e^(-x^2) dx = sqrt(pi)", "type": "calculus" }
  ],
  "context": "Gaussian integral"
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

  private async suggestNextSteps(analysis: AnalysisResult): Promise<NextStep[]> {
    const model = this.genAI.getGenerativeModel({ model: this.modelName });
    const prompt = this.buildNextStepsPrompt(analysis);

    const result = await model.generateContent({
      contents: [{
        role: 'user',
        parts: [{ text: prompt }],
      }],
      generationConfig: {
        maxOutputTokens: 300,
        temperature: 0.3,
      },
    });

    const text = result.response.text();
    return this.parseNextStepsResponse(text, analysis);
  }

  private buildNextStepsPrompt(analysis: AnalysisResult): string {
    const capabilityManifest = {
      actions: NEXT_STEP_ACTION_IDS,
      ui: NEXT_STEP_UI_TYPES,
      tamboComponents: NEXT_STEP_TAMBO_COMPONENTS,
    };

    const now = new Date();

    const history = (() => {
      const recent = this.analysisHistory
        .slice(-8)
        .map((entry) => ({
          minutesAgo: Math.max(0, Math.round((now.getTime() - entry.timestamp) / 60000)),
          type: entry.type,
          message: entry.message,
          props: entry.props,
        }));

      const counts: Record<string, number> = {};
      for (const entry of this.analysisHistory.slice(-25)) {
        counts[entry.type] = (counts[entry.type] ?? 0) + 1;
      }

      return {
        recent,
        counts,
      };
    })();

    return `You are planning follow-up "Next steps" buttons for a screenshot assistant.

You must only suggest tasks that are executable with the provided capabilities.

CAPABILITIES (choose only from these):
${JSON.stringify(capabilityManifest, null, 2)}

SCREENSHOT ANALYSIS (ground your suggestions in this data):
${JSON.stringify({
  classification: analysis.classification,
  componentAlreadyShown: analysis.component,
  actionsAlreadyShown: analysis.suggestedActions.map((action) => action.id),
  now: now.toISOString(),
  history,
  props: (() => {
    const getStringProp = (key: string): string | undefined => {
      const value = analysis.props[key];
      return typeof value === 'string' && value.trim() ? value.trim() : undefined;
    };

    const rawProps = {
      title: getStringProp('title'),
      location: getStringProp('location'),
      merchant: getStringProp('merchant'),
      topic: getStringProp('topic'),
      date: getStringProp('date'),
      time: getStringProp('time'),
    };

    const compact: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawProps)) {
      if (v) compact[k] = v;
    }
    return compact;
  })(),
}, null, 2)}

Rules:
- Return 2-3 next steps.
- Do not suggest an actionId that already appears in actionsAlreadyShown.
- Do not suggest a UI that just repeats the componentAlreadyShown.
- Each step must be one of:
  - kind=action: an executable actionId from capabilities.actions
  - kind=ui + uiType=map: open a journey planner window. Only include if you have a non-empty destination.
  - kind=ui + uiType=tambo: open a new UI window where Tambo generates a UI from registered components.
- For kind=ui + uiType=tambo:
  - The instruction must explicitly name at least one component from capabilities.tamboComponents (exact string).
  - The instruction should mention which built-in action buttons the UI should expose (from capabilities.actions).
- Keep labels short and user-friendly.
- Never invent new actionIds.
- Respond with ONLY valid JSON (no markdown, no explanation).

Output format:
{
  "nextSteps": [
    {
      "id": "short_id",
      "label": "Button label",
      "kind": "action",
      "actionId": "search",
      "payload": { "text": "..." }
    },
    {
      "id": "short_id",
      "label": "Plan journey",
      "kind": "ui",
      "uiType": "map",
      "data": { "destination": "..." }
    },
    {
      "id": "short_id",
      "label": "Share",
      "kind": "ui",
      "uiType": "tambo",
      "title": "Share",
      "instruction": "Build a share UI for this content..."
    }
  ]
}`;
  }

  private parseNextStepsResponse(text: string, analysis: AnalysisResult): NextStep[] {
    let jsonStr = text.trim();

    if (jsonStr.startsWith('```json')) {
      jsonStr = jsonStr.slice(7);
    } else if (jsonStr.startsWith('```')) {
      jsonStr = jsonStr.slice(3);
    }
    if (jsonStr.endsWith('```')) {
      jsonStr = jsonStr.slice(0, -3);
    }
    jsonStr = jsonStr.trim();

    const tryParse = (source: string): { nextSteps?: unknown } | null => {
      try {
        return JSON.parse(source) as { nextSteps?: unknown };
      } catch {
        return null;
      }
    };

    const parsedWhole = tryParse(jsonStr);
    if (parsedWhole) {
      const rawSteps = Array.isArray(parsedWhole.nextSteps) ? parsedWhole.nextSteps : [];
      const normalized = this.normalizeNextSteps(rawSteps, analysis);
      this.logNextStepInstructions(normalized);
      return normalized.length > 0 ? normalized : this.getFallbackNextSteps(analysis);
    }

    const findMatchingBracket = (source: string, startIdx: number): number => {
      const open = source[startIdx];
      if (open !== '{' && open !== '[') return -1;
      const close = open === '{' ? '}' : ']';

      let depth = 0;
      let inString = false;
      let escaped = false;

      for (let i = startIdx; i < source.length; i += 1) {
        const ch = source[i];

        if (inString) {
          if (escaped) {
            escaped = false;
            continue;
          }

          if (ch === '\\') {
            escaped = true;
            continue;
          }

          if (ch === '"') {
            inString = false;
          }

          continue;
        }

        if (ch === '"') {
          inString = true;
          continue;
        }

        if (ch === open) {
          depth += 1;
          continue;
        }

        if (ch === close) {
          depth -= 1;
          if (depth === 0) return i;
        }
      }

      return -1;
    };

    const tryParseArray = (source: string): unknown[] | null => {
      try {
        const parsed = JSON.parse(source) as unknown;
        return Array.isArray(parsed) ? parsed : null;
      } catch {
        return null;
      }
    };

    const keyIdx = (() => {
      const quoted = jsonStr.search(/(^|[,{])\s*"nextSteps"\s*:/);
      if (quoted !== -1) return quoted;
      return jsonStr.search(/\bnextSteps\b\s*:/);
    })();

    if (keyIdx !== -1) {
      const arrayStart = jsonStr.indexOf('[', keyIdx);
      if (arrayStart !== -1) {
        const arrayEnd = findMatchingBracket(jsonStr, arrayStart);
        if (arrayEnd !== -1) {
          const rawSteps = tryParseArray(jsonStr.slice(arrayStart, arrayEnd + 1));
          if (rawSteps) {
            const normalized = this.normalizeNextSteps(rawSteps, analysis);
            this.logNextStepInstructions(normalized);
            if (normalized.length > 0) return normalized;
          }
        }
      }

      const objectStart = jsonStr.lastIndexOf('{', keyIdx);
      if (objectStart !== -1) {
        const objectEnd = findMatchingBracket(jsonStr, objectStart);
        if (objectEnd !== -1) {
          const parsed = tryParse(jsonStr.slice(objectStart, objectEnd + 1));
          if (parsed) {
            const rawSteps = Array.isArray(parsed.nextSteps) ? parsed.nextSteps : [];
            const normalized = this.normalizeNextSteps(rawSteps, analysis);
            this.logNextStepInstructions(normalized);
            if (normalized.length > 0) return normalized;
          }
        }
      }
    }

    console.warn('Failed to recover next steps JSON; falling back', {
      raw: jsonStr.replace(/\s+/g, ' ').slice(0, 2000),
    });
    return this.getFallbackNextSteps(analysis);
  }

  private logNextStepInstructions(steps: NextStep[]): void {
    const tamboSteps = steps.filter(
      (step): step is Extract<NextStep, { kind: 'ui'; uiType: 'tambo' }> =>
        step.kind === 'ui' && step.uiType === 'tambo',
    );

    if (tamboSteps.length === 0) return;

    for (const step of tamboSteps) {
      const compact = step.instruction.replace(/\s+/g, ' ').trim();
      console.log(`Next-step tambo instruction (${step.id}): ${compact.slice(0, 600)}`);
    }
  }

  private sanitizeNextStepPayload(value: unknown): unknown {
    // This sanitization is part of the trust boundary for LLM-provided next-step payloads.
    // See `NEXT_STEP_PAYLOAD_LIMITS` and `NEXT_STEP_PAYLOAD_SAFE_KEY_RE` in `src/shared/nextStepPayload.ts`.
    return sanitizeNextStepPayloadShared(value);
  }

  private buildCopyTextFromAnalysis(analysis: AnalysisResult): string {
    const getStringProp = (key: string): string | undefined => {
      const value = analysis.props[key];
      return typeof value === 'string' && value.trim() ? value.trim() : undefined;
    };

    const rawDetails = {
      title: getStringProp('title'),
      location: getStringProp('location'),
      date: getStringProp('date'),
      time: getStringProp('time'),
      merchant: getStringProp('merchant'),
      topic: getStringProp('topic'),
    };

    const nonEmptyDetails: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rawDetails)) {
      if (v != null && String(v).trim()) {
        nonEmptyDetails[k] = v;
      }
    }

    const details = this.sanitizeNextStepPayload(nonEmptyDetails) ?? {};

    const json = JSON.stringify(details ?? {}, null, 2);
    const message = analysis.message?.trim();
    const combined = message ? `${message}\n\n${json}` : json;
    return combined.slice(0, 2000);
  }

  private recordAnalysisHistory(analysis: AnalysisResult): void {
    const MAX_ENTRIES = 50;
    const MAX_STRING_CHARS = 200;
    const MAX_KEYS = 12;

    const props: Record<string, string | number | boolean> = {};
    let kept = 0;

    for (const [key, value] of Object.entries(analysis.props)) {
      if (kept >= MAX_KEYS) break;
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) continue;
        props[key] = trimmed.length > MAX_STRING_CHARS
          ? `${trimmed.slice(0, MAX_STRING_CHARS)}…`
          : trimmed;
        kept += 1;
        continue;
      }

      if (typeof value === 'number' && Number.isFinite(value)) {
        props[key] = value;
        kept += 1;
        continue;
      }

      if (typeof value === 'boolean') {
        props[key] = value;
        kept += 1;
      }
    }

    this.analysisHistory.push({
      timestamp: Date.now(),
      type: analysis.classification.type,
      message: analysis.message,
      props,
    });

    if (this.analysisHistory.length > MAX_ENTRIES) {
      this.analysisHistory.splice(0, this.analysisHistory.length - MAX_ENTRIES);
    }
  }

  private normalizeNextSteps(rawSteps: unknown[], analysis: AnalysisResult): NextStep[] {
    type ActionNextStep = Extract<NextStep, { kind: 'action' }>;
    type ActionId = ActionNextStep['actionId'];

    const allowedActionIds = new Set<ActionId>(NEXT_STEP_ACTION_IDS);
    const alreadyShownActionIds = new Set(
      analysis.suggestedActions.map((action) => action.id),
    );
    const usedActionIds = new Set<ActionId>();
    const idCounts = new Map<string, number>();

    const ensureUniqueId = (base: string): string => {
      // Treat model-provided ids as untrusted and ensure they are unique within the
      // returned list (they're used as React keys in the renderer).
      const nextCount = (idCounts.get(base) ?? 0) + 1;
      idCounts.set(base, nextCount);
      return nextCount === 1 ? base : `${base}-${nextCount}`;
    };

    const asNonEmptyString = (value: unknown): string | null => {
      if (typeof value !== 'string') return null;
      const trimmed = value.trim();
      return trimmed ? trimmed : null;
    };

    const steps: NextStep[] = [];

    for (let i = 0; i < rawSteps.length; i += 1) {
      const rawEntry = rawSteps[i];
      if (!rawEntry || typeof rawEntry !== 'object') continue;
      const raw = rawEntry as Record<string, unknown>;
      const kind = raw.kind;
      const baseId = asNonEmptyString(raw.id) || `next-${i + 1}`;
      const label = asNonEmptyString(raw.label) || 'Next step';

      if (kind === 'action') {
        const actionIdRaw = asNonEmptyString(raw.actionId);
        if (!actionIdRaw || !allowedActionIds.has(actionIdRaw as ActionId)) continue;

        if (alreadyShownActionIds.has(actionIdRaw)) continue;

        const actionId = actionIdRaw as ActionId;
        if (usedActionIds.has(actionId)) continue;
        usedActionIds.add(actionId);

        const id = ensureUniqueId(baseId);

        steps.push({
          id,
          label,
          kind: 'action',
          actionId,
          payload: raw.payload ? this.sanitizeNextStepPayload(raw.payload) : undefined,
        });
        continue;
      }

      if (kind === 'ui') {
        const uiType = asNonEmptyString(raw.uiType);

        if (uiType === 'map') {
          const data = (raw.data ?? {}) as Record<string, unknown>;
          const destination = asNonEmptyString(data.destination)
            || asNonEmptyString((analysis.props as { location?: unknown } | undefined)?.location);
          if (!destination) continue;

          const id = ensureUniqueId(baseId);

          steps.push({
            id,
            label,
            kind: 'ui',
            uiType: 'map',
            data: {
              destination,
              eventTitle: asNonEmptyString(data.eventTitle) || undefined,
              eventDate: asNonEmptyString(data.eventDate) || undefined,
              eventTime: asNonEmptyString(data.eventTime) || undefined,
            },
          });
          continue;
        }

        if (uiType === 'tambo') {
          const instruction = asNonEmptyString(raw.instruction);
          if (!instruction) continue;
          const title = asNonEmptyString(raw.title) || undefined;

          const id = ensureUniqueId(baseId);

          steps.push({
            id,
            label,
            kind: 'ui',
            uiType: 'tambo',
            title,
            instruction,
          });
          continue;
        }
      }
    }

    const getStringProp = (key: string): string | undefined => {
      const value = analysis.props[key];
      return typeof value === 'string' && value.trim() ? value.trim() : undefined;
    };

    const rawLocation = getStringProp('location');
    const location = rawLocation
      ? rawLocation.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').slice(0, 300).trim()
      : undefined;
    if (
      analysis.classification.type === 'event' &&
      location &&
      !steps.some((step) => step.kind === 'ui' && step.uiType === 'map')
    ) {
      steps.unshift({
        id: ensureUniqueId('journey-plan'),
        label: 'Plan journey',
        kind: 'ui',
        uiType: 'map',
        data: {
          destination: location,
          eventTitle: getStringProp('title'),
          eventDate: getStringProp('date'),
          eventTime: getStringProp('time'),
        },
      });
    }

    return steps.slice(0, 3);
  }

  private getFallbackNextSteps(analysis: AnalysisResult): NextStep[] {
    const getStringProp = (key: string): string | undefined => {
      const value = analysis.props[key];
      return typeof value === 'string' && value.trim() ? value.trim() : undefined;
    };

    const title = getStringProp('title');
    const location = getStringProp('location');
    const merchant = getStringProp('merchant');
    const topic = getStringProp('topic');

    const steps: NextStep[] = [];

    if (analysis.classification.type === 'event' && location) {
      steps.push({
        id: 'journey-plan',
        label: 'Plan journey',
        kind: 'ui',
        uiType: 'map',
        data: {
          destination: location,
          eventTitle: title,
          eventDate: getStringProp('date'),
          eventTime: getStringProp('time'),
        },
      });

      steps.push({
        id: 'open-directions',
        label: 'Open directions',
        kind: 'action',
        actionId: 'maps:open',
        payload: {
          destination: location,
        },
      });
    }

    const searchText = title || merchant || topic;
    if (searchText) {
      steps.push({
        id: 'search',
        label: 'Search the web',
        kind: 'action',
        actionId: 'search',
        payload: { text: searchText },
      });
    }

    if (steps.length === 0) {
      steps.push({
        id: 'copy-details',
        label: 'Copy details',
        kind: 'action',
        actionId: 'copy',
        payload: { text: this.buildCopyTextFromAnalysis(analysis) },
      });
    }

    return steps.slice(0, 3);
  }

  /**
   * Validate classification type
   */
  private validateClassificationType(type: string | undefined): ClassificationType {
    const validTypes: ClassificationType[] = [
      'event',
      'checklist',
      'receipt',
      'note',
      'meme',
      'book',
      'math',
      'recipe',
      'product',
      'social-post',
      'qr-code',
      'handwriting',
      'unknown',
    ];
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
      'MemeCollector',
      'BookToReadingList',
      'MathToLatex',
      'RecipeToShoppingList',
      'ProductToWishlist',
      'SocialPostArchive',
      'QRCodeHandler',
      'HandwritingOcr',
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
      const allowed = new Set<string>(ANALYSIS_ACTION_IDS);
      const normalized: SuggestedAction[] = actions
        .map((action): SuggestedAction | null => {
          if (!action || typeof action !== 'object') return null;
          const a = action as { id?: unknown; label?: unknown; type?: unknown };
          const id = typeof a.id === 'string' ? a.id.trim() : '';
          if (!id || !allowed.has(id)) return null;

          const label = typeof a.label === 'string' && a.label.trim() ? a.label.trim() : 'Action';
          const kind: SuggestedAction['type'] = a.type === 'primary' ? 'primary' : 'secondary';

          return {
            id,
            label,
            type: kind,
          };
        })
        .filter((action): action is SuggestedAction => action !== null);

      if (normalized.length === 0) {
        console.warn('All suggestedActions were invalid; falling back to defaults', { type });
        return this.normalizeActions(undefined, type);
      }

      const hasDismiss = normalized.some((action) => action.id === 'dismiss');
      return hasDismiss ? normalized : [...normalized, { id: 'dismiss', label: 'Dismiss', type: 'secondary' }];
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
      case 'meme':
        return [
          { id: 'file:save', label: 'Save', type: 'primary' },
          { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
        ];
      case 'book':
        return [
          { id: 'reading-list:add', label: 'Add to Reading List', type: 'primary' },
          { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
        ];
      case 'math':
        return [
          { id: 'copy', label: 'Copy LaTeX', type: 'primary' },
          { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
        ];
      case 'recipe':
        return [
          { id: 'tasks:create', label: 'Create Shopping List', type: 'primary' },
          { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
        ];
      case 'product':
        return [
          { id: 'wishlist:add', label: 'Add to Wishlist', type: 'primary' },
          { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
        ];
      case 'social-post':
        return [
          { id: 'bookmark:save', label: 'Save Bookmark', type: 'primary' },
          { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
        ];
      case 'qr-code':
        return [
          { id: 'url:open', label: 'Open Link', type: 'primary' },
          { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
        ];
      case 'handwriting':
        return [
          { id: 'tasks:create', label: 'Create Tasks', type: 'primary' },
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
      case 'meme':
        return 'This looks like a meme. Want to save it or copy the caption?';
      case 'book': {
        const title = typeof props.title === 'string' ? props.title : 'this book';
        const author = typeof props.author === 'string' && props.author.trim() ? ` by ${props.author}` : '';
        return `I found a book: ${title}${author}. Want to add it to your reading list?`;
      }
      case 'math':
        return 'I found some math. I can extract LaTeX for you to copy.';
      case 'recipe': {
        const title = typeof props.title === 'string' && props.title.trim() ? props.title : 'a recipe';
        return `I found ${title}. Want me to create a shopping list?`;
      }
      case 'product': {
        const name = typeof props.name === 'string' && props.name.trim() ? props.name : 'a product';
        return `I found ${name}. Want to add it to your wishlist?`;
      }
      case 'social-post':
        return 'I found a social post. Want to save it as a bookmark?';
      case 'qr-code':
        return 'I found a QR code/link. Want to verify it or open it?';
      case 'handwriting':
        return 'I found handwritten notes. Want me to extract tasks or copy the transcription?';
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
