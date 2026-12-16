/** Adds the user's credential to one request. */
export interface RequestAuthorizer {
  authorize(headers: Headers): void;
}

export type TokenProblem = 'empty' | 'classic' | 'malformed';

/**
 * Holds the GitHub token for the lifetime of the page. The token lives in a private field only: it
 * is never stored, logged, serialized or returned. It leaves this object solely as the
 * `Authorization` header of a request made by the GitHub client.
 */
export class TokenSession implements RequestAuthorizer {
  #token: string | null = null;

  /** Accepts a fine-grained token, or explains why the text cannot be one. */
  open(input: string): TokenProblem | null {
    this.close();
    const token = input.trim();
    if (token === '') return 'empty';
    // Classic tokens reach every repository of the account, so they are refused outright.
    if (/^gh[a-z]_/.test(token)) return 'classic';
    if (!/^github_pat_[A-Za-z0-9_]{4,255}$/.test(token)) return 'malformed';
    this.#token = token;
    return null;
  }

  close(): void {
    this.#token = null;
  }

  authorize(headers: Headers): void {
    if (this.#token === null) throw new Error('No token is available.');
    headers.set('Authorization', `Bearer ${this.#token}`);
  }
}
