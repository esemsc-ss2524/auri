export const CAPABILITY_MANIFEST = {
  actions: [
    { type: 'calendar:create', description: 'Create a calendar event (.ics file)' },
    { type: 'tasks:create', description: 'Create tasks/todos in markdown format' },
    { type: 'expense:log', description: 'Log an expense to CSV tracker' },
    { type: 'flashcards:export', description: 'Export flashcards to Anki format' },
    { type: 'copy', description: 'Copy text to clipboard' },
    { type: 'search', description: 'Search the web for more information' },
    { type: 'dismiss', description: 'Dismiss the current UI' },
  ],
  predefinedUIs: [
    {
      type: 'journey-planner',
      description: 'Open journey planner with interactive map to plan travel to a location',
    },
  ],
  generativeUI: {
    description:
      'Open a generative task window where AI creates the UI from components (forms, lists, email drafts, workflows)',
    components: ['SmartForm', 'SmartList', 'EmailDraft', 'WorkflowCard'],
  },
} as const;

export type ActionType = (typeof CAPABILITY_MANIFEST.actions)[number]['type'];
export type PredefinedUIType = (typeof CAPABILITY_MANIFEST.predefinedUIs)[number]['type'];

export const ALLOWED_ACTION_TYPES = new Set<ActionType>(
  CAPABILITY_MANIFEST.actions.map(a => a.type)
);

export const ALLOWED_UI_TYPES = new Set<PredefinedUIType | 'generative'>([
  ...CAPABILITY_MANIFEST.predefinedUIs.map(u => u.type),
  'generative',
]);
