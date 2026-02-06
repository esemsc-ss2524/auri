import { z } from 'zod';
import type { TamboComponent } from '@tambo-ai/react';
import { withInteractable } from '@tambo-ai/react';
import type { ComponentType as ReactComponentType } from 'react';

// Import domain components
import { EventToCalendar } from '../components/domain/EventToCalendar';
import { ChecklistToTasks } from '../components/domain/ChecklistToTasks';
import { ReceiptToExpense } from '../components/domain/ReceiptToExpense';
import { NoteToFlashcards } from '../components/domain/NoteToFlashcards';
import { GenericContent } from '../components/domain/GenericContent';
import { JourneyPlanner } from '../components/domain/JourneyPlanner';
import { MemeCollector } from '../components/domain/MemeCollector';
import { BookToReadingList } from '../components/domain/BookToReadingList';
import { MathToLatex } from '../components/domain/MathToLatex';
import { RecipeToShoppingList } from '../components/domain/RecipeToShoppingList';
import { ProductToWishlist } from '../components/domain/ProductToWishlist';
import { SocialPostArchive } from '../components/domain/SocialPostArchive';
import { QRCodeHandler } from '../components/domain/QRCodeHandler';
import { HandwritingOcr } from '../components/domain/HandwritingOcr';

import {
  DynamicFormBuilder,
  DataTable,
  Timeline,
  ImageGallery,
  CodeEditor,
  ComparisonView,
  TagManager,
  ProgressTracker,
  ReviewSummary,
  SmartDatePicker,
} from '../components/primitives';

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

export const memeSchema = z.object({
  caption: z.string().optional().describe('Main caption or meme text'),
  template: z.string().optional().describe('Template name, if known'),
  tags: z.array(z.string()).optional().describe('Short list of tags'),
  source: z.string().optional().describe('Source or platform'),
  category: z.enum(['reaction', 'relatable', 'wholesome', 'cursed', 'other']).optional(),
});

export const bookSchema = z.object({
  title: z.string().describe('Book title'),
  author: z.string().optional(),
  isbn: z.string().optional(),
  genre: z.array(z.string()).optional(),
  publicationYear: z.number().optional(),
  synopsis: z.string().optional(),
  sourceLink: z.string().optional(),
});

export const mathSchema = z.object({
  equations: z.array(z.union([
    z.object({
      latex: z.string().describe('LaTeX equation'),
      plainText: z.string().optional(),
      variables: z.array(z.string()).optional(),
      type: z.enum(['algebra', 'calculus', 'geometry', 'statistics', 'physics']).optional(),
    }),
    z.string(),
  ])).describe('One or more extracted equations (objects with latex field, or plain strings)'),
  context: z.string().optional(),
  plainText: z.string().optional().describe('Plain text fallback for the equations'),
});

export const recipeSchema = z.object({
  title: z.string().describe('Recipe title'),
  servings: z.number().optional(),
  prepTime: z.string().optional(),
  cookTime: z.string().optional(),
  ingredients: z.array(z.object({
    item: z.string(),
    quantity: z.string().optional(),
    unit: z.string().optional(),
  })).describe('Ingredient list'),
  instructions: z.array(z.string()).describe('Ordered cooking steps'),
  tags: z.array(z.string()).optional(),
  sourceUrl: z.string().optional(),
  calories: z.number().optional(),
});

export const productSchema = z.object({
  name: z.string().describe('Product name'),
  brand: z.string().optional(),
  price: z.object({
    amount: z.number(),
    currency: z.string(),
    originalPrice: z.number().optional(),
  }),
  rating: z.number().optional(),
  reviews: z.number().optional(),
  availability: z.enum(['in-stock', 'out-of-stock', 'limited']).optional(),
  merchant: z.string().optional(),
  productUrl: z.string().optional(),
  imageUrl: z.string().optional(),
  sku: z.string().optional(),
  features: z.array(z.string()).optional(),
});

export const socialPostSchema = z.object({
  platform: z.enum(['twitter', 'instagram', 'linkedin', 'reddit', 'facebook', 'other']),
  author: z.string().optional(),
  username: z.string().optional(),
  content: z.string().describe('Post content'),
  timestamp: z.string().optional(),
  hashtags: z.array(z.string()).optional(),
  mentions: z.array(z.string()).optional(),
  postUrl: z.string().optional(),
});

export const qrCodeSchema = z.object({
  type: z.enum(['url', 'wifi', 'contact', 'text', 'other']),
  content: z.string(),
  decodedUrl: z.string().optional(),
});

export const handwritingSchema = z.object({
  transcription: z.string(),
  confidence: z.number(),
  language: z.string().optional(),
  containsDiagrams: z.boolean().optional(),
  containsLists: z.boolean().optional(),
  suggestedType: z.enum(['meeting-notes', 'ideas', 'todo', 'sketch', 'reminder']).optional(),
  corrections: z.array(z.object({
    original: z.string(),
    corrected: z.string(),
  })).optional(),
});

