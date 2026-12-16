import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Testing Library only auto-registers cleanup when test globals are enabled; we keep globals off.
afterEach(() => {
  cleanup();
});
