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
  mediaVersion: 'm1',
  media: [`${BASE}exercises/a-1.svg`, `${BASE}exercises/b-1.svg`],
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
  const add = vi.fn<(request: FakeCacheRequest) => Promise<void>>(() => Promise.resolve());
  const put = vi.fn<(request: unknown, response: Response) => Promise<void>>(() =>
    Promise.resolve(),
  );
  const cachedEntries: { url: string }[] = [];
  const cacheStore = new Map<string, Response>();
  const caches = {
    open: vi.fn(() =>
      Promise.resolve({ addAll, add, put, keys: () => Promise.resolve(cachedEntries) }),
    ),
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

  const waitUntil = vi.fn();

  const dispatchMessage = async (data: unknown) => {
    waitUntil.mockClear();
    handlers['message']?.({ data, waitUntil });
    await waitUntil.mock.calls[0]?.[0];
  };

  /** Dispatches a fetch event and returns the promise given to respondWith, or undefined. */
  const dispatchFetch = (req: FakeRequest) => {
    const respondWith = vi.fn();
    handlers['fetch']?.({ request: req, respondWith, waitUntil });
    return respondWith.mock.calls[0]?.[0] as Promise<Response> | undefined;
  };

  /** Dispatches a lifecycle event and waits for the promise passed to waitUntil. */
  const dispatchLifecycle = async (type: 'install' | 'activate') => {
    waitUntil.mockClear();
    handlers[type]?.({ waitUntil });
    await waitUntil.mock.calls[0]?.[0];
  };

  return {
    caches,
    addAll,
    add,
    put,
    cachedEntries,
    dispatchMessage,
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
        'workout-tracker-media-m0',
        'workout-tracker-media-m1',
        'some-other-project-cache',
      ]);
      await sw.dispatchLifecycle('activate');

      expect(sw.caches.delete.mock.calls.map(([name]) => name)).toEqual([
        'workout-tracker-shell-v0',
        'workout-tracker-media-m0',
      ]);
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

    it('serves the cached shell when the request hangs, but waits if nothing is cached', async () => {
      vi.useFakeTimers();
      try {
        let answer: (response: Response) => void = () => undefined;
        sw.fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
        const uncached = sw.dispatchFetch(navigation());
        await vi.advanceTimersByTimeAsync(10_000);
        const late = new Response('late');
        answer(late);
        expect(await uncached).toBe(late);

        const shell = new Response('cached shell');
        sw.cacheStore.set(`${BASE}index.html`, shell);
        sw.fetchMock.mockReturnValue(new Promise(() => undefined));
        const cached = sw.dispatchFetch(navigation());
        await vi.advanceTimersByTimeAsync(4000);
        expect(await cached).toBe(shell);
      } finally {
        vi.useRealTimers();
      }
    });

    it('prefers the cached shell over a server error, but not over other answers', async () => {
      const shell = new Response('cached shell');
      sw.cacheStore.set(`${BASE}index.html`, shell);
      sw.fetchMock.mockResolvedValue(new Response('down', { status: 503 }));
      expect(await sw.dispatchFetch(navigation())).toBe(shell);

      const missing = new Response('not here', { status: 404 });
      sw.fetchMock.mockResolvedValue(missing);
      expect(await sw.dispatchFetch(navigation())).toBe(missing);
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

  describe('exercise illustrations', () => {
    const picture = () => request(`${ORIGIN}${BASE}exercises/a-1.svg`);

    it('are not part of the shell installation', async () => {
      await sw.dispatchLifecycle('install');
      expect(sw.add).not.toHaveBeenCalled();
      const requests = sw.addAll.mock.calls[0]?.[0] as FakeCacheRequest[];
      expect(requests.some((r) => r.url.includes('/exercises/'))).toBe(false);
    });

    it('downloads only the missing ones on request and tolerates failures', async () => {
      sw.cachedEntries.push({ url: `${ORIGIN}${BASE}exercises/a-1.svg` });
      sw.add.mockRejectedValue(new TypeError('offline'));
      await sw.dispatchMessage({ type: 'cache-exercise-images' });
      expect(sw.caches.open).toHaveBeenCalledWith('workout-tracker-media-m1');
      expect(sw.add.mock.calls.map(([r]) => r.url)).toEqual([`${BASE}exercises/b-1.svg`]);
    });

    it('ignores unrelated messages', async () => {
      await sw.dispatchMessage({ type: 'something-else' });
      expect(sw.caches.open).not.toHaveBeenCalled();
    });

    it('are served from the cache, or fetched once and stored', async () => {
      const cached = new Response('cached');
      sw.caches.match.mockResolvedValueOnce(cached);
      expect(await sw.dispatchFetch(picture())).toBe(cached);
      expect(sw.fetchMock).not.toHaveBeenCalled();

      sw.fetchMock.mockResolvedValue(new Response('network'));
      const response = await sw.dispatchFetch(picture());
      expect(await response?.text()).toBe('network');
      await vi.waitFor(() => expect(sw.put).toHaveBeenCalledTimes(1));
    });

    it('does not store error responses', async () => {
      sw.fetchMock.mockResolvedValue(new Response('missing', { status: 404 }));
      expect((await sw.dispatchFetch(picture()))?.status).toBe(404);
      expect(sw.put).not.toHaveBeenCalled();
    });
  });
});
