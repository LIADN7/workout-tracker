import { cleanup, configure } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';

// Finishing a workout runs several IndexedDB transactions (fake-indexeddb). With all test files
// running in parallel this occasionally took longer than the default 1 s wait. A longer wait changes
// no assertion; a missing element still fails the test.
configure({ asyncUtilTimeout: 3000 });

// jsdom has no pointer events: a minimal one carries the fields that the drag handling reads.
if (!('PointerEvent' in window)) {
  class TestPointerEvent extends MouseEvent {
    readonly pointerId: number;
    readonly pointerType: string;
    constructor(
      type: string,
      init: MouseEventInit & { pointerId?: number; pointerType?: string } = {},
    ) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
      this.pointerType = init.pointerType ?? 'mouse';
    }
  }
  Object.defineProperty(window, 'PointerEvent', { value: TestPointerEvent, configurable: true });
}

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
