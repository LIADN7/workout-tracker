/**
 * IndexedDB connection and schema. Every GitHub Pages project of an account shares one origin,
 * so the database name identifies this application.
 */
export const DATABASE_NAME = 'workout-tracker';

type Migration = (database: IDBDatabase) => void;

/**
 * Migration `n` upgrades version `n` to `n + 1`. Released migrations are never edited; a schema
 * change is always a new entry at the end. Existing records must survive every step.
 */
export const migrations: readonly Migration[] = [
  (database) => {
    database.createObjectStore('drafts', { keyPath: 'slot' });
    database.createObjectStore('sessions', { keyPath: 'id' });
    database.createObjectStore('preferences', { keyPath: 'key' });
  },
  (database) => {
    database.createObjectStore('outbox', { keyPath: 'sessionId' });
    database.createObjectStore('remoteFiles', { keyPath: 'path' });
    database.createObjectStore('syncMeta', { keyPath: 'key' });
  },
  // Version 3 (Batch 6): personal programs. Purely additive: nothing that exists is touched.
  (database) => {
    // Immutable revisions, never updated once written.
    database
      .createObjectStore('programRevisions', { keyPath: 'revisionId' })
      .createIndex('byProgram', 'programId');
    // What this device knows about each revision: upload problems and whether it was set aside.
    database
      .createObjectStore('programSync', { keyPath: 'revisionId' })
      .createIndex('byProgram', 'programId');
  },
];

export type StoreName =
  | 'drafts'
  | 'sessions'
  | 'preferences'
  | 'outbox'
  | 'remoteFiles'
  | 'syncMeta'
  | 'programRevisions'
  | 'programSync';

export function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    const fail = () => reject(transaction.error ?? new Error('IndexedDB transaction failed.'));
    transaction.onerror = fail;
    transaction.onabort = fail;
  });
}

function open(name: string, steps: readonly Migration[]): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, steps.length);
    request.onupgradeneeded = (event) => {
      for (const migrate of steps.slice(event.oldVersion)) migrate(request.result);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB could not be opened.'));
  });
}

export class LocalDatabase {
  #connection: Promise<IDBDatabase> | null = null;

  constructor(
    private readonly name: string = DATABASE_NAME,
    private readonly steps: readonly Migration[] = migrations,
  ) {}

  /**
   * Runs `body` in one transaction. The result is returned only after the transaction has been
   * committed; any failure rolls back everything.
   */
  async transaction<T>(
    stores: StoreName[],
    mode: IDBTransactionMode,
    body: (store: (name: StoreName) => IDBObjectStore) => Promise<T>,
  ): Promise<T> {
    const database = await this.#connect();
    // Strict: report a write as done only once the browser has flushed it to disk, not when it
    // may still sit in an operating-system buffer. Browsers without the option ignore it.
    const transaction = database.transaction(
      stores,
      mode,
      mode === 'readwrite' ? { durability: 'strict' } : undefined,
    );
    const done = transactionDone(transaction);
    try {
      const result = await body((name) => transaction.objectStore(name));
      await done;
      return result;
    } catch (error) {
      // Observe the rejection of `done`, then roll back unless the transaction already ended.
      done.catch(() => undefined);
      try {
        transaction.abort();
      } catch {
        // Already finished or aborted by the failed request.
      }
      throw error;
    }
  }

  async close(): Promise<void> {
    const connection = this.#connection;
    this.#connection = null;
    (await connection)?.close();
  }

  #connect(): Promise<IDBDatabase> {
    this.#connection ??= open(this.name, this.steps).then(
      (database) => {
        const forget = () => {
          this.#connection = null;
        };
        // A newer version in another tab needs this connection closed before it can upgrade.
        database.onversionchange = () => {
          database.close();
          forget();
        };
        // The browser may drop connections on its own; the next operation reconnects.
        database.onclose = forget;
        return database;
      },
      (error: unknown) => {
        this.#connection = null;
        throw error;
      },
    );
    return this.#connection;
  }
}
