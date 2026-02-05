export const NEXT_STEP_ACTION_IDS = [
  'calendar:create',
  'tasks:create',
  'expense:log',
  'flashcards:export',
  'maps:open',
  'file:save',
  'reading-list:add',
  'recipe-book:add',
  'wishlist:add',
  'bookmark:save',
  'url:open',
  'url:expand',
  'scan:verify',
  'copy',
  'search',
] as const;

export const ANALYSIS_ACTION_IDS = [...NEXT_STEP_ACTION_IDS, 'dismiss'] as const;
