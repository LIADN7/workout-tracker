import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';

beforeEach(() => {
  // jsdom implements neither scrolling nor modal dialogs; real browsers cover both in e2e tests.
  window.scrollTo = () => undefined;
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.open = false;
  };
});

// Testing Library only auto-registers cleanup when test globals are enabled; we keep globals off.
afterEach(() => {
  cleanup();
  location.hash = '';
});
