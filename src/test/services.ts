import 'fake-indexeddb/auto';
import { createServices, type Platform } from '../app/createServices.ts';
import { LocalDatabase } from '../data/local/database.ts';
import type { Chime } from '../platform/chime.ts';
import { START } from './workouts.ts';

let databases = 0;

/** A database that no other test uses. Pass the same name again to simulate a page reload. */
export const uniqueDatabaseName = (): string => `test-${(databases += 1)}`;

export class FakeChime implements Chime {
  unlocked = 0;
  played = 0;
  unlock(): void {
    this.unlocked += 1;
  }
  play(): void {
    this.played += 1;
  }
}

/** Real services on an in-memory IndexedDB, with a controllable clock and no sound. */
export function createTestServices(platform: Partial<Platform> & { databaseName?: string } = {}) {
  const { databaseName = uniqueDatabaseName(), ...overrides } = platform;
  const clock = { now: START };
  const chime = new FakeChime();
  const services = createServices({
    database: new LocalDatabase(databaseName),
    chime,
    now: () => clock.now,
    timeZone: () => 'Asia/Jerusalem',
    ...overrides,
  });
  return { services, clock, chime, databaseName };
}
