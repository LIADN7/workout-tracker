import { canonicalRevision, type ProgramRevision } from './programRevision.ts';

/** What restoring program revisions from a backup does. Nothing is ever replaced or deleted. */
export type ProgramRestoreOutcome = {
  /** Revisions that were not on this device. They are stored and wait for synchronization. */
  added: number;
  /** Revisions that this device already holds with exactly the same content. */
  identical: number;
  /** Revisions whose id, or whose number in their program, is taken here by other content. */
  conflicts: number;
  /** Revisions whose history is not available here, so they could not continue any chain. */
  unlinked: number;
};

export type ProgramRestorePlan = ProgramRestoreOutcome & {
  /** The revisions to store, parents before children. */
  revisions: ProgramRevision[];
};

/**
 * Decides, without changing anything, which revisions of a backup can be added to the revisions
 * that the device holds. Two programs' histories are never merged: a revision is added only if its
 * number is free in its program and its parent is already known (here, or earlier in the same
 * file). A revision that clashes with an existing one is a conflict and the local one stays.
 */
export function planProgramRestore(
  stored: readonly ProgramRevision[],
  incoming: readonly ProgramRevision[],
): ProgramRestorePlan {
  const known = new Map(stored.map((revision) => [revision.revisionId, revision]));
  const taken = new Map(
    stored.map((revision) => [`${revision.programId}/${revision.revision}`, revision.revisionId]),
  );
  const plan: ProgramRestorePlan = {
    revisions: [],
    added: 0,
    identical: 0,
    conflicts: 0,
    unlinked: 0,
  };

  const ordered = [...incoming].sort(
    (a, b) => a.programId.localeCompare(b.programId) || a.revision - b.revision,
  );
  for (const revision of ordered) {
    const existing = known.get(revision.revisionId);
    if (existing) {
      if (canonicalRevision(existing) === canonicalRevision(revision)) plan.identical += 1;
      else plan.conflicts += 1;
      continue;
    }
    if (taken.has(`${revision.programId}/${revision.revision}`)) {
      plan.conflicts += 1;
      continue;
    }
    const parent = revision.parentRevisionId === null ? null : known.get(revision.parentRevisionId);
    const linked =
      revision.revision === 1
        ? revision.parentRevisionId === null
        : parent !== undefined &&
          parent !== null &&
          parent.programId === revision.programId &&
          parent.revision === revision.revision - 1;
    if (!linked) {
      plan.unlinked += 1;
      continue;
    }
    known.set(revision.revisionId, revision);
    taken.set(`${revision.programId}/${revision.revision}`, revision.revisionId);
    plan.revisions.push(revision);
    plan.added += 1;
  }
  return plan;
}
