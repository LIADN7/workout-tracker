import { createHash } from 'node:crypto';

const PREFIX = '/repos/LIADN7/workout-tracker-data';
const ORIGIN = 'https://api.github.com';

export const TEST_TOKEN = 'github_pat_TEST_not_a_real_token';

export type FakeRequest = {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string | null;
};
export type FakeResponse = { status: number; headers: Record<string, string>; body: string };

/** What happens to one request instead of the normal behaviour. */
export type Fault =
  | 'network'
  /** The request is applied, but its response never arrives. */
  | 'lost-response'
  | { status: number; headers?: Record<string, string>; message?: string };

const sha1 = (kind: string, content: string) => {
  const bytes = Buffer.from(content, 'utf-8');
  return createHash('sha1').update(`${kind} ${bytes.length}\0`).update(bytes).digest('hex');
};

/**
 * In-memory stand-in for the GitHub endpoints the app uses. It mirrors behaviour that was verified
 * against the real API earlier: create 201, create over an existing file 422, ETag 304, 404 for an
 * invisible repository. It is a mock; passing tests do not prove that live GitHub works.
 */
export class FakeGitHub {
  readonly files = new Map<string, string>();
  readonly requests: FakeRequest[] = [];
  isPrivate = true;
  validToken = TEST_TOKEN;
  /** Faults for the next requests matching the method, in order. */
  readonly faults: { method: 'GET' | 'PUT'; fault: Fault }[] = [];
  /** Entries per recursive listing before GitHub starts truncating. */
  treeLimit = Infinity;

  readonly fetch: typeof fetch = async (input, init = {}) => {
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((value, key) => {
      headers[key] = value;
    });
    init.signal?.throwIfAborted();
    const response = this.handle({
      method: init.method ?? 'GET',
      url: String(input),
      headers,
      body: typeof init.body === 'string' ? init.body : null,
    });
    await Promise.resolve();
    init.signal?.throwIfAborted();
    if (response === null) throw new TypeError('Failed to fetch');
    return new Response(response.status === 304 ? null : response.body, response);
  };

  /** Returns `null` when the connection breaks. */
  handle(request: FakeRequest): FakeResponse | null {
    this.requests.push(request);
    const index = this.faults.findIndex(({ method }) => method === request.method);
    const fault = index < 0 ? null : this.faults.splice(index, 1)[0]?.fault;
    if (fault === 'network') return null;
    if (fault === 'lost-response') {
      this.#respond(request);
      return null;
    }
    if (fault) {
      return this.#json(fault.status, { message: fault.message ?? 'Fault' }, fault.headers);
    }
    return this.#respond(request);
  }

  /** Stored workout files; other files, such as a README, are left out. */
  sessions(): [path: string, content: string][] {
    return [...this.files].filter(([path]) => path.startsWith('sessions/'));
  }

  writes(): FakeRequest[] {
    return this.requests.filter(({ method }) => method === 'PUT');
  }

  #respond({ method, url, headers, body }: FakeRequest): FakeResponse {
    const { origin, pathname, searchParams } = new URL(url);
    if (headers['authorization'] !== `Bearer ${this.validToken}`) {
      return this.#json(401, { message: 'Bad credentials' });
    }
    if (origin !== ORIGIN || !pathname.startsWith(PREFIX)) {
      return this.#json(404, { message: 'Not Found' });
    }
    const path = decodeURIComponent(pathname.slice(PREFIX.length));
    if (path === '') {
      return this.#json(200, {
        full_name: 'LIADN7/workout-tracker-data',
        private: this.isPrivate,
        default_branch: 'main',
      });
    }
    if (path.startsWith('/git/trees/')) {
      const reference = path.slice('/git/trees/'.length);
      return this.#tree(reference, searchParams.get('recursive') === '1', headers);
    }
    if (path.startsWith('/git/blobs/')) {
      const sha = path.slice('/git/blobs/'.length);
      const content = [...this.files.values()].find((file) => sha1('blob', file) === sha);
      return content === undefined
        ? this.#json(404, { message: 'Not Found' })
        : this.#json(200, this.#blob(content));
    }
    if (path.startsWith('/contents/')) {
      const name = path.slice('/contents/'.length);
      return method === 'PUT' ? this.#create(name, body) : this.#read(name);
    }
    return this.#json(404, { message: 'Not Found' });
  }

  #tree(reference: string, recursive: boolean, headers: Record<string, string>): FakeResponse {
    if (this.files.size === 0) return this.#json(409, { message: 'Git Repository is empty.' });
    const etag = `W/"${sha1('tree', JSON.stringify([...this.files]))}"`;
    if (headers['if-none-match'] === etag) return { status: 304, headers: { etag }, body: '' };

    // Directory "shas" are simply their paths, which is all a client may assume about them.
    const root = reference === 'main' ? '' : `${reference.replace(/^tree:/, '')}/`;
    const entries = new Map<string, { path: string; type: string; sha: string }>();
    for (const [file, content] of this.files) {
      if (!file.startsWith(root)) continue;
      const parts = file.slice(root.length).split('/');
      const depth = recursive ? parts.length : 1;
      for (let length = 1; length <= depth; length += 1) {
        const path = parts.slice(0, length).join('/');
        const isFile = length === parts.length;
        entries.set(path, {
          path,
          type: isFile ? 'blob' : 'tree',
          sha: isFile ? sha1('blob', content) : `tree:${root}${path}`,
        });
      }
    }
    const tree = [...entries.values()];
    const truncated = recursive && tree.length > this.treeLimit;
    return this.#json(
      200,
      { sha: 'root', tree: truncated ? tree.slice(0, this.treeLimit) : tree, truncated },
      { etag },
    );
  }

  #read(path: string): FakeResponse {
    const content = this.files.get(path);
    return content === undefined
      ? this.#json(404, { message: 'Not Found' })
      : this.#json(200, { type: 'file', path, ...this.#blob(content) });
  }

  #create(path: string, body: string | null): FakeResponse {
    const request = JSON.parse(body ?? '{}') as { content?: string; sha?: string };
    if (this.files.has(path) && request.sha === undefined) {
      return this.#json(422, { message: 'Invalid request.\n\n"sha" wasn\'t supplied.' });
    }
    const content = Buffer.from(request.content ?? '', 'base64').toString('utf-8');
    this.files.set(path, content);
    return this.#json(201, { content: { path, sha: sha1('blob', content) } });
  }

  #blob(content: string) {
    // GitHub wraps base64 at 60 characters.
    const base64 = Buffer.from(content, 'utf-8').toString('base64');
    return {
      sha: sha1('blob', content),
      encoding: 'base64',
      content: `${base64.match(/.{1,60}/g)?.join('\n') ?? ''}\n`,
    };
  }

  #json(status: number, body: unknown, headers: Record<string, string> = {}): FakeResponse {
    return {
      status,
      headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
      body: JSON.stringify(body),
    };
  }
}
