import type { ProgramRevision } from './programRevision.ts';

/**
 * Which revisions make up a personal program, and what may be uploaded.
 *
 * The highest revision number is never taken to be the current program. Two devices that edit
 * offline both create "revision 2", and a later "revision 3" of one of them continues only its own
 * revision 2. The current program is therefore the chain of revisions in which every revision names
 * the one before it as its parent, starting at revision 1. A revision that is not on that chain is
 * kept, but it is neither adopted as the program nor uploaded.
 *
 * This is a pure function of what the device holds; it can be recomputed at any time and gives the
 * same answer whatever order the revisions arrived in.
 */

export type RevisionIssue = 'conflict' | 'rejected' | 'removed';

export type RevisionState = {
  revision: ProgramRevision;
  /** The repository is known to hold exactly this revision. */
  confirmed: boolean;
  /** Why an upload is held until the user acts, as found by the last attempt. */
  issue: RevisionIssue | null;
  /** Id of the program that was made from this device-only revision; the revision is set aside. */
  forkedTo: string | null;
};

export type ProgramLineage = {
  programId: string;
  /** Revision 1, 2, 3, … where each names its predecessor as parent. Empty without a revision 1. */
  chain: ProgramRevision[];
  /** The newest revision of the chain: the program as the user sees it. */
  head: ProgramRevision | null;
  /** The revision to upload now, or null when nothing is waiting or something holds it back. */
  next: ProgramRevision | null;
  /** Chain revisions that the repository does not hold yet, oldest first. */
  unconfirmed: ProgramRevision[];
  /** Why the unconfirmed revisions cannot be uploaded, found by an upload attempt. */
  tailIssue: { issue: RevisionIssue; revisions: ProgramRevision[] } | null;
  /**
   * Device-only revisions that lost against the chain, oldest first: the user's work on a branch
   * that another device (or an earlier save) already used. Nothing is uploaded from them.
   */
  diverged: ProgramRevision[];
  /** Newest revision of each diverged branch. */
  divergedTips: ProgramRevision[];
  /** Repository revisions that do not continue the chain: parent unknown, or another parent. */
  incompatible: ProgramRevision[];
  /** Device-only revisions whose history is missing. */
  orphaned: ProgramRevision[];
};

const byAge = (a: RevisionState, b: RevisionState): number =>
  a.revision.revision - b.revision.revision ||
  a.revision.savedAt.localeCompare(b.revision.savedAt) ||
  a.revision.revisionId.localeCompare(b.revision.revisionId);

/** When two revisions continue the same parent, the repository's wins; otherwise the older one. */
const preferred = (a: RevisionState, b: RevisionState): number =>
  Number(b.confirmed) - Number(a.confirmed) || byAge(a, b);

export function resolveLineage(
  programId: string,
  states: readonly RevisionState[],
): ProgramLineage {
  const own = states.filter((state) => state.revision.programId === programId);
  const byId = new Map(own.map((state) => [state.revision.revisionId, state]));
  const open = own.filter((state) => state.forkedTo === null);

  const chain: RevisionState[] = [];
  for (;;) {
    const parentId = chain.at(-1)?.revision.revisionId ?? null;
    const next = open
      .filter(
        ({ revision }) =>
          revision.revision === chain.length + 1 && revision.parentRevisionId === parentId,
      )
      .sort(preferred)[0];
    if (!next) break;
    chain.push(next);
  }

  const onChain = new Set(chain.map(({ revision }) => revision.revisionId));
  const joinsChain = (state: RevisionState): boolean => {
    const seen = new Set<string>();
    let current: RevisionState | undefined = state;
    while (current && !seen.has(current.revision.revisionId)) {
      seen.add(current.revision.revisionId);
      const parentId: string | null = current.revision.parentRevisionId;
      // A second first revision competes with the chain's own: it branches off at the very start.
      if (parentId === null) return onChain.size > 0;
      if (onChain.has(parentId)) return true;
      current = byId.get(parentId);
    }
    return false;
  };

  const rest = open.filter(({ revision }) => !onChain.has(revision.revisionId)).sort(byAge);
  const diverged = rest.filter((state) => !state.confirmed && joinsChain(state));
  const parentsOfDiverged = new Set(diverged.map(({ revision }) => revision.parentRevisionId));
  const unconfirmed = chain.filter(({ confirmed }) => !confirmed);
  const firstIssue = unconfirmed.find(({ issue }) => issue !== null);
  const tailStart = firstIssue ? unconfirmed.indexOf(firstIssue) : -1;
  const first = unconfirmed[0];

  return {
    programId,
    chain: chain.map(({ revision }) => revision),
    head: chain.at(-1)?.revision ?? null,
    next: first && first.issue === null ? first.revision : null,
    unconfirmed: unconfirmed.map(({ revision }) => revision),
    tailIssue:
      firstIssue && firstIssue.issue
        ? {
            issue: firstIssue.issue,
            revisions: unconfirmed.slice(tailStart).map(({ revision }) => revision),
          }
        : null,
    diverged: diverged.map(({ revision }) => revision),
    divergedTips: diverged
      .filter(({ revision }) => !parentsOfDiverged.has(revision.revisionId))
      .map(({ revision }) => revision),
    incompatible: rest.filter(({ confirmed }) => confirmed).map(({ revision }) => revision),
    orphaned: rest
      .filter((state) => !state.confirmed && !joinsChain(state))
      .map(({ revision }) => revision),
  };
}

/**
 * Whether `revision` may be appended to the program as it stands: it must continue the head, with
 * the next number. This is the compare-and-set that keeps two tabs, or a stale editor, from forking
 * a program by accident.
 */
export function continuesHead(lineage: ProgramLineage, revision: ProgramRevision): boolean {
  const { head } = lineage;
  return head === null
    ? revision.revision === 1 && revision.parentRevisionId === null
    : revision.revision === head.revision + 1 && revision.parentRevisionId === head.revisionId;
}

/**
 * Work that exists only on this device and cannot become part of the program: a branch that lost
 * against the repository, or revisions that the repository refused because it holds different
 * content at their number. The user may keep it as a new program; nothing else resolves it.
 */
export type ConflictedWork = {
  /** Every revision involved, oldest first. */
  revisions: ProgramRevision[];
  /** The newest revision of each branch: the content "keep my version" preserves. */
  tips: ProgramRevision[];
};

export function conflictedWork(lineage: ProgramLineage): ConflictedWork | null {
  const tail = lineage.tailIssue?.issue === 'conflict' ? lineage.tailIssue.revisions : [];
  const revisions = [...lineage.diverged, ...tail].sort(
    (a, b) => a.revision - b.revision || a.savedAt.localeCompare(b.savedAt),
  );
  if (revisions.length === 0) return null;
  const tailTip = tail.at(-1);
  return { revisions, tips: tailTip ? [...lineage.divergedTips, tailTip] : lineage.divergedTips };
}
