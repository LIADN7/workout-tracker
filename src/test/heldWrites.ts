import { vi } from 'vitest';
import type { LocalDatabase } from '../data/local/database.ts';

/**
 * Makes every write transaction of `database` wait until `release` is called, so that a test
 * controls exactly when storage finishes instead of relying on timing. Reads are not held.
 */
export function holdWrites(database: LocalDatabase) {
  let open!: () => void;
  const gate = new Promise<void>((resolve) => {
    open = resolve;
  });
  const original = database.transaction.bind(database);
  const writes: string[][] = [];
  const spy = vi.spyOn(database, 'transaction').mockImplementation(async (stores, mode, body) => {
    if (mode !== 'readwrite') return original(stores, mode, body);
    writes.push(stores);
    await gate;
    return original(stores, mode, body);
  });
  return {
    /** Stores, per write transaction requested so far. */
    writes,
    release: () => {
      open();
    },
    restore: () => {
      spy.mockRestore();
    },
  };
}
