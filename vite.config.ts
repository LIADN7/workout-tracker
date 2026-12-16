import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The app is served from https://liadn7.github.io/workout-tracker/ (GitHub Pages project site).
// The same base is used for dev, build and preview so that URL handling is identical in every
// environment and base-path mistakes surface locally instead of only in production.
export default defineConfig({
  base: '/workout-tracker/',
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    restoreMocks: true,
  },
});
