import fs from 'fs/promises';
import os from 'os';
import path from 'path';

export function getAuriDataDir(): string {
  return path.join(os.homedir(), '.auri');
}

export async function ensureAuriDataDir(): Promise<string> {
  const dir = getAuriDataDir();
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

function safeJsonStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return JSON.stringify({ error: 'Failed to serialize value' });
  }
}

function safeCollectionFileName(fileName: string): string {
  const base = path.basename(fileName);
  const sanitized = base.replace(/[^a-zA-Z0-9_.-]/g, '');
  const normalized = sanitized || 'collection.jsonl';
  return normalized.endsWith('.jsonl') ? normalized : `${normalized}.jsonl`;
}

export async function appendToJsonlCollection(
  fileName: string,
  entry: Record<string, unknown>,
): Promise<string> {
  const dir = await ensureAuriDataDir();
  const safeName = safeCollectionFileName(fileName);
  const DEFAULT_MAX_BYTES = 10 * 1024 * 1024; // 10MB
  const basePath = path.join(dir, safeName);
  let filePath = basePath;

  try {
    const stat = await fs.stat(basePath);
    if (stat.isFile() && stat.size > DEFAULT_MAX_BYTES) {
      const ext = path.extname(basePath) || '.jsonl';
      const stem = path.basename(basePath, ext);
      filePath = path.join(dir, `${stem}-${Date.now()}${ext}`);
    }
  } catch {
    // File does not exist yet
  }

  const enriched: Record<string, unknown> = {
    ...entry,
    createdAt: new Date().toISOString(),
  };

  await fs.appendFile(filePath, `${safeJsonStringify(enriched)}\n`, 'utf8');
  return filePath;
}

export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}
