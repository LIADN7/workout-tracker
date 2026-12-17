import { describe, expect, it } from 'vitest';
import { createUnloadGuard } from './unloadGuard.ts';

const leave = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe('createUnloadGuard', () => {
  it('asks before leaving only while active', () => {
    const guard = createUnloadGuard();
    expect(leave()).toBe(false);
    guard(true);
    guard(true);
    expect(leave()).toBe(true);
    guard(false);
    expect(leave()).toBe(false);
  });
});
