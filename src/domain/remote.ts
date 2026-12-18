// Interface between synchronization and the remote repository. Implementations: `src/data/remote`.

/** A workout or program revision file as it appears in a listing. `sha` identifies its content. */
export type RemoteFile = { path: string; sha: string };

export type RemoteListing = {
  files: RemoteFile[];
  /** Send it with the next listing to learn cheaply that nothing changed. */
  etag: string | null;
};

export type RemoteErrorKind =
  | 'network'
  | 'timeout'
  | 'server'
  | 'rate-limited'
  /** The token is invalid, expired or revoked. */
  | 'unauthorized'
  /** The token is valid but lacks a permission. */
  | 'forbidden'
  /** The repository does not exist or is invisible to this token. */
  | 'not-found'
  /** The repository is public; personal workouts are never written there. */
  | 'not-private'
  /** HTTP 409: the branch moved or the file exists. Decide by reading the file. */
  | 'conflict'
  /** HTTP 422: rejected, usually because the file already exists. Decide by reading the file. */
  | 'rejected'
  /** A response that does not have the documented form. */
  | 'unexpected';

const TRANSIENT: ReadonlySet<RemoteErrorKind> = new Set<RemoteErrorKind>([
  'network',
  'timeout',
  'server',
  'rate-limited',
]);

/** Messages never contain request details, so they can be shown or logged safely. */
export class RemoteError extends Error {
  constructor(
    readonly kind: RemoteErrorKind,
    /** Earliest time at which another request makes sense, if the server said so. */
    readonly retryAt: number | null = null,
  ) {
    super(`Remote repository error: ${kind}.`);
    this.name = 'RemoteError';
  }

  /** Whether the same request may succeed later without any action by the user. */
  get transient(): boolean {
    return TRANSIENT.has(this.kind);
  }
}

export interface RemoteStore {
  /** Verifies that the token can read the expected private repository. */
  check(signal: AbortSignal): Promise<void>;
  /** Every file below `sessions/` and `programs/`, or `null` if nothing changed since `etag`. */
  list(etag: string | null, signal: AbortSignal): Promise<RemoteListing | null>;
  /** Content of a listed file. Throws `DecodeError` if it cannot be read as UTF-8 text. */
  read(file: RemoteFile, signal: AbortSignal): Promise<string>;
  /** Looks one file up by path; `null` if it does not exist. Unreadable content is `null`, too. */
  find(path: string, signal: AbortSignal): Promise<{ sha: string; content: string | null } | null>;
  /** Creates a file and returns its sha. Never replaces an existing file. */
  create(path: string, content: string, signal: AbortSignal): Promise<string>;
}
