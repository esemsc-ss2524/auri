import { clipboard, shell } from 'electron';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

export interface Flashcard {
  front: string;
  back: string;
  tags?: string[];
}

export interface FlashcardsPayload {
  topic?: string;
  cards: Flashcard[];
  source?: string;
}

/**
 * Format flashcards as plain text
 */
function formatFlashcardsAsText(payload: FlashcardsPayload): string {
  const lines: string[] = [];

  if (payload.topic) {
    lines.push(`Topic: ${payload.topic}`);
    lines.push('═'.repeat(40));
    lines.push('');
  }

  payload.cards.forEach((card, index) => {
    lines.push(`Card ${index + 1}:`);
    lines.push(`Q: ${card.front}`);
    lines.push(`A: ${card.back}`);
    if (card.tags && card.tags.length > 0) {
      lines.push(`Tags: ${card.tags.join(', ')}`);
    }
    lines.push('');
  });

  if (payload.source) {
    lines.push(`Source: ${payload.source}`);
  }

  return lines.join('\n');
}

/**
 * Format flashcards as Anki-compatible TSV
 * Format: front\tback\ttags
 */
function formatFlashcardsAsAnki(payload: FlashcardsPayload): string {
  const lines: string[] = [];

  for (const card of payload.cards) {
    const front = card.front.replace(/\t/g, ' ').replace(/\n/g, '<br>');
    const back = card.back.replace(/\t/g, ' ').replace(/\n/g, '<br>');
    const tags = card.tags ? card.tags.join(' ') : '';
    lines.push(`${front}\t${back}\t${tags}`);
  }

  return lines.join('\n');
}

/**
 * Format flashcards as Markdown
 */
function formatFlashcardsAsMarkdown(payload: FlashcardsPayload): string {
  const lines: string[] = [];

  if (payload.topic) {
    lines.push(`# ${payload.topic}`);
    lines.push('');
  }

  payload.cards.forEach((card, index) => {
    lines.push(`## Card ${index + 1}`);
    lines.push('');
    lines.push(`**Q:** ${card.front}`);
    lines.push('');
    lines.push(`**A:** ${card.back}`);
    lines.push('');
    if (card.tags && card.tags.length > 0) {
      lines.push(`*Tags: ${card.tags.join(', ')}*`);
      lines.push('');
    }
    lines.push('---');
    lines.push('');
  });

  if (payload.source) {
    lines.push(`*Source: ${payload.source}*`);
  }

  return lines.join('\n');
}

/**
 * Export flashcards - copies to clipboard and saves as file
 */
export async function exportFlashcards(payload: FlashcardsPayload): Promise<{ message: string; filePath?: string; format: string }> {
  if (!payload.cards || payload.cards.length === 0) {
    throw new Error('No flashcards to export');
  }

  // Copy markdown format to clipboard
  const markdown = formatFlashcardsAsMarkdown(payload);
  clipboard.writeText(markdown);

  // Save Anki-compatible TSV file
  const ankiContent = formatFlashcardsAsAnki(payload);
  const tempDir = os.tmpdir();
  const fileName = `auri-flashcards-${Date.now()}.txt`;
  const filePath = path.join(tempDir, fileName);

  await fs.writeFile(filePath, ankiContent, 'utf-8');

  return {
    message: `${payload.cards.length} flashcards exported! Copied to clipboard and saved as Anki-compatible file.`,
    filePath,
    format: 'anki-tsv',
  };
}
