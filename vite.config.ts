import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { contentSecurityPolicyPlugin } from './tools/contentSecurityPolicyPlugin.ts';
import { serviceWorkerPlugin } from './tools/serviceWorkerPlugin.ts';

// The app is served from https://liadn7.github.io/workout-tracker/ (GitHub Pages project site).
// The same base is used for dev, build and preview so that URL handling is identical in every
// environment and base-path mistakes surface locally instead of only in production.
export default defineConfig({
  base: '/workout-tracker/',
  plugins: [react(), contentSecurityPolicyPlugin(), serviceWorkerPlugin()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'tools/**/*.test.ts'],
    setupFiles: ['src/test/setup.ts'],
    restoreMocks: true,
    // The component tests drive IndexedDB and the whole app; a loaded machine needs more than 5 s.
    testTimeout: 15_000,
  },
});
