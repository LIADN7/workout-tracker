import { describe, expect, it } from 'vitest';
import { PROGRAM_ID, OTHER_PROGRAM_ID, revisionOf, stateOf } from '../test/programs.ts';
import { testId } from '../test/workouts.ts';
import { continuesHead, resolveLineage, type RevisionState } from './programLineage.ts';

/**
 * Revision ids in these tests are small numbers, so a scenario reads like a story. `n` is the id,
 * `rev` the revision number, `from` the id of the parent.
 */
const rev = (n: number, revision: number, from: number | null, minutes = n) =>
  revisionOf({ id: n, revision, parent: from, minutes });

const ids = (revisions: readonly { revisionId: string }[]) =>
  revisions.map(({ revisionId }) => Number(revisionId.slice(-12)));

const lineage = (states: RevisionState[]) => resolveLineage(PROGRAM_ID, states);

describe('program lineage', () => {
  it('follows the chain of parents from revision 1', () => {
    const result = lineage([
      stateOf(rev(1, 1, null)),
      stateOf(rev(2, 2, 1)),
      stateOf(rev(3, 3, 2)),
    ]);
    expect(ids(result.chain)).toEqual([1, 2, 3]);
    expect(result.head?.revisionId).toBe(testId(3));
    expect(result.diverged).toEqual([]);
    expect(result.tailIssue).toBeNull();
  });

  it('uploads one revision at a time, oldest first, and only after its parent is confirmed', () => {
    const states = (confirmed: number) =>
      [rev(1, 1, null), rev(2, 2, 1), rev(3, 3, 2)].map((revision, index) =>
        stateOf(revision, { confirmed: index < confirmed }),
      );
    expect(ids(lineage(states(0)).unconfirmed)).toEqual([1, 2, 3]);
    expect(lineage(states(0)).next?.revisionId).toBe(testId(1));
    expect(lineage(states(1)).next?.revisionId).toBe(testId(2));
    expect(lineage(states(2)).next?.revisionId).toBe(testId(3));
    expect(lineage(states(3)).next).toBeNull();
    expect(lineage(states(3)).unconfirmed).toEqual([]);
  });

  it('prefers the repository revision over a local one with the same parent', () => {
    // Device A made revision 2 (id 2) offline; device B's revision 2 (id 20) is already uploaded.
    const result = lineage([
      stateOf(rev(1, 1, null), { confirmed: true }),
      stateOf(rev(2, 2, 1)),
      stateOf(rev(20, 2, 1, 99), { confirmed: true }),
    ]);
    expect(ids(result.chain)).toEqual([1, 20]);
    expect(ids(result.diverged)).toEqual([2]);
    expect(result.next).toBeNull();
  });

  it('treats a different first revision as a conflict too, not as a missing history', () => {
    const result = lineage([
      stateOf(rev(1, 1, null), { confirmed: true }),
      stateOf(rev(5, 1, null)),
      stateOf(rev(6, 2, 5)),
    ]);
    expect(ids(result.chain)).toEqual([1]);
    expect(ids(result.diverged)).toEqual([5, 6]);
    expect(ids(result.divergedTips)).toEqual([6]);
    expect(result.orphaned).toEqual([]);
  });

  it('never adopts a higher revision number that does not continue the chain', () => {
    // The scenario that makes "highest valid revision" wrong: A has revisions 2 and 3, B's 2 won.
    const result = lineage([
      stateOf(rev(1, 1, null), { confirmed: true }),
      stateOf(rev(20, 2, 1), { confirmed: true }),
      stateOf(rev(2, 2, 1)),
      stateOf(rev(3, 3, 2)),
    ]);
    expect(result.head?.revisionId).toBe(testId(20));
    expect(result.head?.revision).toBe(2);
    expect(ids(result.diverged)).toEqual([2, 3]);
    expect(ids(result.divergedTips)).toEqual([3]);
    expect(result.next).toBeNull();
  });

  it('does not adopt a remote revision whose parent is not on the chain', () => {
    const result = lineage([
      stateOf(rev(1, 1, null), { confirmed: true }),
      stateOf(rev(20, 2, 1), { confirmed: true }),
      // Somebody wrote revision 3 on top of the other branch's revision 2.
      stateOf(rev(31, 3, 2), { confirmed: true }),
    ]);
    expect(result.head?.revision).toBe(2);
    expect(ids(result.incompatible)).toEqual([31]);
  });

  it('keeps a repository revision with a missing parent aside until the parent arrives', () => {
    const states = [
      stateOf(rev(1, 1, null), { confirmed: true }),
      stateOf(rev(3, 3, 2), { confirmed: true }),
    ];
    expect(lineage(states).head?.revision).toBe(1);
    expect(ids(lineage(states).incompatible)).toEqual([3]);

    const complete = lineage([...states, stateOf(rev(2, 2, 1), { confirmed: true })]);
    expect(ids(complete.chain)).toEqual([1, 2, 3]);
    expect(complete.incompatible).toEqual([]);
  });

  it('reports device-only revisions with a missing history, and has no head without revision 1', () => {
    const orphaned = lineage([
      stateOf(rev(1, 1, null), { confirmed: true }),
      stateOf(rev(5, 5, 4)),
    ]);
    expect(ids(orphaned.orphaned)).toEqual([5]);
    expect(orphaned.diverged).toEqual([]);

    const headless = lineage([stateOf(rev(2, 2, 1), { confirmed: true })]);
    expect(headless.head).toBeNull();
    expect(headless.chain).toEqual([]);
  });

  describe('two devices with several unsynchronized revisions each', () => {
    // Revision 1 is shared. A: 2a, 3a, 4a (ids 2, 3, 4). B: 2b, 3b (ids 12, 13).
    const shared = stateOf(rev(1, 1, null), { confirmed: true });
    const a = [rev(2, 2, 1, 20), rev(3, 3, 2, 30), rev(4, 4, 3, 40)];
    const b = [rev(12, 2, 1, 25), rev(13, 3, 12, 35)];

    it('device A alone sees a plain chain and uploads its first revision', () => {
      const result = lineage([shared, ...a.map((revision) => stateOf(revision))]);
      expect(ids(result.chain)).toEqual([1, 2, 3, 4]);
      expect(result.next?.revisionId).toBe(testId(2));
    });

    it('B uploads first: A keeps all three revisions, adopts none of B, uploads none', () => {
      const result = lineage([
        shared,
        ...a.map((revision) => stateOf(revision)),
        ...b.map((revision) => stateOf(revision, { confirmed: true })),
      ]);
      expect(ids(result.chain)).toEqual([1, 12, 13]);
      expect(result.head?.revisionId).toBe(testId(13));
      expect(ids(result.diverged)).toEqual([2, 3, 4]);
      expect(ids(result.divergedTips)).toEqual([4]);
      expect(result.next).toBeNull();
      expect(result.tailIssue).toBeNull();
    });

    it('A is refused at revision 2: the later revisions stay behind it', () => {
      const result = lineage([
        shared,
        stateOf(a[0]!, { issue: 'conflict' }),
        stateOf(a[1]!),
        stateOf(a[2]!),
      ]);
      expect(ids(result.chain)).toEqual([1, 2, 3, 4]);
      expect(result.next).toBeNull();
      expect(result.tailIssue?.issue).toBe('conflict');
      expect(ids(result.tailIssue?.revisions ?? [])).toEqual([2, 3, 4]);
    });

    it('A uploads first: B holds its two revisions and uploads neither', () => {
      const result = lineage([
        shared,
        ...a.map((revision) => stateOf(revision, { confirmed: true })),
        ...b.map((revision) => stateOf(revision)),
      ]);
      expect(ids(result.chain)).toEqual([1, 2, 3, 4]);
      expect(ids(result.diverged)).toEqual([12, 13]);
      expect(result.next).toBeNull();
    });

    it('a new revision made on the adopted branch is uploaded, the old branch stays held back', () => {
      const result = lineage([
        shared,
        ...a.map((revision) => stateOf(revision)),
        ...b.map((revision) => stateOf(revision, { confirmed: true })),
        stateOf(rev(14, 4, 13, 50)),
      ]);
      expect(ids(result.chain)).toEqual([1, 12, 13, 14]);
      expect(result.next?.revisionId).toBe(testId(14));
      expect(ids(result.diverged)).toEqual([2, 3, 4]);
    });

    it('setting the held-back branch aside resolves the conflict without deleting it', () => {
      const result = lineage([
        shared,
        ...a.map((revision) => stateOf(revision, { forkedTo: 'p-aaaaaaaaaaaa' })),
        ...b.map((revision) => stateOf(revision, { confirmed: true })),
      ]);
      expect(ids(result.chain)).toEqual([1, 12, 13]);
      expect(result.diverged).toEqual([]);
      expect(result.divergedTips).toEqual([]);
    });

    it('gives the same answer in every order of arrival', () => {
      const states = [
        shared,
        ...a.map((revision) => stateOf(revision)),
        ...b.map((revision) => stateOf(revision, { confirmed: true })),
      ];
      const expected = JSON.stringify(lineage(states));
      for (let turn = 1; turn < states.length; turn += 1) {
        const rotated = [...states.slice(turn), ...states.slice(0, turn)];
        expect(JSON.stringify(lineage(rotated))).toBe(expected);
        expect(JSON.stringify(lineage([...rotated].reverse()))).toBe(expected);
      }
    });
  });

  it('chooses the older of two device-only revisions with the same parent, in any order', () => {
    const older = stateOf(rev(2, 2, 1, 10));
    const newer = stateOf(rev(3, 2, 1, 20));
    const root = stateOf(rev(1, 1, null), { confirmed: true });
    for (const states of [
      [root, older, newer],
      [newer, older, root],
    ]) {
      const result = lineage(states);
      expect(result.head?.revisionId).toBe(testId(2));
      expect(ids(result.diverged)).toEqual([3]);
    }
  });

  it('keeps an upload that the repository refused for another reason from going on', () => {
    const result = lineage([
      stateOf(rev(1, 1, null), { confirmed: true }),
      stateOf(rev(2, 2, 1), { issue: 'rejected' }),
      stateOf(rev(3, 3, 2)),
    ]);
    expect(result.next).toBeNull();
    expect(result.tailIssue?.issue).toBe('rejected');
  });

  it('treats a revision that disappeared from the repository as waiting again, with its issue', () => {
    const result = lineage([
      stateOf(rev(1, 1, null), { confirmed: true }),
      stateOf(rev(2, 2, 1), { issue: 'removed' }),
    ]);
    expect(ids(result.unconfirmed)).toEqual([2]);
    expect(result.tailIssue?.issue).toBe('removed');
  });

  it('ignores the revisions of other programs', () => {
    const foreign = revisionOf({ programId: OTHER_PROGRAM_ID, id: 90, revision: 1, parent: null });
    const result = lineage([stateOf(rev(1, 1, null)), stateOf(foreign, { confirmed: true })]);
    expect(ids(result.chain)).toEqual([1]);
  });

  describe('continuing the head', () => {
    const result = lineage([stateOf(rev(1, 1, null)), stateOf(rev(2, 2, 1))]);

    it('accepts the next number with the head as parent', () => {
      expect(continuesHead(result, rev(3, 3, 2))).toBe(true);
    });

    it('refuses a stale parent, a repeated number or a gap', () => {
      expect(continuesHead(result, rev(9, 2, 1))).toBe(false);
      expect(continuesHead(result, rev(9, 3, 1))).toBe(false);
      expect(continuesHead(result, rev(9, 4, 2))).toBe(false);
    });

    it('accepts only revision 1 for a program that has none', () => {
      const empty = lineage([]);
      expect(continuesHead(empty, rev(1, 1, null))).toBe(true);
      expect(continuesHead(empty, rev(2, 2, 1))).toBe(false);
    });
  });
});
