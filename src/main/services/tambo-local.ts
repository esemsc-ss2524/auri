import { spawn, ChildProcess, exec } from 'child_process';
import path from 'path';
import fs from 'fs/promises';
import os from 'os';
import { EventEmitter } from 'events';

export interface TamboLocalConfig {
  /** Path to auri config (default: ~/.auri) */
  auriPath?: string;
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
  mode: 'docker' | 'source' | null;
}

/**
 * Service to manage local Tambo deployment
 * Supports both Docker and source-based setups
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
    mode: null,
  };
  private maxLogs = 100;
  private healthCheckInterval: NodeJS.Timeout | null = null;

  constructor(config: TamboLocalConfig = {}) {
    super();
    const auriPath = config.auriPath || path.join(os.homedir(), '.auri');
    this.config = {
      auriPath,
      apiPort: config.apiPort || 3001,
      llmProvider: config.llmProvider || 'openai',
      llmApiKey: config.llmApiKey || process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY || '',
      logLevel: config.logLevel || 'info',
      autoStart: config.autoStart ?? false,
    };
  }

  /**
   * Check if Docker setup exists
   */
  async hasDockerSetup(): Promise<boolean> {
    try {
      await fs.access(path.join(this.config.auriPath, 'docker-compose.yml'));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Check if source setup exists
   */
  async hasSourceSetup(): Promise<boolean> {
    try {
      await fs.access(path.join(this.config.auriPath, 'tambo', 'package.json'));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Check if Docker is running
   */
  async isDockerRunning(): Promise<boolean> {
    return new Promise((resolve) => {
      exec('docker info', (error) => {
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
   * Detect the best way to run Tambo
   */
  async detectMode(): Promise<'docker' | 'source' | null> {
    // Prefer Docker if available
    const hasDocker = await this.hasDockerSetup();
    const dockerRunning = await this.isDockerRunning();

    if (hasDocker && dockerRunning) {
      return 'docker';
    }

    // Fall back to source
    const hasSource = await this.hasSourceSetup();
    if (hasSource) {
      return 'source';
    }

    return null;
  }

  /**
   * Start the local Tambo API
   */
  async start(): Promise<void> {
    if (this.status.running) {
      this.log('Already running');
      return;
    }

    // Detect mode
    const mode = await this.detectMode();
    if (!mode) {
      this.status.error = 'Tambo not installed. Run: ./scripts/setup-tambo-local.sh';
      this.emit('error', this.status.error);
      throw new Error(this.status.error);
    }

    this.status.mode = mode;
    this.log(`Starting Tambo in ${mode} mode...`);

    try {
      if (mode === 'docker') {
        await this.startDocker();
      } else {
        await this.startSource();
      }

      // Start health check
      this.startHealthCheck();
    } catch (error) {
      this.status.error = error instanceof Error ? error.message : 'Failed to start';
      this.status.running = false;
      this.emit('error', this.status.error);
      throw error;
    }
  }

  /**
   * Start using Docker Compose
   */
  private async startDocker(): Promise<void> {
    this.log('Starting via Docker Compose...');
    this.status.running = true;
    this.status.error = null;

    this.process = spawn('docker', ['compose', 'up'], {
      cwd: this.config.auriPath,
      shell: true,
    });

    this.setupProcessHandlers();
    await this.waitForReady(60000); // Docker may take longer to start
  }

  /**
   * Start from source
   */
  private async startSource(): Promise<void> {
    const tamboPath = path.join(this.config.auriPath, 'tambo');

    if (!this.config.llmApiKey) {
      throw new Error('No LLM API key configured. Edit ~/.auri/tambo/.env');
    }

    this.log('Starting from source...');
    this.status.running = true;
    this.status.error = null;

    // Determine the start command
    const packageJson = JSON.parse(
      await fs.readFile(path.join(tamboPath, 'package.json'), 'utf-8')
    );
    const scripts = packageJson.scripts || {};

    let startCommand = 'start';
    if (scripts['start:api']) {
      startCommand = 'start:api';
    } else if (scripts['dev']) {
      startCommand = 'dev';
    }

    this.process = spawn('npm', ['run', startCommand], {
      cwd: tamboPath,
      env: {
        ...process.env,
        PORT: String(this.config.apiPort),
        NODE_ENV: 'production',
        NODE_OPTIONS: '--max-old-space-size=2048',
        LLM_PROVIDER: this.config.llmProvider,
        OPENAI_API_KEY: this.config.llmProvider === 'openai' ? this.config.llmApiKey : '',
        ANTHROPIC_API_KEY: this.config.llmProvider === 'anthropic' ? this.config.llmApiKey : '',
        LOG_LEVEL: this.config.logLevel,
      },
      shell: true,
    });

    this.setupProcessHandlers();
    await this.waitForReady(30000);
  }

  /**
   * Setup stdout/stderr handlers for the process
   */
  private setupProcessHandlers(): void {
    if (!this.process) return;

    this.process.stdout?.on('data', (data) => {
      const message = data.toString().trim();
      if (message) {
        this.log(message);
        this.emit('log', message);

        // Check if API is ready
        if (message.toLowerCase().includes('listening') ||
            message.toLowerCase().includes('started') ||
            message.toLowerCase().includes('ready')) {
          this.status.ready = true;
          this.status.apiUrl = `http://localhost:${this.config.apiPort}`;
          this.emit('ready', this.status.apiUrl);
        }
      }
    });

    this.process.stderr?.on('data', (data) => {
      const message = data.toString().trim();
      if (message) {
        this.log(`[ERROR] ${message}`);
        this.emit('log', `[ERROR] ${message}`);
      }
    });

    this.process.on('exit', (code) => {
      this.log(`Process exited with code ${code}`);
      this.status.running = false;
      this.status.ready = false;
      this.status.apiUrl = null;
      this.process = null;
      this.stopHealthCheck();
      this.emit('exit', code);
    });

    this.process.on('error', (error) => {
      this.status.error = error.message;
      this.status.running = false;
      this.stopHealthCheck();
      this.emit('error', error);
    });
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
        this.emit('ready', this.status.apiUrl);
        return;
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    throw new Error('Tambo API failed to start within timeout');
  }

  /**
   * Start periodic health checks
   */
  private startHealthCheck(): void {
    this.stopHealthCheck();
    this.healthCheckInterval = setInterval(async () => {
      const wasReady = this.status.ready;
      const isReady = await this.isApiReady();

      if (wasReady && !isReady) {
        this.log('API became unhealthy');
        this.status.ready = false;
        this.emit('unhealthy');
      } else if (!wasReady && isReady) {
        this.log('API became healthy');
        this.status.ready = true;
        this.status.apiUrl = `http://localhost:${this.config.apiPort}`;
        this.emit('ready', this.status.apiUrl);
      }
    }, 10000);
  }

  /**
   * Stop health checks
   */
  private stopHealthCheck(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }
  }

  /**
   * Stop the local Tambo API
   */
  async stop(): Promise<void> {
    this.stopHealthCheck();

    if (this.status.mode === 'docker') {
      await this.stopDocker();
    } else if (this.process) {
      await this.stopSource();
    }

    this.status.running = false;
    this.status.ready = false;
    this.status.apiUrl = null;
    this.status.mode = null;
    this.log('Tambo stopped');
  }

  /**
   * Stop Docker Compose
   */
  private async stopDocker(): Promise<void> {
    this.log('Stopping Docker containers...');

    // Kill the compose process
    if (this.process) {
      this.process.kill('SIGTERM');
    }

    // Also run docker compose down
    return new Promise((resolve) => {
      exec('docker compose down', { cwd: this.config.auriPath }, () => {
        this.process = null;
        resolve();
      });
    });
  }

  /**
   * Stop source process
   */
  private async stopSource(): Promise<void> {
    if (!this.process) return;

    this.log('Stopping process...');
    this.process.kill('SIGTERM');

    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        if (this.process) {
          this.process.kill('SIGKILL');
        }
        this.process = null;
        resolve();
      }, 5000);

      this.process?.on('exit', () => {
        clearTimeout(timeout);
        this.process = null;
        resolve();
      });
    });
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
    const timestamp = new Date().toISOString().split('T')[1].split('.')[0];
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
