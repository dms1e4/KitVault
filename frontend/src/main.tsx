import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './index.css';

registerSW({
  immediate: true,
  onNeedRefresh() {
    // L'app usa autoUpdate: il nuovo service worker prende il controllo al prossimo avvio.
  },
  onOfflineReady() {
    // Le risorse statiche minime sono in cache.
  },
});

const container = document.getElementById('root');
if (!container) throw new Error('Elemento root non trovato');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
