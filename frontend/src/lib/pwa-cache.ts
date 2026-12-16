export const MEDIA_CACHE_NAME = 'kitvault-media';
export const CLEAR_MEDIA_CACHE_MESSAGE = 'kitvault:clear-media-cache';

export async function clearMediaCache(): Promise<void> {
  try {
    if (typeof caches !== 'undefined') {
      await caches.delete(MEDIA_CACHE_NAME);
    }
  } catch {
    // Cache Storage non disponibile: nessuna cache locale da rimuovere.
  }
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.controller?.postMessage({ type: CLEAR_MEDIA_CACHE_MESSAGE });
    }
  } catch {
    // Service worker non disponibile o già terminato.
  }
}
