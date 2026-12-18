import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenSession } from '../../auth/tokenSession.ts';
import { DecodeError } from '../../domain/decode.ts';
import { RemoteError } from '../../domain/remote.ts';
import { FakeGitHub, TEST_TOKEN, type Fault } from '../../test/fakeGitHub.ts';
import { decodeBase64, encodeBase64 } from './base64.ts';
import { GitHubStore } from './gitHubStore.ts';

// Everything in this file runs against an in-memory mock, never against GitHub.

const NOW = Date.parse('2026-03-10T16:00:00.000Z');
const PATH = 'sessions/2026/03/a.json';

let gitHub: FakeGitHub;
let store: GitHubStore;
const signal = () => new AbortController().signal;

beforeEach(() => {
  gitHub = new FakeGitHub();
  const session = new TokenSession();
  session.open(TEST_TOKEN);
  store = new GitHubStore(session, { fetch: gitHub.fetch, now: () => NOW });
});

const failure = async (promise: Promise<unknown>): Promise<RemoteError> => {
  const error: unknown = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  if (!(error instanceof RemoteError)) throw new Error(`Expected a RemoteError, got ${error}`);
  return error;
};

describe('base64', () => {
  it.each(['', 'plain', 'לחיצת חזה · 42.5 ק״ג', '💪 אימון', '﻿BOM'])('round-trips %j', (text) => {
    expect(encodeBase64(text)).toBe(Buffer.from(text, 'utf-8').toString('base64'));
    expect(decodeBase64(encodeBase64(text))).toBe(text);
  });

  it('accepts wrapped lines and rejects anything that is not UTF-8', () => {
    expect(decodeBase64('YWJj\nZGVm\n')).toBe('abcdef');
    expect(() => decodeBase64('/////w==')).toThrow(DecodeError);
    expect(() => decodeBase64('%%%')).toThrow(DecodeError);
  });
});

describe('connection check', () => {
  it('accepts the private data repository, even without any commit', async () => {
    await expect(store.check(signal())).resolves.toBeUndefined();
    gitHub.files.set('README.md', '# data');
    await expect(store.check(signal())).resolves.toBeUndefined();
  });

  it('refuses a public repository', async () => {
    gitHub.isPrivate = false;
    expect((await failure(store.check(signal()))).kind).toBe('not-private');
  });

  it('rejects a response without the documented fields', async () => {
    gitHub.faults.push({ method: 'GET', fault: { status: 200 } });
    expect((await failure(store.check(signal()))).kind).toBe('unexpected');
  });

  it('detects a token that can read metadata but no files', async () => {
    const request = vi.fn<typeof fetch>(async (input, init) =>
      String(input).includes('/git/trees/')
        ? new Response('{"message":"Resource not accessible by personal access token"}', {
            status: 403,
            headers: { 'X-RateLimit-Remaining': '4999' },
          })
        : gitHub.fetch(input, init),
    );
    const session = new TokenSession();
    session.open(TEST_TOKEN);
    const limited = new GitHubStore(session, { fetch: request, now: () => NOW });
    expect((await failure(limited.check(signal()))).kind).toBe('forbidden');
  });
});

describe('requests', () => {
  it('go only to the data repository, uncached, with the token in the header alone', async () => {
    const request = vi.fn<typeof fetch>(gitHub.fetch);
    const session = new TokenSession();
    session.open(TEST_TOKEN);
    const client = new GitHubStore(session, { fetch: request, now: () => NOW });
    await client.check(signal());
    await client.create(PATH, '{}', signal());
    await client.list(null, signal());

    expect(request.mock.calls.length).toBeGreaterThan(3);
    for (const [url, init] of request.mock.calls) {
      expect(String(url)).toMatch(
        /^https:\/\/api\.github\.com\/repos\/LIADN7\/workout-tracker-data(\/|$)/,
      );
      expect(String(url)).not.toContain(TEST_TOKEN);
      expect(String(init?.body)).not.toContain(TEST_TOKEN);
      expect(new Headers(init?.headers).get('Authorization')).toBe(`Bearer ${TEST_TOKEN}`);
      expect(init).toMatchObject({
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'manual',
      });
    }
  });

  it('create a file with exact Unicode content and no sha', async () => {
    const content = '{"he":"חתירה בישיבה"}\n';
    const sha = await store.create(PATH, content, signal());
    expect(gitHub.files.get(PATH)).toBe(content);
    expect(JSON.parse(gitHub.writes()[0]?.body ?? '')).not.toHaveProperty('sha');
    expect(await store.find(PATH, signal())).toEqual({ sha, content });
    expect(await store.read({ path: PATH, sha }, signal())).toBe(content);
  });

  it('never replace an existing file', async () => {
    gitHub.files.set(PATH, 'first');
    expect((await failure(store.create(PATH, 'second', signal()))).kind).toBe('rejected');
    expect(gitHub.files.get(PATH)).toBe('first');
  });

  it('report a missing file as null', async () => {
    expect(await store.find(PATH, signal())).toBeNull();
  });
});

