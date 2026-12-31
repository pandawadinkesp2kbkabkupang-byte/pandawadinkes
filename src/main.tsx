import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { FirebaseErrorBoundary } from './firebase/FirebaseErrorBoundary.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    try {
      const key = 'pandawa_preload_retry';
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1');
        window.location.reload();
      }
    } catch {
      window.location.reload();
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FirebaseErrorBoundary>
      <App />
    </FirebaseErrorBoundary>
  </StrictMode>
);

if (typeof window !== 'undefined') {
  const win = window as Window & {
    __PANDAWA_MOUNTED__?: boolean;
    __pandawaBootCleanup?: () => void;
  };
  win.__PANDAWA_MOUNTED__ = true;
  win.__pandawaBootCleanup?.();
  try {
    sessionStorage.removeItem('pandawa_preload_retry');
    sessionStorage.removeItem('pandawa_boot_retry');
    const url = new URL(window.location.href);
    if (url.searchParams.has('_cb')) {
      url.searchParams.delete('_cb');
      const cleanedUrl = url.pathname + (url.search ? url.search : '') + url.hash;
      window.history.replaceState(null, '', cleanedUrl);
    }
  } catch {
    // Ignore storage/history restrictions inside sandboxed iframes
  }
}
