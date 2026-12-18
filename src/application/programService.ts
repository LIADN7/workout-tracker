import {
  decodeEditorDraft,
  editorDraftKey,
  staleDraftKey,
  type EditorDraft,
} from '../domain/editorDraft.ts';
import type { ExerciseCatalog } from '../domain/exercise.ts';
import { createId, createShortId } from '../domain/identity.ts';
import { StaleProgramError, type PreferenceStore, type ProgramStore } from '../domain/ports.ts';
import { programProblems, setProgramName } from '../domain/programEditing.ts';
import {
  conflictedWork,
  resolveLineage,
  type ConflictedWork,
  type ProgramLineage,
  type RevisionState,
} from '../domain/programLineage.ts';
import {
  createFirstRevision,
  createNextRevision,
  missingExercises,
  templateDerivativeId,
  type ProgramRevision,
} from '../domain/programRevision.ts';
import type { WorkoutProgram } from '../domain/program.ts';
import { DecodeError } from '../domain/decode.ts';
import { Observable } from './observable.ts';

/** Whether two programs have the same content, whatever their ids and version numbers. */
const sameContent = (a: WorkoutProgram, b: WorkoutProgram): boolean =>
  JSON.stringify({ ...a, id: '', version: 0 }) === JSON.stringify({ ...b, id: '', version: 0 });

/** A built-in template and the line shown on its card. */
export type TemplateEntry = { program: WorkoutProgram; summary: string };

/** The program that workouts are started from: its content and exactly which revision it is. */
export type ActiveProgram = {
  program: WorkoutProgram;
  /** The personal revision shown; `null` for a built-in template. */
  revisionId: string | null;
  source: 'template' | 'personal';
};

/** A personal program as the user sees it: the head of its chain and what is wrong with it. */
export type PersonalProgram = {
  programId: string;
  head: ProgramRevision;
  lineage: ProgramLineage;
  /** Work that exists only on this device and cannot join the program: offered as a new program. */
  conflict: ConflictedWork | null;
  /** Exercises of the head that this version of the app does not know. */
  unknownExercises: string[];
  /**
   * The built-in template that this program is the personalized version of (its edits are saved
   * here), and whether it differs from that template now; `null` for every other program.
   */
  template: { id: string; customized: boolean } | null;
};

export type SelectionIssue = 'missing' | 'archived' | 'needs-newer-app';

export type ProgramsState = {
  status: 'loading' | 'failed' | 'ready';
  /** Every personal program with a usable chain, active and archived. */
  personal: readonly PersonalProgram[];
  /** Programs of which only later revisions exist, so that no head can be determined. */
  incomplete: number;
  /** Stored records that this version cannot read. They are kept. */
  unreadable: number;
  active: ActiveProgram;
  /** Why the program the user chose is not the active one, if so. */
  selectionIssue: SelectionIssue | null;
};

type Dependencies = {
  store: ProgramStore;
  /** Device-local preferences: the chosen program and unsaved editor drafts. Never synchronized. */
  preferences: PreferenceStore;
  catalog: ExerciseCatalog;
  templates: readonly TemplateEntry[];
  /** The template that is active when nothing valid is chosen. */
  defaultProgramId: string;
  now: () => number;
  /** A revision was stored: it can be uploaded now. */
  onSaved: () => void;
};

const ACTIVE_KEY = 'activeProgram';
/** Ids of programs that exist only as an editor draft, so that they can be found again. */
const NEW_DRAFTS_KEY = 'newProgramDrafts';

/** The user's edit cannot be saved because the program has meanwhile been changed elsewhere. */
export class ProgramChangedError extends Error {
  constructor() {
    super('The program changed while it was being edited.');
    this.name = 'ProgramChangedError';
  }
}

/** The program cannot be used by this version of the app. */
export class ProgramUnavailableError extends Error {
  constructor() {
    super('The program is not available.');
    this.name = 'ProgramUnavailableError';
  }
}

