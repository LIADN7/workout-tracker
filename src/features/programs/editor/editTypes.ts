import type { WorkoutProgram } from '../../../domain/program.ts';

/** Applies a pure change to the program being edited. */
export type Edit = (change: (program: WorkoutProgram) => WorkoutProgram) => void;

/** Moves keyboard focus to the control with this key once the change has been drawn. */
export type RequestFocus = (key: string, fallback?: string) => void;
