import { spawn, ChildProcess, exec } from 'child_process';
import path from 'path';
import fs from 'fs/promises';
import os from 'os';
import { EventEmitter } from 'events';

export interface TamboLocalConfig {
  /** Path to tambo repo (default: ~/.auri/tambo) */
  tamboPath?: string;
  /** API port (default: 3001) */
  apiPort?: number;
  /** LLM provider for Tambo agent */
  llmProvider?: 'openai' | 'anthropic';
  /** LLM API key */
  llmApiKey?: string;
  /** Log level */
  logLevel?: 'debug' | 'info' | 'warn' | 'error';
  /** Auto-start on Auri launch */
  autoStart?: boolean;
}

export interface TamboStatus {
  running: boolean;
  ready: boolean;
  apiUrl: string | null;
  error: string | null;
  logs: string[];
}

/**
 * Service to manage local Tambo deployment
 * Handles starting, stopping, and monitoring the Tambo API
 */
export class TamboLocalService extends EventEmitter {
  private process: ChildProcess | null = null;
  private config: Required<TamboLocalConfig>;
  private status: TamboStatus = {
    running: false,
    ready: false,
    apiUrl: null,
    error: null,
    logs: [],
  };
  private maxLogs = 100;

  constructor(config: TamboLocalConfig = {}) {
    super();
    this.config = {
      tamboPath: config.tamboPath || path.join(os.homedir(), '.auri', 'tambo'),
      apiPort: config.apiPort || 3001,
      llmProvider: config.llmProvider || 'openai',
      llmApiKey: config.llmApiKey || process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY || '',
      logLevel: config.logLevel || 'info',
      autoStart: config.autoStart ?? false,
    };
  }

  /**
   * Check if Tambo is installed locally
   */
  async isInstalled(): Promise<boolean> {
    try {
      await fs.access(path.join(this.config.tamboPath, 'package.json'));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Check if Docker is available (required for Tambo DB)
   */
  async isDockerAvailable(): Promise<boolean> {
    return new Promise((resolve) => {
      exec('docker --version', (error) => {
        resolve(!error);
      });
    });
  }

  /**
   * Check if Tambo API is responding
   */
  async isApiReady(): Promise<boolean> {
    try {
      const response = await fetch(`http://localhost:${this.config.apiPort}/health`, {
        signal: AbortSignal.timeout(2000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Start the local Tambo API
   */
  async start(): Promise<void> {
    if (this.status.running) {
      console.log('[TamboLocal] Already running');
      return;
    }

    // Check prerequisites
    const installed = await this.isInstalled();
    if (!installed) {
      this.status.error = 'Tambo not installed. Run: auri setup-tambo';
      this.emit('error', this.status.error);
      throw new Error(this.status.error);
    }

    if (!this.config.llmApiKey) {
      this.status.error = 'No LLM API key configured. Set OPENAI_API_KEY or ANTHROPIC_API_KEY';
      this.emit('error', this.status.error);
      throw new Error(this.status.error);
    }

    this.log('Starting Tambo API...');
    this.status.running = true;
    this.status.error = null;

    // Start the Tambo API process
    this.process = spawn('npm', ['run', 'start:api'], {
      cwd: this.config.tamboPath,
      env: {
        ...process.env,
        PORT: String(this.config.apiPort),
        NODE_ENV: 'production',
        // LLM configuration
        LLM_PROVIDER: this.config.llmProvider,
        OPENAI_API_KEY: this.config.llmProvider === 'openai' ? this.config.llmApiKey : '',
        ANTHROPIC_API_KEY: this.config.llmProvider === 'anthropic' ? this.config.llmApiKey : '',
        // Logging
        LOG_LEVEL: this.config.logLevel,
      },
      shell: true,
    });

    // Capture stdout
    this.process.stdout?.on('data', (data) => {
      const message = data.toString().trim();
      this.log(message);
      this.emit('log', message);

      // Check if API is ready
      if (message.includes('Listening') || message.includes('started')) {
        this.status.ready = true;
        this.status.apiUrl = `http://localhost:${this.config.apiPort}`;
        this.emit('ready', this.status.apiUrl);
      }
    });

    // Capture stderr
    this.process.stderr?.on('data', (data) => {
      const message = data.toString().trim();
      this.log(`[ERROR] ${message}`);
      this.emit('log', `[ERROR] ${message}`);
    });

    // Handle process exit
    this.process.on('exit', (code) => {
      this.log(`Tambo process exited with code ${code}`);
      this.status.running = false;
      this.status.ready = false;
      this.process = null;
      this.emit('exit', code);
    });

    this.process.on('error', (error) => {
      this.status.error = error.message;
      this.status.running = false;
      this.emit('error', error);
    });

    // Wait for API to be ready (with timeout)
    await this.waitForReady(30000);
  }

  /**
   * Wait for API to become ready
   */
  private async waitForReady(timeout = 30000): Promise<void> {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (await this.isApiReady()) {
        this.status.ready = true;
        this.status.apiUrl = `http://localhost:${this.config.apiPort}`;
        this.log('Tambo API is ready');
        return;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error('Tambo API failed to start within timeout');
  }

  /**
   * Stop the local Tambo API
   */
  async stop(): Promise<void> {
    if (!this.process) {
      return;
    }

    this.log('Stopping Tambo API...');
    this.process.kill('SIGTERM');

    // Wait for graceful shutdown
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        if (this.process) {
          this.process.kill('SIGKILL');
        }
        resolve();
      }, 5000);

      this.process?.on('exit', () => {
        clearTimeout(timeout);
        resolve();
      });
    });

    this.status.running = false;
    this.status.ready = false;
    this.status.apiUrl = null;
    this.process = null;
    this.log('Tambo API stopped');
  }

  /**
   * Restart the Tambo API
   */
  async restart(): Promise<void> {
    await this.stop();
    await this.start();
  }

  /**
   * Get current status
   */
  getStatus(): TamboStatus {
    return { ...this.status };
  }

  /**
   * Get API URL if ready
   */
  getApiUrl(): string | null {
    return this.status.ready ? this.status.apiUrl : null;
  }

  /**
   * Get recent logs
   */
  getLogs(): string[] {
    return [...this.status.logs];
  }

  /**
   * Add log entry
   */
  private log(message: string): void {
    const timestamp = new Date().toISOString();
    const entry = `[${timestamp}] ${message}`;
    this.status.logs.push(entry);

    // Keep logs bounded
    if (this.status.logs.length > this.maxLogs) {
      this.status.logs.shift();
    }

    console.log(`[TamboLocal] ${message}`);
  }
}

// Singleton instance
let tamboLocalService: TamboLocalService | null = null;

/**
 * Get the Tambo local service instance
 */
export function getTamboLocalService(config?: TamboLocalConfig): TamboLocalService {
  if (!tamboLocalService) {
    tamboLocalService = new TamboLocalService(config);
  }
  return tamboLocalService;
}
