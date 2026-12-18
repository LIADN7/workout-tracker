import type { RequestAuthorizer } from '../../auth/tokenSession.ts';
import { DATA_REPOSITORY } from '../../domain/dataRepository.ts';
import { DecodeError, isRecord } from '../../domain/decode.ts';
import {
  RemoteError,
  type RemoteFile,
  type RemoteListing,
  type RemoteStore,
} from '../../domain/remote.ts';
import { decodeBase64, encodeBase64 } from './base64.ts';

const API = `https://api.github.com/repos/${DATA_REPOSITORY}`;
const API_VERSION = '2022-11-28';
const TIMEOUT_MS = 20_000;
/** GitHub asks clients to wait at least a minute when a limit gives no other hint. */
const DEFAULT_LIMIT_WAIT_MS = 60_000;
/** Far above any real limit; keeps a nonsensical header from breaking timers and dates. */
const MAX_LIMIT_WAIT_MS = 24 * 60 * 60_000;
/** The top-level directories of the data repository that this app reads and writes. */
const DIRECTORIES = ['sessions', 'programs'];

type Options = { fetch: typeof fetch; now: () => number };
type ApiRequest = { method?: 'GET' | 'PUT'; body?: unknown; etag?: string | null };
type ApiResponse = { status: number; body: unknown; etag: string | null };
type TreeEntry = RemoteFile & { type: string };

const text = (value: unknown, key: string): string => {
  const field = isRecord(value) ? value[key] : undefined;
  if (typeof field !== 'string') throw new RemoteError('unexpected');
  return field;
};

/** GitHub REST client for the workout repository. All knowledge of the API lives here. */
export class GitHubStore implements RemoteStore {
  #branch: string | null = null;

  constructor(
    private readonly authorizer: RequestAuthorizer,
    private readonly options: Options,
  ) {}

  async check(signal: AbortSignal): Promise<void> {
    this.#branch = null;
    const { body } = await this.#request('', {}, signal);
    if (text(body, 'full_name').toLowerCase() !== DATA_REPOSITORY.toLowerCase()) {
      throw new RemoteError('not-found');
    }
    if (!isRecord(body) || body['private'] !== true) throw new RemoteError('not-private');
    this.#branch = text(body, 'default_branch');
    // Metadata is readable without the Contents permission, so prove that files are, too.
    await this.#tree(this.#branch, false, signal);
  }

  async list(etag: string | null, signal: AbortSignal): Promise<RemoteListing | null> {
    if (this.#branch === null) throw new Error('check() must succeed first.');
    const root = await this.#tree(this.#branch, true, signal, etag);
    if (root === null) return null;
    const entries = root.truncated
      ? await this.#walk(this.#branch, signal)
      : root.entries.filter(({ path }) => DIRECTORIES.some((name) => path.startsWith(`${name}/`)));
    return {
      files: entries
        .filter(({ type, path }) => type === 'blob' && path.endsWith('.json'))
        .map(({ path, sha }) => ({ path, sha })),
      etag: root.etag,
    };
  }

  async read(file: RemoteFile, signal: AbortSignal): Promise<string> {
    const { body } = await this.#request(`/git/blobs/${encodeURIComponent(file.sha)}`, {}, signal);
    return this.#content(body);
  }

  async find(
    path: string,
    signal: AbortSignal,
  ): Promise<{ sha: string; content: string | null } | null> {
    let body: unknown;
    try {
      ({ body } = await this.#request(`/contents/${path}`, {}, signal));
    } catch (error) {
      if (error instanceof RemoteError && error.kind === 'not-found') return null;
      throw error;
    }
    const sha = text(body, 'sha');
    try {
      return { sha, content: this.#content(body) };
    } catch (error) {
      if (error instanceof DecodeError) return { sha, content: null };
      throw error;
    }
  }

  async create(path: string, content: string, signal: AbortSignal): Promise<string> {
    // Without `sha` GitHub only creates: it refuses the request if the file already exists.
    const { body } = await this.#request(
      `/contents/${path}`,
      {
        method: 'PUT',
        body: { message: `Add ${path}`, content: encodeBase64(content) },
      },
      signal,
    );
    return text(isRecord(body) ? body['content'] : undefined, 'sha');
  }

  #content(body: unknown): string {
    // GitHub leaves the content of very large files out. No workout is remotely that large.
    if (text(body, 'encoding') !== 'base64') throw new DecodeError('content', 'is not included');
    return decodeBase64(text(body, 'content'));
  }

  /** One git tree. `null` means unchanged since `etag`; a repository without commits is empty. */
  async #tree(
    reference: string,
    recursive: boolean,
    signal: AbortSignal,
    etag: string | null = null,
  ): Promise<{ entries: TreeEntry[]; truncated: boolean; etag: string | null } | null> {
    const path = `/git/trees/${encodeURIComponent(reference)}${recursive ? '?recursive=1' : ''}`;
    let response: ApiResponse;
    try {
      response = await this.#request(path, { etag }, signal);
    } catch (error) {
      if (error instanceof RemoteError && error.kind === 'conflict') {
        return { entries: [], truncated: false, etag: null };
      }
      throw error;
    }
    if (response.status === 304) return null;
    const { body } = response;
    if (!isRecord(body) || !Array.isArray(body['tree'])) throw new RemoteError('unexpected');
    return {
      entries: body['tree'].map((entry: unknown) => ({
        path: text(entry, 'path'),
        sha: text(entry, 'sha'),
        type: text(entry, 'type'),
      })),
      truncated: body['truncated'] === true,
      etag: response.etag,
    };
  }