/**
 * The programs of this device: the built-in templates and the personal programs, and which one is
 * active. Personal programs are chains of immutable revisions; every change here appends one. The
 * active program is a per-device choice and is never synchronized.
 */
export class ProgramService {
  readonly state: Observable<ProgramsState>;

  constructor(private readonly deps: Dependencies) {
    this.state = new Observable<ProgramsState>({
      status: 'loading',
      personal: [],
      incomplete: 0,
      unreadable: 0,
      active: this.#defaultProgram(),
      selectionIssue: null,
    });
  }

  get templates(): readonly TemplateEntry[] {
    return this.deps.templates;
  }

  /** Reads the programs and the chosen program again, for example after synchronization. */
  async load(): Promise<void> {
    try {
      const [snapshot, selected] = await Promise.all([this.deps.store.load(), this.#selectedId()]);
      this.state.set({
        status: 'ready',
        ...this.#view(snapshot.revisions, selected),
        unreadable: snapshot.unreadable,
      });
    } catch {
      // Keep showing what is loaded; only an initial failure leaves nothing but the default.
      const current = this.state.get();
      if (current.status !== 'ready') this.state.set({ ...current, status: 'failed' });
    }
  }

  personal(programId: string): PersonalProgram | null {
    return this.state.get().personal.find((item) => item.programId === programId) ?? null;
  }

  template(programId: string): TemplateEntry | null {
    return this.deps.templates.find((entry) => entry.program.id === programId) ?? null;
  }

  /** The built-in template that this id is the personalized version of, if any. */
  templateOf(programId: string): TemplateEntry | null {
    return (
      this.deps.templates.find((entry) => templateDerivativeId(entry.program.id) === programId) ??
      null
    );
  }

  /**
   * The personalized version of a template, when this device has one that can be used. A template
   * that was never edited, or whose version is archived or needs a newer app, has none.
   */
  customization(templateId: string): PersonalProgram | null {
    const personal = this.personal(templateDerivativeId(templateId));
    return personal && !personal.head.archived && personal.unknownExercises.length === 0
      ? personal
      : null;
  }

  /**
   * The content that a copy, the editor or a workout starts from. A template that has been edited
   * stands for its personalized version; the original is kept and can be restored.
   */
  contentOf(programId: string): WorkoutProgram | null {
    const template = this.template(programId);
    if (template) return this.customization(programId)?.head.program ?? template.program;
    const personal = this.personal(programId);
    return personal && personal.unknownExercises.length === 0 ? personal.head.program : null;
  }

  // Choosing --------------------------------------------------------------------------------

  /** Makes a program the one that workouts start from, on this device only. */
  async activate(programId: string): Promise<void> {
    // A template is chosen by its own id: while it has a personalized version, that version is
    // what becomes active, and the original again if that version is archived or removed.
    const entry = this.template(programId) ?? this.personal(programId);
    if (!entry) throw new ProgramUnavailableError();
    const personal = this.personal(programId);
    if (personal && (personal.head.archived || personal.unknownExercises.length > 0)) {
      throw new ProgramUnavailableError();
    }
    await this.deps.preferences.write(ACTIVE_KEY, { programId });
    await this.load();
  }

  // Creating and changing ------------------------------------------------------------------

  /** Copies a template or a personal program into a new personal program. Returns its id. */
  async duplicate(sourceId: string, name: string): Promise<string> {
    const source = this.contentOf(sourceId);
    if (!source) throw new ProgramUnavailableError();
    const programId = createShortId('p', 6);
    const template = this.template(sourceId);
    const origin =
      this.personal(sourceId)?.head.origin ??
      (template
        ? { templateId: template.program.id, templateVersion: template.program.version }
        : null);
    const named = setProgramName({ ...source, id: programId, version: 1 }, name);
    await this.#appendFresh(
      createFirstRevision({
        program: named,
        origin,
        revisionId: createId(),
        now: this.deps.now(),
      }),
    );
    return programId;
  }

  /**
   * Starts a program from scratch. Nothing is stored as a revision yet: the editor opens on a
   * draft and the first revision is created by its first save.
   */
  async startNew(name: string): Promise<string> {
    const programId = createShortId('p', 6);
    const program = setProgramName(
      {
        schemaVersion: 1,
        id: programId,
        version: 1,
        name: { he: name, en: name },
        guidance: [],
        days: [
          {
            id: createShortId('d'),
            label: 'A',
            title: 'יום חדש',
            focus: '',
            guidance: [],
            groups: [],
          },
        ],
      },
      name,
    );
    await this.saveEditorDraft(programId, { baseRevisionId: null, program });
    await this.deps.preferences.write(NEW_DRAFTS_KEY, [...(await this.#newDraftIds()), programId]);
    return programId;
  }

  /**
   * Saves an edited program as the next revision of the program that the edit started from. If the
   * program has changed since (another tab, or a synchronization), `ProgramChangedError`: nothing is
   * overwritten and the draft stays on the device.
   */
  async save(
    programId: string,
    program: WorkoutProgram,
    baseRevisionId: string | null,
  ): Promise<ProgramRevision> {
    const problems = programProblems({ ...program, id: programId }, this.deps.catalog);
    if (problems.length > 0) throw new DecodeError('program', 'cannot be saved');
    const head = await this.#head(programId);
    if ((head?.revisionId ?? null) !== baseRevisionId) throw new ProgramChangedError();
    const revisionId = createId();
    const now = this.deps.now();
    const revision = head
      ? createNextRevision(head, { program, revisionId, now })
      : createFirstRevision({
          program: { ...program, id: programId },
          origin: this.#originOfNew(programId),
          revisionId,
          now,
        });
    await this.#appendFresh(revision);
    await this.clearEditorDraft(programId);
    return revision;
  }

  /**
   * Stores edited content as a new personal program, for an edit that cannot be saved over the
   * program it started from. The origin is inherited; the source program is not touched.
   */
  async saveAsCopy(sourceId: string, program: WorkoutProgram, name: string): Promise<string> {
    const problems = programProblems(program, this.deps.catalog);
    if (problems.length > 0) throw new DecodeError('program', 'cannot be saved');
    const programId = createShortId('p', 6);
    await this.#appendFresh(
      createFirstRevision({
        program: setProgramName({ ...program, id: programId, version: 1 }, name),
        origin: this.personal(sourceId)?.head.origin ?? this.#originOfNew(sourceId),
        revisionId: createId(),
        now: this.deps.now(),
      }),
    );
    return programId;
  }

  /**
   * Puts the original content of a template back as the next revision of its personalized version.
   * Nothing is deleted: the earlier revisions stay in the chain, and the program stays active if it
   * was. A version that already equals the template is left alone.
   */
  async restoreTemplate(programId: string): Promise<void> {
    const template = this.templateOf(programId);
    if (!template) throw new ProgramUnavailableError();
    await this.#change(programId, (head) =>
      sameContent(head.program, template.program)
        ? null
        : { program: { ...template.program, id: head.programId, version: head.program.version } },
    );
  }

  /**
   * What the editor starts from for the personalized version of a template that has not been edited
   * yet: the template's content under the id of that version. `null` for any other program.
   */
  templateStart(programId: string): WorkoutProgram | null {
    const template = this.templateOf(programId);
    return template ? { ...template.program, id: programId, version: 1 } : null;
  }

  async rename(programId: string, name: string): Promise<void> {
    await this.#change(programId, (head) => ({ program: setProgramName(head.program, name) }));
  }

  async setArchived(programId: string, archived: boolean): Promise<void> {
    await this.#change(programId, (head) => (head.archived === archived ? null : { archived }));
  }

  /**
   * "Keep my version": every branch of device-only work that lost against the repository becomes
   * a new personal program of its own, and the old revisions are set aside, still readable. Returns
   * the ids of the new programs.
   */
  async keepLocalVersion(programId: string): Promise<string[]> {
    const snapshot = await this.deps.store.load();
    const lineage = resolveLineage(programId, snapshot.revisions);
    const conflicted = conflictedWork(lineage);
    if (!conflicted || !lineage.head) throw new ProgramChangedError();
    const now = this.deps.now();
    const copies = conflicted.tips.map((tip, index) => {
      const copyId = createShortId('p', 6);
      const suffix = conflicted.tips.length > 1 ? ` ${index + 1}` : '';
      const name = `${tip.program.name.he} (העתק מקומי${suffix})`;
      return createFirstRevision({
        program: setProgramName({ ...tip.program, id: copyId, version: 1 }, name),
        origin: tip.origin,
        revisionId: createId(),
        now,
      });
    });
    try {
      await this.deps.store.keepLocalWork({
        programId,
        setAside: conflicted.revisions.map(({ revisionId }) => revisionId),
        copies,
      });
    } catch (error) {
      if (error instanceof StaleProgramError) throw new ProgramChangedError();
      throw error;
    }
    await this.load();
    this.deps.onSaved();
    return copies.map(({ programId: id }) => id);
  }

  // Editor drafts --------------------------------------------------------------------------

  async loadEditorDraft(programId: string): Promise<EditorDraft | null> {
    try {
      const value = await this.deps.preferences.read(editorDraftKey(programId));
      return value === undefined || value === null ? null : decodeEditorDraft(value);
    } catch {
      return null;
    }
  }

  async saveEditorDraft(programId: string, draft: Omit<EditorDraft, 'updatedAt'>): Promise<void> {
    const value: EditorDraft = { ...draft, updatedAt: new Date(this.deps.now()).toISOString() };
    await this.deps.preferences.write(editorDraftKey(programId), value);
  }

  /**
   * A draft that was started from a revision that is no longer the head is moved out of the way:
   * the editor's own autosave writes to the normal key and must never replace it. It waits until
   * the user saves it as a new program or deletes it.
   */
  async parkEditorDraft(programId: string): Promise<EditorDraft | null> {
    const draft = await this.loadEditorDraft(programId);
    if (draft === null) return null;
    await this.deps.preferences.write(staleDraftKey(programId), draft);
    await this.deps.preferences.write(editorDraftKey(programId), null);
    return draft;
  }

  async loadStaleDraft(programId: string): Promise<EditorDraft | null> {
    try {
      const value = await this.deps.preferences.read(staleDraftKey(programId));
      return value === undefined || value === null ? null : decodeEditorDraft(value);
    } catch {
      return null;
    }
  }

  async clearStaleDraft(programId: string): Promise<void> {
    await this.deps.preferences.write(staleDraftKey(programId), null);
  }

  async clearEditorDraft(programId: string): Promise<void> {
    await this.deps.preferences.write(editorDraftKey(programId), null);
    const ids = await this.#newDraftIds();
    if (ids.includes(programId)) {
      await this.deps.preferences.write(
        NEW_DRAFTS_KEY,
        ids.filter((id) => id !== programId),
      );
    }
  }

  /** Programs that were started but never saved, which nothing else lists. */
  async listNewDrafts(): Promise<{ programId: string; name: string }[]> {
    const drafts: { programId: string; name: string }[] = [];
    for (const programId of await this.#newDraftIds()) {
      const draft = await this.loadEditorDraft(programId);
      if (draft?.baseRevisionId === null) drafts.push({ programId, name: draft.program.name.he });
    }
    return drafts;
  }

  async #newDraftIds(): Promise<string[]> {
    try {
      const value = await this.deps.preferences.read(NEW_DRAFTS_KEY);
      return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  }

  // Internals ------------------------------------------------------------------------------

  #defaultEntry(): TemplateEntry {
    const entry = this.deps.templates.find(
      ({ program }) => program.id === this.deps.defaultProgramId,
    );
    if (!entry) throw new Error('The default program is missing.');
    return entry;
  }

  #defaultProgram(): ActiveProgram {
    return { program: this.#defaultEntry().program, revisionId: null, source: 'template' };
  }

  /** Where the first revision of a program comes from: the template it personalizes, if any. */
  #originOfNew(programId: string): { templateId: string; templateVersion: number } | null {
    const template = this.templateOf(programId);
    return template
      ? { templateId: template.program.id, templateVersion: template.program.version }
      : null;
  }

