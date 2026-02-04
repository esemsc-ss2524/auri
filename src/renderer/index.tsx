import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { SharedStateProvider } from './contexts/SharedStateContext';
import './styles.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element not found');
}

const root = createRoot(container);
root.render(
  <React.StrictMode>
    <SharedStateProvider>
      <App />
    </SharedStateProvider>
  </React.StrictMode>
);

console.log('Auri renderer loaded');
