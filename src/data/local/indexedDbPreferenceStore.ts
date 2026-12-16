import { isRecord } from '../../domain/decode.ts';
import type { PreferenceStore } from '../../domain/ports.ts';
import { requestResult, type LocalDatabase } from './database.ts';

/** Small device-local settings. Never used for credentials. */
export class IndexedDbPreferenceStore implements PreferenceStore {
  constructor(private readonly database: LocalDatabase) {}

  async read(key: string): Promise<unknown> {
    const record = await this.database.transaction(['preferences'], 'readonly', (store) =>
      requestResult<unknown>(store('preferences').get(key)),
    );
    return isRecord(record) ? record['value'] : undefined;
  }

  async write(key: string, value: unknown): Promise<void> {
    await this.database.transaction(['preferences'], 'readwrite', (store) =>
      requestResult(store('preferences').put({ key, value })),
    );
  }
}
