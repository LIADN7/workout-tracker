import 'fake-indexeddb/auto';
import { createServices, type Platform } from '../app/createServices.ts';
import { LocalDatabase } from '../data/local/database.ts';
import type { Chime } from '../platform/chime.ts';
import { FakeGitHub } from './fakeGitHub.ts';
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

type TestOptions = Partial<Platform> & {
  databaseName?: string;
  /** Share one instance between several "devices". */
  gitHub?: FakeGitHub;
};

/** Real services on an in-memory IndexedDB and a mock GitHub, with a controllable clock. */
export function createTestServices(options: TestOptions = {}) {
  const { databaseName = uniqueDatabaseName(), gitHub = new FakeGitHub(), ...overrides } = options;
  const clock = { now: START };
  const chime = new FakeChime();
  const services = createServices({
    database: new LocalDatabase(databaseName),
    chime,
    now: () => clock.now,
    timeZone: () => 'Asia/Jerusalem',
    fetch: gitHub.fetch,
    sleep: () => Promise.resolve(),
    ...overrides,
  });
  return { services, clock, chime, gitHub, databaseName };
}
