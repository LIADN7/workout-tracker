import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Runs the real service worker source against fakes of the worker globals, so the routing rules
// (what is intercepted and what is deliberately ignored) are covered without a browser.

const ORIGIN = 'https://liadn7.github.io';
const BASE = '/workout-tracker/';
const CONFIG = {
  cacheVersion: 'v1',
  base: BASE,
  precache: [BASE, `${BASE}index.html`, `${BASE}assets/app.js`],
};

type Handler = (event: unknown) => void;
type FakeRequest = {
  method: string;
  url: string;
  mode: string;
  headers: { has: (name: string) => boolean };
};

class FakeCacheRequest {
  constructor(
    readonly url: string,
    readonly init: unknown,
  ) {}
}

function request(url: string, options: Partial<FakeRequest> & { authorization?: boolean } = {}) {
  const { authorization = false, ...rest } = options;
  return {
    method: 'GET',
    url,
    mode: 'no-cors',
    headers: { has: (name: string) => authorization && name.toLowerCase() === 'authorization' },
    ...rest,
  } as FakeRequest;
}

function setup() {
  const handlers: Record<string, Handler> = {};
  const skipWaiting = vi.fn(() => Promise.resolve());
  const claim = vi.fn(() => Promise.resolve());
  const addAll = vi.fn<(requests: unknown[]) => Promise<void>>(() => Promise.resolve());
  const cacheStore = new Map<string, Response>();
  const caches = {
    open: vi.fn(() => Promise.resolve({ addAll })),
    keys: vi.fn(() => Promise.resolve<string[]>([])),
    delete: vi.fn<(name: string) => Promise<boolean>>(() => Promise.resolve(true)),
    match: vi.fn((key: unknown) => Promise.resolve(cacheStore.get(String(key)))),
  };
  const fetchMock = vi.fn<(request: unknown) => Promise<Response>>();
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, handler: Handler) => {
      handlers[type] = handler;
    },
    skipWaiting,
    clients: { claim },
  };

  const source = readFileSync(resolve(process.cwd(), 'src/service-worker/sw.js'), 'utf-8');
  new Function('self', 'caches', 'fetch', 'Request', 'SW_CONFIG', source)(
    self,
    caches,
    fetchMock,
    FakeCacheRequest,
    CONFIG,
  );

  /** Dispatches a fetch event and returns the promise given to respondWith, or undefined. */
  const dispatchFetch = (req: FakeRequest) => {
    const respondWith = vi.fn();
    handlers['fetch']?.({ request: req, respondWith });
    return respondWith.mock.calls[0]?.[0] as Promise<Response> | undefined;
  };

  /** Dispatches a lifecycle event and waits for the promise passed to waitUntil. */
  const dispatchLifecycle = async (type: 'install' | 'activate') => {
    const waitUntil = vi.fn();
    handlers[type]?.({ waitUntil });
    await waitUntil.mock.calls[0]?.[0];
  };

  return {
    caches,
    addAll,
    skipWaiting,
    claim,
    fetchMock,
    cacheStore,
    dispatchFetch,
    dispatchLifecycle,
  };
}

describe('service worker', () => {
  let sw: ReturnType<typeof setup>;
  beforeEach(() => {
    sw = setup();
  });

  describe('install', () => {
    it('precaches the shell into a versioned cache, bypassing the HTTP cache, then activates', async () => {
      await sw.dispatchLifecycle('install');

      expect(sw.caches.open).toHaveBeenCalledWith('workout-tracker-shell-v1');
      const requests = sw.addAll.mock.calls[0]?.[0] as FakeCacheRequest[];
      expect(requests.map((r) => r.url)).toEqual(CONFIG.precache);
      expect(requests.every((r) => JSON.stringify(r.init) === '{"cache":"reload"}')).toBe(true);
      expect(sw.skipWaiting).toHaveBeenCalled();
    });
  });

  describe('activate', () => {
    it("deletes only this app's old caches and claims clients", async () => {
      sw.caches.keys.mockResolvedValue([
        'workout-tracker-shell-v0',
        'workout-tracker-shell-v1',
        'some-other-project-cache',
      ]);
      await sw.dispatchLifecycle('activate');

      expect(sw.caches.delete).toHaveBeenCalledTimes(1);
      expect(sw.caches.delete).toHaveBeenCalledWith('workout-tracker-shell-v0');
      expect(sw.claim).toHaveBeenCalled();
    });
  });

  describe('fetch: requests that must be left alone', () => {
    it.each([
      ['cross-origin API requests', request('https://api.github.com/repos/x/y/contents/a.json')],
      ['same-origin requests outside the base path', request(`${ORIGIN}/other-project/app.js`)],
      ['non-GET requests', request(`${ORIGIN}${BASE}index.html`, { method: 'PUT' })],
      [
        'requests that carry an Authorization header',
        request(`${ORIGIN}${BASE}assets/app.js`, { authorization: true }),
      ],
      ['in-scope files that are not part of the precache', request(`${ORIGIN}${BASE}data.json`)],
    ])('does not intercept %s', (_label, req) => {
      expect(sw.dispatchFetch(req)).toBeUndefined();
    });
  });

  describe('fetch: navigation', () => {
    const navigation = () => request(`${ORIGIN}${BASE}`, { mode: 'navigate' });

    it('serves the network response when online, revalidating the HTTP cache', async () => {
      const online = new Response('fresh');
      const req = navigation();
      sw.fetchMock.mockResolvedValue(online);
      expect(await sw.dispatchFetch(req)).toBe(online);
      expect(sw.fetchMock).toHaveBeenCalledWith(req, { cache: 'no-cache' });
    });

    it('falls back to the cached shell when offline', async () => {
      const shell = new Response('cached shell');
      sw.cacheStore.set(`${BASE}index.html`, shell);
      sw.fetchMock.mockRejectedValue(new TypeError('offline'));
      expect(await sw.dispatchFetch(navigation())).toBe(shell);
      expect(sw.caches.match).toHaveBeenCalledWith(`${BASE}index.html`, {
        cacheName: 'workout-tracker-shell-v1',
      });
    });

    it('surfaces the network error when offline and nothing is cached', async () => {
      sw.fetchMock.mockRejectedValue(new TypeError('offline'));
      await expect(sw.dispatchFetch(navigation())).rejects.toThrow('offline');
    });
  });

  describe('fetch: precached assets', () => {
    const asset = () => request(`${ORIGIN}${BASE}assets/app.js`);

    it('serves from the cache without touching the network', async () => {
      const cached = new Response('cached asset');
      sw.cacheStore.set(String(asset()), cached);
      sw.caches.match.mockResolvedValueOnce(cached);
      expect(await sw.dispatchFetch(asset())).toBe(cached);
      expect(sw.fetchMock).not.toHaveBeenCalled();
    });

    it('falls back to the network when the cache has no entry', async () => {
      const network = new Response('network asset');
      sw.caches.match.mockResolvedValueOnce(undefined);
      sw.fetchMock.mockResolvedValue(network);
      expect(await sw.dispatchFetch(asset())).toBe(network);
    });
  });
});
