// Starts the React app, the service worker (offline and updates) and the install prompt.
// Concept: a PWA. After the first visit the app shell opens straight from the cache.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { checkOfflineFiles, detectModelCrash } from './agent/offline-status';
import { countVisit } from './lib/install';
import { startUpdates } from './lib/update';
import './styles/tokens.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Register the service worker and watch for new versions; count this launch for the install banner.
startUpdates();
countVisit();
detectModelCrash();
checkOfflineFiles().catch(() => undefined);
