import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Services } from '../features/shared/services.ts';
import { App } from './App.tsx';

/** Mounts the application into the given element and returns the React root. */
export function mountApp(rootElement: HTMLElement | null, services: Services): Root {
  if (!rootElement) {
    throw new Error('Mount element #root was not found in index.html.');
  }

  const root = createRoot(rootElement);
  root.render(
    <StrictMode>
      <App services={services} />
    </StrictMode>,
  );
  return root;
}