describe('listing', () => {
  beforeEach(async () => {
    await store.check(signal());
  });

  it('returns only JSON files below sessions/ and programs/', async () => {
    gitHub.files.set('README.md', '# data');
    gitHub.files.set('other/2026/a.json', '{}');
    gitHub.files.set('sessions/2026/03/notes.txt', 'x');
    gitHub.files.set('programs/p-0123456789ab/notes.txt', 'x');
    gitHub.files.set('programs/p-0123456789ab/000001.json', '{}');
    gitHub.files.set(PATH, '{}');
    const listing = await store.list(null, signal());
    expect(listing?.files.map((file) => file.path).sort()).toEqual([
      'programs/p-0123456789ab/000001.json',
      PATH,
    ]);
  });

  it('is empty for a repository without commits', async () => {
    expect(await store.list(null, signal())).toEqual({ files: [], etag: null });
  });

  it('uses a conditional request and reports "unchanged"', async () => {
    gitHub.files.set(PATH, '{}');
    const first = await store.list(null, signal());
    expect(first?.etag).toBeTruthy();
    expect(await store.list(first?.etag ?? null, signal())).toBeNull();

    gitHub.files.set('sessions/2026/03/b.json', '{}');
    expect((await store.list(first?.etag ?? null, signal()))?.files).toHaveLength(2);
  });

  it('stays complete when GitHub truncates the recursive listing', async () => {
    const expected: string[] = [];
    for (let month = 1; month <= 12; month += 1) {
      for (const name of ['a', 'b', 'c']) {
        const path = `sessions/2026/${String(month).padStart(2, '0')}/${name}.json`;
        gitHub.files.set(path, `{"${month}":"${name}"}`);
        expected.push(path);
      }
    }
    // Program revisions are two levels down as well and must not be left out by the walk.
    for (const id of ['p-aaaaaaaaaaaa', 'p-bbbbbbbbbbbb']) {
      for (const number of ['000001', '000002']) {
        const path = `programs/${id}/${number}.json`;
        gitHub.files.set(path, `{"${id}":"${number}"}`);
        expected.push(path);
      }
    }
    gitHub.files.set('README.md', '# data');
    gitHub.files.set('other/deep/a.json', '{}');
    gitHub.treeLimit = 10;
    const listing = await store.list(null, signal());
    expect(listing?.files.map((file) => file.path).sort()).toEqual(expected.sort());
  });
});

describe('error classification', () => {
  const classify = async (fault: Fault) => {
    gitHub.faults.push({ method: 'PUT', fault });
    return failure(store.create(PATH, '{}', signal()));
  };

  it.each([
    [{ status: 401 }, 'unauthorized', false],
    [{ status: 403, headers: { 'X-RateLimit-Remaining': '12' } }, 'forbidden', false],
    [{ status: 404 }, 'not-found', false],
    [{ status: 409 }, 'conflict', false],
    [{ status: 422 }, 'rejected', false],
    [{ status: 418 }, 'unexpected', false],
    [{ status: 500 }, 'server', true],
    [{ status: 503 }, 'server', true],
    ['network', 'network', true],
    ['lost-response', 'network', true],
  ] satisfies [Fault, string, boolean][])('maps %j to %s', async (fault, kind, transient) => {
    expect(await classify(fault)).toMatchObject({ kind, transient });
  });

  it.each([
    [{ status: 429, headers: { 'Retry-After': '30' } }, 30],
    [{ status: 403, headers: { 'Retry-After': '120' } }, 120],
    [{ status: 429, headers: { 'Retry-After': '99999999999999' } }, 24 * 60 * 60],
    [
      {
        status: 403,
        headers: {
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': String(NOW / 1000 + 900),
        },
      },
      900,
    ],
    [{ status: 403, message: 'You have exceeded a secondary rate limit.' }, 60],
    [{ status: 429 }, 60],
  ] satisfies [Fault, number][])('waits as told by %j', async (fault, seconds) => {
    expect(await classify(fault)).toMatchObject({
      kind: 'rate-limited',
      transient: true,
      retryAt: NOW + seconds * 1000,
    });
  });

  it('maps a timeout', async () => {
    const timeout = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeout.signal);
    const session = new TokenSession();
    session.open(TEST_TOKEN);
    const client = new GitHubStore(session, {
      now: () => NOW,
      fetch: (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
          timeout.abort();
        }),
    });
    expect((await failure(client.create(PATH, '{}', signal()))).kind).toBe('timeout');
  });

  it('passes an abort by the caller through unchanged', async () => {
    const controller = new AbortController();
    controller.abort(new Error('disconnected'));
    await expect(store.create(PATH, '{}', controller.signal)).rejects.toThrow('disconnected');
  });

  it('never includes the token or response text in an error', async () => {
    gitHub.faults.push({ method: 'PUT', fault: { status: 500, message: 'internal detail' } });
    const error = await failure(store.create(PATH, '{}', signal()));
    expect(`${error.message} ${error.stack}`).not.toMatch(/internal detail|github_pat_/);
  });
});
