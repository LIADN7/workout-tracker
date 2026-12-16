import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { App } from './App.tsx';

/** Mounts the application into the given element and returns the React root. */
export function mountApp(rootElement: HTMLElement | null): Root {
  if (!rootElement) {
    throw new Error('Mount element #root was not found in index.html.');
  }

  const root = createRoot(rootElement);
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  return root;
}