export const dynamicFormSchema = z.object({
  title: z.string().optional(),
  fields: z.array(z.object({
    key: z.string(),
    label: z.string(),
    type: z.enum(['text', 'number', 'date', 'textarea', 'select']),
    value: z.string().optional(),
    options: z.array(z.string()).optional(),
    required: z.boolean().optional(),
  })),
});

export const dataTableSchema = z.object({
  title: z.string().optional(),
  columns: z.array(z.string()),
  rows: z.array(
    z.object({
      values: z.array(z.union([z.string(), z.number(), z.boolean(), z.null()])),
    }),
  ),
});

export const timelineSchema = z.object({
  title: z.string().optional(),
  items: z.array(z.object({
    label: z.string(),
    start: z.string(),
    end: z.string().optional(),
    status: z.enum(['planned', 'in-progress', 'done']).optional(),
  })),
});

export const imageGallerySchema = z.object({
  title: z.string().optional(),
  images: z.array(z.object({
    src: z.string(),
    caption: z.string().optional(),
  })),
});

export const codeEditorSchema = z.object({
  title: z.string().optional(),
  language: z.string().optional(),
  code: z.string(),
});

export const comparisonSchema = z.object({
  title: z.string().optional(),
  leftTitle: z.string(),
  leftText: z.string(),
  rightTitle: z.string(),
  rightText: z.string(),
});

export const tagManagerSchema = z.object({
  title: z.string().optional(),
  tags: z.array(z.string()),
  suggestedTags: z.array(z.string()).optional(),
});

export const progressTrackerSchema = z.object({
  title: z.string().optional(),
  steps: z.array(z.object({
    label: z.string(),
    done: z.boolean(),
  })),
});

export const reviewSummarySchema = z.object({
  title: z.string().optional(),
  summary: z.string(),
  pros: z.array(z.string()).optional(),
  cons: z.array(z.string()).optional(),
  rating: z.number().optional(),
});

