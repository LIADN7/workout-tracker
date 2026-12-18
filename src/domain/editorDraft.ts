import { decodeUuid, decodeUtcTimestamp } from './common.ts';
import { nullable, object, type Infer } from './decode.ts';
import { decodeWorkoutProgram } from './program.ts';

/**
 * A program being edited and not yet saved, kept on this device so that a closed tab, a crash or a
 * reload does not lose it. It is a convenience: it is never uploaded, creates no revision, and is
 * discarded when the program is saved or when the user abandons the edit.
 */
export const decodeEditorDraft = object({
  /** The revision the edit started from; `null` for a program that has no revision yet. */
  baseRevisionId: nullable(decodeUuid),
  program: decodeWorkoutProgram,
  updatedAt: decodeUtcTimestamp,
});

export type EditorDraft = Infer<typeof decodeEditorDraft>;

export const editorDraftKey = (programId: string): string => `editorDraft:${programId}`;

/** Where an outdated draft waits for a decision, so that the editor's own draft cannot replace it. */
export const staleDraftKey = (programId: string): string => `editorDraftStale:${programId}`;
