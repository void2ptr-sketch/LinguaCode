/**
 * Types for the import/export dialogs.
 */

/** Preview data shown in the import confirmation dialog. */
export type ImportPreview = {
  /** Title of the course/root in the bundle. */
  courseTitle: string;
  /** Number of programs in the bundle. */
  programCount: number;
  /** Number of lessons in the bundle. */
  lessonCount: number;
  /** Number of scenarios in the bundle. */
  scenarioCount: number;
  /** Number of cards in the bundle. */
  cardCount: number;
  /** Bundle file size in bytes. */
  fileSize?: number;
  /** Bundle format version. */
  version?: number;
  /** Root entity kind (course/program/lesson/scenario/card). */
  rootKind?: string;
  /** Root entity title. */
  rootTitle?: string;
  /** Human-readable attach target (parent node). */
  targetTitle?: string;
  /** Import mode: `attach` or `create-new-course`. */
  mode?: string;
  /** Non-fatal warnings to display. */
  warnings?: string[];
  /** Root is detached — import will be skipped. */
  detached?: boolean;
  /** Preview was produced by dryRun. */
  dryRun?: boolean;
};

/** Result returned when the user confirms the import. */
export type ImportConfirmResult = {
  /** Whether the user confirmed the import. */
  confirmed: true;
  /** Optional JSON text of the bundle (legacy consumers). */
  bundleJson?: string;
};

/** Action types for the export dialog. */
export type ExportAction =
  | { type: 'pdf'; withHints: boolean }
  | { type: 'json'; version: 'v1' | 'v2' | 'v3' | 'v4' | 'v5' }
  | { type: 'scorm' }
  | { type: 'import' };

/** Context passed to the export dialog. */
export type ExportDialogContext = {
  /** Kind of the exported entity. */
  entityKind: 'course' | 'program' | 'lesson' | 'scenario' | 'card';
  /** Dynamic set of export buttons. */
  exportActions: ExportAction[];
  /** Show import button. */
  importActions: boolean;
  /** Entity data (course, program, etc.). */
  data: Record<string, unknown>;
};

/** Result returned from the export dialog. */
export type ExportDialogResult = ExportAction | undefined;