export const smartDatePickerSchema = z.object({
  label: z.string().optional(),
  date: z.string().optional(),
  time: z.string().optional(),
  timezone: z.string().optional(),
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

export const InteractableMeme = withInteractable(MemeCollector, {
  componentName: 'MemeCollector',
  description: 'A meme component. User can refine caption, template, and category through conversation.',
  propsSchema: memeSchema,
  stateSchema: z.object({
    caption: z.string(),
    template: z.string(),
    source: z.string(),
    category: z.string(),
    tags: z.array(z.string()),
  }),
});

export const InteractableBook = withInteractable(BookToReadingList, {
  componentName: 'BookToReadingList',
  description: 'A book component. User can update title/author/isbn and then save to a reading list.',
  propsSchema: bookSchema,
  stateSchema: z.object({
    title: z.string(),
    author: z.string(),
    isbn: z.string(),
    synopsis: z.string(),
    sourceLink: z.string(),
    genre: z.array(z.string()),
  }),
});

export const InteractableMath = withInteractable(MathToLatex, {
  componentName: 'MathToLatex',
  description: 'A math/LaTeX component. User can refine extracted LaTeX through conversation.',
  propsSchema: mathSchema,
  stateSchema: z.object({
    latex: z.string(),
    context: z.string(),
  }),
});

export const InteractableRecipe = withInteractable(RecipeToShoppingList, {
  componentName: 'RecipeToShoppingList',
  description: 'A recipe component. User can update ingredients or instructions and generate a shopping list.',
  propsSchema: recipeSchema,
  stateSchema: z.object({
    title: z.string(),
    ingredients: z.array(z.object({
      item: z.string(),
      quantity: z.string(),
      unit: z.string(),
    })),
    instructions: z.array(z.string()),
  }),
});

export const InteractableProduct = withInteractable(ProductToWishlist, {
  componentName: 'ProductToWishlist',
  description: 'A product component. User can update name/price and add to wishlist.',
  propsSchema: productSchema,
  stateSchema: z.object({
    name: z.string(),
    brand: z.string(),
    merchant: z.string(),
    productUrl: z.string(),
    priceAmount: z.string(),
    priceCurrency: z.string(),
  }),
});

export const InteractableSocialPost = withInteractable(SocialPostArchive, {
  componentName: 'SocialPostArchive',
  description: 'A social post component. User can update the post content and then save it as a bookmark.',
  propsSchema: socialPostSchema,
  stateSchema: z.object({
    author: z.string(),
    username: z.string(),
    content: z.string(),
    postUrl: z.string(),
  }),
});

export const InteractableQRCode = withInteractable(QRCodeHandler, {
  componentName: 'QRCodeHandler',
  description: 'A QR code component. User can expand/open extracted URL or copy text.',
  propsSchema: qrCodeSchema,
  stateSchema: z.object({
    type: z.string(),
    content: z.string(),
    decodedUrl: z.string(),
  }),
});

export const InteractableHandwriting = withInteractable(HandwritingOcr, {
  componentName: 'HandwritingOcr',
  description: 'A handwriting OCR component. User can refine transcription and extract tasks.',
  propsSchema: handwritingSchema,
  stateSchema: z.object({
    transcription: z.string(),
    confidence: z.number(),
    containsLists: z.boolean(),
    suggestedType: z.string(),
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
  {
    name: 'MemeCollector',
    description: 'Extracts caption/text from meme screenshots so the user can save the screenshot and copy the caption.',
    component: MemeCollector,
    propsSchema: memeSchema,
  },
  {
    name: 'BookToReadingList',
    description: 'Extracts book details from a cover or reading list screenshot so the user can add it to a reading list.',
    component: BookToReadingList,
    propsSchema: bookSchema,
  },
  {
    name: 'MathToLatex',
    description: 'Extracts math equations and provides LaTeX for copying/searching.',
    component: MathToLatex,
    propsSchema: mathSchema,
  },
  {
    name: 'RecipeToShoppingList',
    description: 'Extracts recipe title, ingredients, and instructions. Can generate a shopping list and save to a recipe book.',
    component: RecipeToShoppingList,
    propsSchema: recipeSchema,
  },
  {
    name: 'ProductToWishlist',
    description: 'Extracts product name/price so the user can add it to a wishlist and search for alternatives.',
    component: ProductToWishlist,
    propsSchema: productSchema,
  },
  {
    name: 'SocialPostArchive',
    description: 'Extracts social media post content so it can be saved/bookmarked.',
    component: SocialPostArchive,
    propsSchema: socialPostSchema,
  },
  {
    name: 'QRCodeHandler',
    description: 'Handles QR code screenshots by extracting content/URL and offering open/expand/copy actions.',
    component: QRCodeHandler,
    propsSchema: qrCodeSchema,
  },
  {
    name: 'HandwritingOcr',
    description: 'Transcribes handwriting and enables task extraction and copying the transcription.',
    component: HandwritingOcr,
    propsSchema: handwritingSchema,
  },
  {
    name: 'DynamicFormBuilder',
    description: 'A generic dynamic form with typed fields. Use when you need to collect structured input.',
    component: DynamicFormBuilder,
    propsSchema: dynamicFormSchema,
  },
  {
    name: 'DataTable',
    description: 'A table for structured rows/columns with CSV copy support.',
    component: DataTable,
    propsSchema: dataTableSchema,
  },
  {
    name: 'Timeline',
    description: 'A simple timeline/list view for time-ordered items.',
    component: Timeline,
    propsSchema: timelineSchema,
  },
  {
    name: 'ImageGallery',
    description: 'A lightweight image gallery for displaying multiple screenshots or images.',
    component: ImageGallery,
    propsSchema: imageGallerySchema,
  },
  {
    name: 'CodeEditor',
    description: 'A basic code editor with preview highlighting (best effort).',
    component: CodeEditor,
    propsSchema: codeEditorSchema,
  },
  {
    name: 'ComparisonView',
    description: 'Side-by-side comparison view for two text blocks.',
    component: ComparisonView,
    propsSchema: comparisonSchema,
  },
  {
    name: 'TagManager',
    description: 'Manage tags with suggestions.',
    component: TagManager,
    propsSchema: tagManagerSchema,
  },
  {
    name: 'ProgressTracker',
    description: 'Track progress across a set of steps.',
    component: ProgressTracker,
    propsSchema: progressTrackerSchema,
  },
  {
    name: 'ReviewSummary',
    description: 'Shows a summary with pros/cons and optional rating.',
    component: ReviewSummary,
    propsSchema: reviewSummarySchema,
  },
  {
    name: 'SmartDatePicker',
    description: 'Collects a date/time/timezone and outputs a normalized value for copying.',
    component: SmartDatePicker,
    propsSchema: smartDatePickerSchema,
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
    meme: 'MemeCollector',
    book: 'BookToReadingList',
    math: 'MathToLatex',
    recipe: 'RecipeToShoppingList',
    product: 'ProductToWishlist',
    'social-post': 'SocialPostArchive',
    'qr-code': 'QRCodeHandler',
    handwriting: 'HandwritingOcr',
    unknown: 'GenericContent',
  };
  return typeToComponent[classificationType] || 'GenericContent';
}

/**
 * Get the interactable component for a classification type
 */
export function getInteractableForType(classificationType: string) {
  const typeToInteractable: Record<string, ReactComponentType<any>> = {
    event: InteractableEvent,
    checklist: InteractableChecklist,
    receipt: InteractableReceipt,
    note: InteractableFlashcards,
    meme: InteractableMeme,
    book: InteractableBook,
    math: InteractableMath,
    recipe: InteractableRecipe,
    product: InteractableProduct,
    'social-post': InteractableSocialPost,
    'qr-code': InteractableQRCode,
    handwriting: InteractableHandwriting,
    unknown: InteractableGeneric,
  };
  return typeToInteractable[classificationType] || InteractableGeneric;
}
