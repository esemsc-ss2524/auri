import { watch, type FSWatcher } from 'chokidar';
import path from 'path';
import os from 'os';
import fs from 'fs';

export interface WatcherOptions {
  /** Callback when a new screenshot is detected */
  onNewScreenshot: (filePath: string) => void;
  /** Debounce time in milliseconds (default: 500) */
  debounceMs?: number;
  /** Custom watch path (default: ~/Pictures/Screenshots) */
  watchPath?: string;
}

export interface ScreenshotWatcher {
  /** Stop watching for screenshots */
  close: () => Promise<void>;
  /** Get the path being watched */
  getWatchPath: () => string;
}

// Supported image extensions
const SUPPORTED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];

/**
 * Creates a file watcher that monitors the screenshots directory
 * and calls the callback when new screenshots are detected.
 */
export function createScreenshotWatcher(options: WatcherOptions): ScreenshotWatcher {
  const {
    onNewScreenshot,
    debounceMs = 500,
    watchPath = path.join(os.homedir(), 'Pictures', 'Screenshots'),
  } = options;

  // Ensure the watch directory exists
  if (!fs.existsSync(watchPath)) {
    console.log(`Screenshots directory does not exist, creating: ${watchPath}`);
    fs.mkdirSync(watchPath, { recursive: true });
  }

  console.log(`Watching for screenshots in: ${watchPath}`);

  // Track recently processed files to avoid duplicates
  const recentlyProcessed = new Map<string, number>();

  // Clean up old entries periodically
  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [filePath, timestamp] of recentlyProcessed.entries()) {
      if (now - timestamp > 10000) { // 10 seconds
        recentlyProcessed.delete(filePath);
      }
    }
  }, 5000);

  const watcher: FSWatcher = watch(watchPath, {
    // Ignore dotfiles and non-image files
    ignored: (filePath: string) => {
      const basename = path.basename(filePath);
      // Allow directories
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        return false;
      }
      // Ignore dotfiles
      if (basename.startsWith('.')) {
        return true;
      }
      // Only watch supported image extensions
      const ext = path.extname(filePath).toLowerCase();
      return !SUPPORTED_EXTENSIONS.includes(ext);
    },
    persistent: true,
    ignoreInitial: true, // Don't process existing files on startup
    awaitWriteFinish: {
      stabilityThreshold: debounceMs, // Wait for file to finish writing
      pollInterval: 100,
    },
    depth: 0, // Only watch the immediate directory, not subdirectories
  });

  watcher.on('add', (filePath: string) => {
    const now = Date.now();
    const absolutePath = path.resolve(filePath);

    // Check if we recently processed this file
    const lastProcessed = recentlyProcessed.get(absolutePath);
    if (lastProcessed && now - lastProcessed < debounceMs * 2) {
      console.log(`Skipping duplicate event for: ${absolutePath}`);
      return;
    }

    // Mark as processed
    recentlyProcessed.set(absolutePath, now);

    console.log(`New screenshot detected: ${absolutePath}`);
    onNewScreenshot(absolutePath);
  });

  watcher.on('error', (error: unknown) => {
    console.error('Screenshot watcher error:', error);
  });

  watcher.on('ready', () => {
    console.log('Screenshot watcher ready');
  });

  return {
    close: async () => {
      clearInterval(cleanupInterval);
      await watcher.close();
      console.log('Screenshot watcher closed');
    },
    getWatchPath: () => watchPath,
  };
}
