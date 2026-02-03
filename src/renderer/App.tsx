import { useState, useEffect } from 'react';
import type { ScreenshotData, OverlayStatus, AnalysisResult, Action } from '../shared/types';

// Icons for different classification types
const TYPE_ICONS: Record<string, string> = {
  event: '📅',
  checklist: '✅',
  receipt: '🧾',
  note: '📚',
  unknown: '📄',
};

const TYPE_LABELS: Record<string, string> = {
  event: 'Event Detected',
  checklist: 'Checklist Detected',
  receipt: 'Receipt Detected',
  note: 'Study Notes Detected',
  unknown: 'Content Analyzed',
};

export function App() {
  const [screenshot, setScreenshot] = useState<ScreenshotData | null>(null);
  const [status, setStatus] = useState<OverlayStatus>('loading');
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  useEffect(() => {
    // Check if we have the Auri API (running in Electron)
    if (typeof window.auriAPI !== 'undefined') {
      console.log('Auri overlay ready, waiting for screenshot data...');

      const unsubscribe = window.auriAPI.onScreenshot(async (data) => {
        console.log('Screenshot received:', data);
        setScreenshot(data);
        setStatus('analyzing');
        setError(null);
        setAnalysis(null);
        setActionMessage(null);

        try {
          // Call LLM for analysis
          const result = await window.auriAPI.analyzeScreenshot(data.path);

          if (result.success && result.data) {
            console.log('Analysis result:', result.data);
            setAnalysis(result.data);
            setStatus('ready');
          } else {
            console.error('Analysis failed:', result.error);
            setError(result.error || 'Analysis failed');
            setStatus('error');
          }
        } catch (err) {
          console.error('Analysis error:', err);
          setError(err instanceof Error ? err.message : 'Unknown error');
          setStatus('error');
        }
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

  const handleAction = async (action: Action) => {
    if (!window.auriAPI || !analysis) return;

    if (action.id === 'dismiss') {
      handleClose();
      return;
    }

    setStatus('executing');
    setActionMessage(null);

    try {
      const result = await window.auriAPI.executeAction(action.id, analysis.props);

      if (result.success) {
        setStatus('success');
        const message = (result.data as { message?: string })?.message || 'Action completed!';
        setActionMessage(message);

        // Auto-close after success
        setTimeout(() => {
          handleClose();
        }, 1500);
      } else {
        setError(result.error || 'Action failed');
        setStatus('error');
      }
    } catch (err) {
      console.error('Action error:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
      setStatus('error');
    }
  };

  // Get just the filename from the path
  const getFilename = (filepath: string) => {
    return filepath.split('/').pop() || filepath;
  };

  // Render props based on classification type
  const renderAnalysisContent = () => {
    if (!analysis) return null;

    const { classification, props } = analysis;
    const type = classification.type;

    switch (type) {
      case 'event':
        return (
          <div className="analysis-content">
            {props.title && <div className="prop-item prop-title">{props.title as string}</div>}
            {props.date && (
              <div className="prop-item">
                <span className="prop-label">Date:</span>
                <span className="prop-value">{props.date as string}</span>
              </div>
            )}
            {props.time && (
              <div className="prop-item">
                <span className="prop-label">Time:</span>
                <span className="prop-value">{props.time as string}</span>
              </div>
            )}
            {props.location && (
              <div className="prop-item">
                <span className="prop-label">Location:</span>
                <span className="prop-value">{props.location as string}</span>
              </div>
            )}
            {props.description && (
              <div className="prop-item prop-description">{props.description as string}</div>
            )}
          </div>
        );

      case 'checklist':
        return (
          <div className="analysis-content">
            {props.title && <div className="prop-item prop-title">{props.title as string}</div>}
            {Array.isArray(props.items) && (
              <ul className="checklist-items">
                {(props.items as Array<{ text: string; completed: boolean }>).map((item, i) => (
                  <li key={i} className={item.completed ? 'completed' : ''}>
                    <span className="check">{item.completed ? '✓' : '○'}</span>
                    <span className="text">{item.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );

      case 'receipt':
        return (
          <div className="analysis-content">
            {props.merchant && <div className="prop-item prop-title">{props.merchant as string}</div>}
            {props.total !== undefined && (
              <div className="prop-item prop-total">
                <span className="currency">{(props.currency as string) || '$'}</span>
                <span className="amount">{(props.total as number).toFixed(2)}</span>
              </div>
            )}
            {props.date && (
              <div className="prop-item">
                <span className="prop-label">Date:</span>
                <span className="prop-value">{props.date as string}</span>
              </div>
            )}
            {Array.isArray(props.items) && props.items.length > 0 && (
              <div className="receipt-items">
                {(props.items as Array<{ name: string; price: number }>).slice(0, 3).map((item, i) => (
                  <div key={i} className="receipt-item">
                    <span className="name">{item.name}</span>
                    <span className="price">${item.price.toFixed(2)}</span>
                  </div>
                ))}
                {props.items.length > 3 && (
                  <div className="more-items">+{props.items.length - 3} more items</div>
                )}
              </div>
            )}
          </div>
        );

      case 'note':
        return (
          <div className="analysis-content">
            {props.topic && <div className="prop-item prop-title">{props.topic as string}</div>}
            {Array.isArray(props.cards) && (
              <div className="flashcards-preview">
                <div className="flashcard-count">{props.cards.length} flashcards generated</div>
                {(props.cards as Array<{ front: string; back: string }>).slice(0, 2).map((card, i) => (
                  <div key={i} className="flashcard-preview">
                    <div className="question">Q: {card.front}</div>
                    <div className="answer">A: {card.back}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      default:
        return (
          <div className="analysis-content">
            {props.summary && <div className="prop-item">{props.summary as string}</div>}
            {props.extractedText && (
              <div className="extracted-text">{(props.extractedText as string).slice(0, 200)}...</div>
            )}
          </div>
        );
    }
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
            <p>Analyzing with Gemini...</p>
            <span className="filename">{getFilename(screenshot.path)}</span>
          </div>
        )}

        {status === 'executing' && (
          <div className="status-message">
            <div className="spinner" />
            <p>Processing...</p>
          </div>
        )}

        {status === 'success' && (
          <div className="status-message success">
            <span className="icon">✓</span>
            <p>{actionMessage || 'Success!'}</p>
          </div>
        )}

        {status === 'ready' && analysis && (
          <div className="analysis-result">
            <div className="analysis-header">
              <span className="type-icon">{TYPE_ICONS[analysis.classification.type]}</span>
              <div className="type-info">
                <h2>{TYPE_LABELS[analysis.classification.type]}</h2>
                <span className="confidence">
                  {Math.round(analysis.classification.confidence * 100)}% confidence
                </span>
              </div>
            </div>

            {renderAnalysisContent()}

            {/* Action buttons */}
            <div className="action-buttons">
              {analysis.suggestedActions.map((action) => (
                <button
                  key={action.id}
                  className={`btn btn-${action.type}`}
                  onClick={() => handleAction(action)}
                >
                  {action.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {status === 'ready' && !analysis && screenshot && (
          <div className="status-message">
            <span className="icon">📷</span>
            <p>No analysis data</p>
            <button className="btn btn-secondary" onClick={handleClose}>
              Close
            </button>
          </div>
        )}

        {status === 'error' && (
          <div className="error-message">
            <span className="icon">⚠️</span>
            <p>{error || 'Something went wrong'}</p>
            <div className="error-hint">
              {error?.includes('API') ? 'Check GEMINI_API_KEY is set' : 'Try taking another screenshot'}
            </div>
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
