import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerServiceWorker } from './registerServiceWorker.ts';

function stubServiceWorker() {
  const register = vi.fn(() => Promise.resolve({}));
  vi.stubGlobal('navigator', { ...navigator, serviceWorker: { register } });
  return register;
}

describe('registerServiceWorker', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('does nothing outside production builds', () => {
    vi.stubEnv('PROD', false);
    const register = stubServiceWorker();
    registerServiceWorker();
    expect(register).not.toHaveBeenCalled();
  });

  it('does nothing when the browser has no service worker support', () => {
    vi.stubEnv('PROD', true);
    vi.stubGlobal('navigator', {});
    expect(() => registerServiceWorker()).not.toThrow();
  });

  it('registers sw.js scoped to the base path in production', () => {
    vi.stubEnv('PROD', true);
    vi.stubEnv('BASE_URL', '/workout-tracker/');
    const register = stubServiceWorker();
    registerServiceWorker();
    expect(register).toHaveBeenCalledWith('/workout-tracker/sw.js', {
      scope: '/workout-tracker/',
      updateViaCache: 'none',
    });
  });

  it('logs registration failures instead of throwing', async () => {
    vi.stubEnv('PROD', true);
    const failure = new Error('blocked');
    const register = vi.fn(() => Promise.reject(failure));
    vi.stubGlobal('navigator', { serviceWorker: { register } });
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    registerServiceWorker();
    await vi.waitFor(() => expect(logged).toHaveBeenCalledWith(expect.any(String), failure));
  });
});
