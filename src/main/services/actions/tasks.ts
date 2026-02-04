import { clipboard } from 'electron';

export interface TaskItem {
  text: string;
  completed: boolean;
  priority?: 'low' | 'medium' | 'high';
}

export interface TasksPayload {
  title?: string;
  items: TaskItem[];
  dueDate?: string;
}

/**
 * Format tasks as a plain text list
 */
function formatTasksAsText(payload: TasksPayload): string {
  const lines: string[] = [];

  if (payload.title) {
    lines.push(payload.title);
    lines.push('─'.repeat(payload.title.length));
  }

  if (payload.dueDate) {
    lines.push(`Due: ${payload.dueDate}`);
    lines.push('');
  }

  for (const item of payload.items) {
    const checkbox = item.completed ? '✓' : '☐';
    const priority = item.priority ? ` [${item.priority}]` : '';
    lines.push(`${checkbox} ${item.text}${priority}`);
  }

  const completed = payload.items.filter(i => i.completed).length;
  const total = payload.items.length;
  lines.push('');
  lines.push(`Progress: ${completed}/${total} completed`);

  return lines.join('\n');
}

/**
 * Format tasks as Markdown
 */
function formatTasksAsMarkdown(payload: TasksPayload): string {
  const lines: string[] = [];

  if (payload.title) {
    lines.push(`## ${payload.title}`);
    lines.push('');
  }

  if (payload.dueDate) {
    lines.push(`**Due:** ${payload.dueDate}`);
    lines.push('');
  }

  for (const item of payload.items) {
    const checkbox = item.completed ? '[x]' : '[ ]';
    const priority = item.priority ? ` *(${item.priority})*` : '';
    lines.push(`- ${checkbox} ${item.text}${priority}`);
  }

  return lines.join('\n');
}

/**
 * Create tasks - copies to clipboard in a formatted list
 */
export async function createTasks(payload: TasksPayload): Promise<{ message: string; format: string }> {
  if (!payload.items || payload.items.length === 0) {
    throw new Error('No tasks to create');
  }

  // Format as markdown for better compatibility
  const text = formatTasksAsMarkdown(payload);
  clipboard.writeText(text);

  const taskCount = payload.items.length;
  const completedCount = payload.items.filter(i => i.completed).length;

  return {
    message: `${taskCount} tasks copied to clipboard! (${completedCount} completed)`,
    format: 'markdown',
  };
}
