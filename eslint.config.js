import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Keeps the layer directions of docs/architecture.md: `files` may not import from `layers`. */
const layer = (files, layers) => ({
  files: [files],
  ignores: ['**/*.test.{ts,tsx}'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: layers.map((name) => (name === 'react' ? 'react*' : `**/${name}/**`)),
            message: 'This import breaks the layer rules in docs/architecture.md.',
          },
        ],
      },
    ],
  },
});

const OUTER_LAYERS = ['react', 'app', 'components', 'features', 'navigation', 'test'];
const SERVICES = ['application', 'auth', 'sync'];

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'playwright-report', 'test-results'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    files: ['*.config.{js,ts}', 'tools/**/*.ts', 'e2e/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    // Runs in a ServiceWorkerGlobalScope; SW_CONFIG is prepended by tools/serviceWorkerPlugin.ts.
    files: ['src/service-worker/sw.js'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.serviceworker, SW_CONFIG: 'readonly' },
    },
  },
  layer('src/domain/**', [...OUTER_LAYERS, ...SERVICES, 'content', 'data', 'platform']),
  layer('src/data/**', [...OUTER_LAYERS, 'application', 'sync', 'content', 'platform']),
  layer('src/auth/**', [...OUTER_LAYERS, 'application', 'sync', 'content', 'data', 'domain']),
  layer('src/sync/**', [...OUTER_LAYERS, 'content', 'data', 'platform']),
  layer('src/application/**', [...OUTER_LAYERS, 'auth', 'sync', 'content', 'data']),
  layer('src/components/**', ['app', 'application', 'content', 'data', 'domain', 'features']),
  layer('src/features/**', ['app', 'content', 'data', 'test']),
  // Must stay last: disables stylistic rules that conflict with Prettier.
  prettier,
);
