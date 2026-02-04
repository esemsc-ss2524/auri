import { useState, useEffect, useRef } from 'react';
import type { TamboLocalStatus } from '../../shared/types';

interface TamboDebugPanelProps {
  isOpen: boolean;
  onToggle: () => void;
}

/**
 * Debug panel for local Tambo agent logging
 * Shows real-time logs and status of the local Tambo API
 */
export function TamboDebugPanel({ isOpen, onToggle }: TamboDebugPanelProps) {
  const [status, setStatus] = useState<TamboLocalStatus>({
    running: false,
    ready: false,
    apiUrl: null,
    error: null,
  });
  const [logs, setLogs] = useState<string[]>([]);
  const [isLocalEnabled, setIsLocalEnabled] = useState(false);
  const logsEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll logs
  useEffect(() => {
    if (logsEndRef.current && isOpen) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, isOpen]);

  // Check if local Tambo is enabled and subscribe to updates
  useEffect(() => {
    if (!window.auriAPI?.tambo) return;

    // Check initial state
    window.auriAPI.tambo.isLocalEnabled().then(setIsLocalEnabled);
    window.auriAPI.tambo.getStatus().then(setStatus);
    window.auriAPI.tambo.getLogs().then(setLogs);

    // Subscribe to status changes
    const unsubStatus = window.auriAPI.tambo.onStatusChange((newStatus) => {
      setStatus(newStatus);
    });

    // Subscribe to new logs
    const unsubLog = window.auriAPI.tambo.onLog((log) => {
      setLogs((prev) => [...prev.slice(-99), log]); // Keep last 100 logs
    });

    return () => {
      unsubStatus();
      unsubLog();
    };
  }, []);

  const handleStart = async () => {
    if (!window.auriAPI?.tambo) return;
    const result = await window.auriAPI.tambo.start();
    if (!result.success) {
      console.error('Failed to start Tambo:', result.error);
    }
  };

  const handleStop = async () => {
    if (!window.auriAPI?.tambo) return;
    const result = await window.auriAPI.tambo.stop();
    if (!result.success) {
      console.error('Failed to stop Tambo:', result.error);
    }
  };

  const handleClearLogs = () => {
    setLogs([]);
  };

  if (!isLocalEnabled) {
    return null;
  }

  return (
    <>
      {/* Toggle button */}
      <button
        className={`debug-toggle ${isOpen ? 'open' : ''} ${status.ready ? 'ready' : status.running ? 'starting' : 'stopped'}`}
        onClick={onToggle}
        title="Toggle Tambo Debug Panel"
      >
        <span className="debug-icon">🔧</span>
        <span className="debug-status-dot" />
      </button>

      {/* Debug panel */}
      {isOpen && (
        <div className="debug-panel">
          <div className="debug-header">
            <h3>Local Tambo</h3>
            <div className="debug-controls">
              {!status.running ? (
                <button className="debug-btn start" onClick={handleStart}>
                  Start
                </button>
              ) : (
                <button className="debug-btn stop" onClick={handleStop}>
                  Stop
                </button>
              )}
              <button className="debug-btn clear" onClick={handleClearLogs}>
                Clear
              </button>
            </div>
          </div>

          <div className="debug-status">
            <div className={`status-indicator ${status.ready ? 'ready' : status.running ? 'starting' : 'stopped'}`}>
              {status.ready ? '● Ready' : status.running ? '◐ Starting...' : '○ Stopped'}
            </div>
            {status.apiUrl && (
              <div className="status-url">{status.apiUrl}</div>
            )}
            {status.error && (
              <div className="status-error">{status.error}</div>
            )}
          </div>

          <div className="debug-logs">
            {logs.length === 0 ? (
              <div className="logs-empty">No logs yet</div>
            ) : (
              logs.map((log, index) => (
                <div key={index} className={`log-entry ${log.includes('[ERROR]') ? 'error' : ''}`}>
                  {log}
                </div>
              ))
            )}
            <div ref={logsEndRef} />
          </div>
        </div>
      )}
    </>
  );
}
