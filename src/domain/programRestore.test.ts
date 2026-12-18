import { describe, expect, it } from 'vitest';
import { OTHER_PROGRAM_ID, revisionOf } from '../test/programs.ts';
import { planProgramRestore } from './programRestore.ts';

const rev = (id: number, revision: number, parent: number | null, name?: string) =>
  revisionOf({ id, revision, parent, ...(name ? { name } : {}) });

describe('planning the restore of program revisions', () => {
  it('adds everything to an empty device, parents before children', () => {
    const plan = planProgramRestore([], [rev(3, 3, 2), rev(1, 1, null), rev(2, 2, 1)]);
    expect(plan).toMatchObject({ added: 3, identical: 0, conflicts: 0, unlinked: 0 });
    expect(plan.revisions.map((revision) => revision.revision)).toEqual([1, 2, 3]);
  });

  it('skips what is already there, so restoring twice adds nothing', () => {
    const history = [rev(1, 1, null), rev(2, 2, 1)];
    expect(planProgramRestore(history, history)).toMatchObject({ added: 0, identical: 2 });
  });

  it('continues a chain that exists locally', () => {
    const plan = planProgramRestore([rev(1, 1, null)], [rev(1, 1, null), rev(2, 2, 1)]);
    expect(plan).toMatchObject({ added: 1, identical: 1 });
  });

  it('does not merge histories: another revision at a taken number is a conflict, and its descendants are unlinked', () => {
    const local = [rev(1, 1, null), rev(2, 2, 1)];
    const backup = [rev(1, 1, null), rev(12, 2, 1), rev(13, 3, 12)];
    const plan = planProgramRestore(local, backup);
    expect(plan).toMatchObject({ added: 0, identical: 1, conflicts: 1, unlinked: 1 });
    expect(plan.revisions).toEqual([]);
  });

  it('refuses the same id with different content', () => {
    const plan = planProgramRestore([rev(1, 1, null)], [rev(1, 1, null, 'שם אחר')]);
    expect(plan).toMatchObject({ added: 0, conflicts: 1 });
  });

  it('refuses a second first revision for a program', () => {
    expect(planProgramRestore([rev(1, 1, null)], [rev(9, 1, null)])).toMatchObject({
      added: 0,
      conflicts: 1,
    });
  });

  it('refuses revisions without their history', () => {
    expect(planProgramRestore([], [rev(3, 3, 2)])).toMatchObject({ added: 0, unlinked: 1 });
    // A parent of another program or with a wrong number is no parent either.
    const foreign = revisionOf({ programId: OTHER_PROGRAM_ID, id: 20, revision: 1, parent: null });
    const claimsForeignParent = revisionOf({ id: 30, revision: 2, parent: 20 });
    expect(planProgramRestore([foreign], [claimsForeignParent])).toMatchObject({ unlinked: 1 });
  });

  it('keeps several programs apart', () => {
    const other = (id: number, revision: number, parent: number | null) =>
      revisionOf({ programId: OTHER_PROGRAM_ID, id, revision, parent });
    const plan = planProgramRestore([], [rev(1, 1, null), other(11, 1, null), other(12, 2, 11)]);
    expect(plan.added).toBe(3);
  });
});
