import { describe, expect, it } from 'vitest';
import type { OutboxEntry } from '../../domain/sync.ts';
import type { SyncState } from '../../sync/syncService.ts';
import { testId } from '../../test/workouts.ts';
import { sessionSync } from './syncText.ts';

const state = (change: Partial<SyncState> = {}): SyncState => ({
  connection: 'connected',
  syncing: false,
  problem: null,
  retryAt: null,
  lastSyncAt: null,
  loaded: true,
  outbox: new Map(),
  confirmed: new Set(),
  unusableFiles: [],
  programsWaiting: 0,
  programsNeedingAttention: 0,
  ...change,
});

const outbox = (...entries: OutboxEntry[]) => new Map(entries.map((e) => [e.sessionId, e]));

describe('sessionSync', () => {
  const id = testId(1);

  it('shows a workout as synchronized only when the repository is known to hold it', () => {
    expect(sessionSync(id, state({ confirmed: new Set([id]) })).status).toBe('synced');
  });

  it('never presents a workout without any record as synchronized', () => {
    // For example a workout that reached the history before the bookkeeping was read again.
    expect(sessionSync(id, state()).status).toBe('pending');
    expect(sessionSync(id, state({ connection: 'disconnected' })).status).toBe('local-only');
  });

  it('lets a waiting upload or an issue win over an older confirmation', () => {
    const confirmed = new Set([id]);
    expect(
      sessionSync(id, state({ confirmed, outbox: outbox({ sessionId: id, issue: null }) })).status,
    ).toBe('pending');
    expect(
      sessionSync(id, state({ confirmed, outbox: outbox({ sessionId: id, issue: 'removed' }) }))
        .status,
    ).toBe('removed');
  });
});
