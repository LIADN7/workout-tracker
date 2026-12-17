/**
 * Registers the offline application-shell service worker.
 * Production builds only: the worker file does not exist in the dev server, and a worker there
 * would make hot reloading confusing. The scope is the app's base path, so other projects on the
 * same GitHub Pages origin are never affected.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  const baseUrl = import.meta.env.BASE_URL;
  const register = () => {
    navigator.serviceWorker
      .register(`${baseUrl}sw.js`, { scope: baseUrl, updateViaCache: 'none' })
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        // Downloads any exercise illustrations that are not available offline yet.
        registration.active?.postMessage({ type: 'cache-exercise-images' });
      })
      .catch((error: unknown) => {
        console.error('Service worker registration failed.', error);
      });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}
