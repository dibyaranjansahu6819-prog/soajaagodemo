import React from 'react';
import ReactDOM from 'react-dom/client';
import { ThemeProvider } from 'next-themes';
import App from './App';

// Theme: one next-themes provider for the whole public site + member dashboard.
// The first paint is handled by /theme-init.js (same storage key), so next-themes' own
// inline <script> is rendered as an inert data block — it never runs on the client anyway.
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      storageKey="jaago_theme"
      themes={['light', 'dark']}
      scriptProps={{ type: 'application/json' }}
    >
      <App />
    </ThemeProvider>
  </React.StrictMode>,
);
