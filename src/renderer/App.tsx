import React, { useState, useEffect } from 'react';
import type { ScreenshotData, OverlayStatus } from '../shared/types';

export function App() {
  const [screenshot, setScreenshot] = useState<ScreenshotData | null>(null);
  const [status, setStatus] = useState<OverlayStatus>('loading');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Check if we have the Auri API (running in Electron)
    if (typeof window.auriAPI !== 'undefined') {
      console.log('Auri API available, listening for screenshots...');

      const unsubscribe = window.auriAPI.onScreenshot((data) => {
        console.log('Screenshot received:', data);
        setScreenshot(data);
        setStatus('ready');
      });

      return () => {
        unsubscribe();
      };
    } else {
      console.log('Auri API not available (running in browser)');
    }
  }, []);

  const handleClose = () => {
    if (typeof window.auriAPI !== 'undefined') {
      window.auriAPI.closeOverlay();
    }
  };

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="header-title">
          <span className="logo">✨</span>
          <h1>Auri</h1>
        </div>
        <button className="close-button" onClick={handleClose} title="Close">
          ×
        </button>
      </header>

      <main className="app-body">
        {status === 'loading' && (
          <div className="status-message">
            <div className="spinner"></div>
            <p>Initializing Auri...</p>
          </div>
        )}

        {status === 'ready' && screenshot && (
          <div className="screenshot-info">
            <h2>Screenshot Detected</h2>
            <p className="path">{screenshot.path}</p>
            <p className="timestamp">
              {new Date(screenshot.timestamp).toLocaleString()}
            </p>
          </div>
        )}

        {status === 'ready' && !screenshot && (
          <div className="welcome-message">
            <h2>Welcome to Auri</h2>
            <p>
              Take a screenshot to get started. Auri will analyze the content
              and suggest actions.
            </p>
            <div className="feature-list">
              <div className="feature">
                <span className="feature-icon">📅</span>
                <span>Events → Calendar</span>
              </div>
              <div className="feature">
                <span className="feature-icon">✅</span>
                <span>Checklists → Tasks</span>
              </div>
              <div className="feature">
                <span className="feature-icon">🧾</span>
                <span>Receipts → Expenses</span>
              </div>
              <div className="feature">
                <span className="feature-icon">📚</span>
                <span>Notes → Flashcards</span>
              </div>
            </div>
          </div>
        )}

        {status === 'error' && error && (
          <div className="error-message">
            <span className="error-icon">⚠️</span>
            <p>{error}</p>
            <button onClick={() => setStatus('ready')}>Retry</button>
          </div>
        )}
      </main>

      <footer className="app-footer">
        <span className="version">Auri v0.1.0</span>
      </footer>
    </div>
  );
}
