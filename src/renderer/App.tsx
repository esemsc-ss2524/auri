import { useState, useEffect } from 'react';
import type { ScreenshotData, OverlayStatus } from '../shared/types';

export function App() {
  const [screenshot, setScreenshot] = useState<ScreenshotData | null>(null);
  const [status, setStatus] = useState<OverlayStatus>('loading');

  useEffect(() => {
    // Check if we have the Auri API (running in Electron)
    if (typeof window.auriAPI !== 'undefined') {
      console.log('Auri overlay ready, waiting for screenshot data...');

      const unsubscribe = window.auriAPI.onScreenshot((data) => {
        console.log('Screenshot received:', data);
        setScreenshot(data);
        setStatus('analyzing');

        // TODO: Phase 4 - Send to LLM for analysis
        // For now, simulate a brief analysis delay then show ready state
        setTimeout(() => {
          setStatus('ready');
        }, 1000);
      });

      return () => {
        unsubscribe();
      };
    } else {
      console.log('Auri API not available (running in browser)');
      setStatus('ready');
    }
  }, []);

  const handleClose = () => {
    if (typeof window.auriAPI !== 'undefined') {
      window.auriAPI.closeOverlay();
    }
  };

  // Get just the filename from the path
  const getFilename = (filepath: string) => {
    return filepath.split('/').pop() || filepath;
  };

  return (
    <div className="overlay-container">
      {/* Draggable header */}
      <header className="overlay-header">
        <div className="header-title">
          <span className="logo">✨</span>
          <span className="title">Auri</span>
        </div>
        <button className="close-button" onClick={handleClose} title="Close (Esc)">
          ×
        </button>
      </header>

      {/* Main content */}
      <main className="overlay-body">
        {status === 'loading' && (
          <div className="status-message">
            <div className="spinner" />
            <p>Waiting for screenshot...</p>
          </div>
        )}

        {status === 'analyzing' && screenshot && (
          <div className="status-message">
            <div className="spinner" />
            <p>Analyzing screenshot...</p>
            <span className="filename">{getFilename(screenshot.path)}</span>
          </div>
        )}

        {status === 'ready' && screenshot && (
          <div className="screenshot-content">
            <div className="screenshot-header">
              <span className="icon">📸</span>
              <h2>Screenshot Captured</h2>
            </div>

            <div className="screenshot-details">
              <div className="detail-row">
                <span className="label">File:</span>
                <span className="value filename">{getFilename(screenshot.path)}</span>
              </div>
              <div className="detail-row">
                <span className="label">Time:</span>
                <span className="value">{new Date(screenshot.timestamp).toLocaleTimeString()}</span>
              </div>
            </div>

            <div className="screenshot-path">
              <code>{screenshot.path}</code>
            </div>

            {/* Placeholder for Phase 4+ - LLM Analysis Results */}
            <div className="analysis-placeholder">
              <p>🔮 Analysis coming in Phase 4...</p>
              <p className="hint">LLM will classify this as: Event, Checklist, Receipt, or Note</p>
            </div>

            {/* Action buttons */}
            <div className="action-buttons">
              <button className="btn btn-secondary" onClick={handleClose}>
                Dismiss
              </button>
              <button className="btn btn-primary" disabled>
                Process (Phase 4)
              </button>
            </div>
          </div>
        )}

        {status === 'ready' && !screenshot && (
          <div className="status-message">
            <span className="icon">📷</span>
            <p>No screenshot data received</p>
            <button className="btn btn-secondary" onClick={handleClose}>
              Close
            </button>
          </div>
        )}

        {status === 'error' && (
          <div className="error-message">
            <span className="icon">⚠️</span>
            <p>Something went wrong</p>
            <button className="btn btn-secondary" onClick={handleClose}>
              Close
            </button>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="overlay-footer">
        <span className="hint">Press Esc to close</span>
      </footer>
    </div>
  );
}