  /**
   * Complete listing for a repository that is too large for one recursive response: descends from
   * the root one directory at a time. A listing that is still cut off is an error, never a result.
   */
  async #walk(branch: string, signal: AbortSignal): Promise<TreeEntry[]> {
    const files: TreeEntry[] = [];
    const visit = async (reference: string, prefix: string) => {
      const tree = await this.#tree(reference, false, signal);
      if (!tree || tree.truncated) throw new RemoteError('unexpected');
      for (const entry of tree.entries) {
        const path = `${prefix}${entry.path}`;
        if (prefix === '' && !DIRECTORIES.includes(path)) continue;
        if (entry.type === 'tree') await visit(entry.sha, `${path}/`);
        else files.push({ ...entry, path });
      }
    };
    await visit(branch, '');
    return files;
  }

  async #request(path: string, request: ApiRequest, signal: AbortSignal): Promise<ApiResponse> {
    const headers = new Headers({
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': API_VERSION,
    });
    if (request.etag) headers.set('If-None-Match', request.etag);
    if (request.body !== undefined) headers.set('Content-Type', 'application/json');
    this.authorizer.authorize(headers);

    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    let response: Response;
    let body: unknown;
    try {
      response = await this.options.fetch(`${API}${path}`, {
        method: request.method ?? 'GET',
        headers,
        signal: AbortSignal.any([signal, timeout]),
        // Private data stays out of the HTTP cache, and nothing but the token identifies the user.
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'manual',
        ...(request.body === undefined ? {} : { body: JSON.stringify(request.body) }),
      });
      body = await readJson(response);
    } catch (error) {
      if (signal.aborted) throw signal.reason;
      if (error instanceof RemoteError) throw error;
      throw new RemoteError(timeout.aborted ? 'timeout' : 'network');
    }
    if (response.ok || response.status === 304) {
      return { status: response.status, body, etag: response.headers.get('ETag') };
    }
    throw this.#classify(response, body);
  }

  #classify(response: Response, body: unknown): RemoteError {
    // A renamed or moved repository answers with a redirect, which is not followed.
    if (response.type === 'opaqueredirect') return new RemoteError('not-found');
    switch (response.status) {
      case 401:
        return new RemoteError('unauthorized');
      case 403:
      case 429:
        return this.#isRateLimit(response, body)
          ? new RemoteError('rate-limited', this.#retryAt(response.headers))
          : new RemoteError('forbidden');
      case 301:
      case 404:
        return new RemoteError('not-found');
      case 408:
        return new RemoteError('timeout');
      case 409:
        return new RemoteError('conflict');
      case 422:
        return new RemoteError('rejected');
      default:
        return new RemoteError(response.status >= 500 ? 'server' : 'unexpected');
    }
  }

  /** GitHub reports exhausted limits with 403 as well, so the status alone is not enough. */
  #isRateLimit({ status, headers }: Response, body: unknown): boolean {
    const message = isRecord(body) ? body['message'] : undefined;
    return (
      status === 429 ||
      headers.has('Retry-After') ||
      headers.get('X-RateLimit-Remaining') === '0' ||
      (typeof message === 'string' && /rate limit/i.test(message))
    );
  }

  #retryAt(headers: Headers): number {
    const now = this.options.now();
    const latest = now + MAX_LIMIT_WAIT_MS;
    const seconds = Number(headers.get('Retry-After') ?? NaN);
    if (seconds >= 0) return Math.min(now + seconds * 1000, latest);
    const reset = Number(headers.get('X-RateLimit-Reset') ?? NaN) * 1000;
    if (headers.get('X-RateLimit-Remaining') === '0' && reset > now) return Math.min(reset, latest);
    return now + DEFAULT_LIMIT_WAIT_MS;
  }
}

/** Error responses may have no JSON body; a successful one without valid JSON is unexpected. */
async function readJson(response: Response): Promise<unknown> {
  if (response.status === 304 || response.type === 'opaqueredirect') return null;
  const content = await response.text();
  try {
    return JSON.parse(content);
  } catch {
    if (response.ok) throw new RemoteError('unexpected');
    return null;
  }
}