  async #selectedId(): Promise<string | null> {
    try {
      const value = await this.deps.preferences.read(ACTIVE_KEY);
      const id =
        typeof value === 'object' && value !== null
          ? (value as { programId?: unknown }).programId
          : undefined;
      return typeof id === 'string' ? id : null;
    } catch {
      return null;
    }
  }

  #view(
    revisions: readonly RevisionState[],
    selected: string | null,
  ): Omit<ProgramsState, 'status' | 'unreadable'> {
    const ids = [...new Set(revisions.map(({ revision }) => revision.programId))];
    const personal: PersonalProgram[] = [];
    let incomplete = 0;
    for (const programId of ids) {
      const lineage = resolveLineage(programId, revisions);
      if (!lineage.head) {
        incomplete += 1;
        continue;
      }
      const base = this.templateOf(programId);
      personal.push({
        programId,
        head: lineage.head,
        lineage,
        conflict: conflictedWork(lineage),
        unknownExercises: missingExercises(lineage.head.program, this.deps.catalog),
        template: base
          ? { id: base.program.id, customized: !sameContent(lineage.head.program, base.program) }
          : null,
      });
    }
    personal.sort(
      (a, b) =>
        a.head.program.name.he.localeCompare(b.head.program.name.he, 'he') ||
        a.programId.localeCompare(b.programId),
    );

    // A template stands for its personalized version while this device has a usable one.
    const resolveTemplate = (entry: TemplateEntry): ActiveProgram => {
      const mine = personal.find(
        (item) => item.programId === templateDerivativeId(entry.program.id),
      );
      return mine && !mine.head.archived && mine.unknownExercises.length === 0
        ? { program: mine.head.program, revisionId: mine.head.revisionId, source: 'personal' }
        : { program: entry.program, revisionId: null, source: 'template' };
    };
    const fallback = resolveTemplate(this.#defaultEntry());
    const template = selected === null ? undefined : this.template(selected);
    const chosen =
      selected === null ? undefined : personal.find((item) => item.programId === selected);
    let active = fallback;
    let selectionIssue: SelectionIssue | null = null;
    if (template) {
      active = resolveTemplate(template);
    } else if (selected !== null && !chosen) {
      selectionIssue = 'missing';
    } else if (chosen?.head.archived) {
      selectionIssue = 'archived';
    } else if (chosen && chosen.unknownExercises.length > 0) {
      selectionIssue = 'needs-newer-app';
    } else if (chosen) {
      active = {
        program: chosen.head.program,
        revisionId: chosen.head.revisionId,
        source: 'personal',
      };
    }
    return { personal, incomplete, active, selectionIssue };
  }

  async #head(programId: string): Promise<ProgramRevision | null> {
    const { revisions } = await this.deps.store.load();
    return resolveLineage(programId, revisions).head;
  }

  /** A change to the head of a personal program; `null` from `change` means nothing to do. */
  async #change(
    programId: string,
    change: (head: ProgramRevision) => { program?: WorkoutProgram; archived?: boolean } | null,
  ): Promise<void> {
    const head = await this.#head(programId);
    if (!head) throw new ProgramUnavailableError();
    const update = change(head);
    if (update === null) return;
    if (update.program === head.program && update.archived === undefined) return;
    await this.#appendFresh(
      createNextRevision(head, { ...update, revisionId: createId(), now: this.deps.now() }),
    );
  }

  /** Appends and reloads. A revision that does not continue the head means "changed elsewhere". */
  async #appendFresh(revision: ProgramRevision): Promise<void> {
    try {
      await this.deps.store.append(revision);
    } catch (error) {
      if (error instanceof StaleProgramError) throw new ProgramChangedError();
      throw error;
    }
    await this.load();
    this.deps.onSaved();
  }
}
