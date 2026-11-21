/**
 * Types for the import/export dialogs.
 */

/** Preview data shown in the import confirmation dialog. */
export type ImportPreview = {
  /** Title of the course in the bundle. */
  courseTitle: string;
  /** Number of programs in the bundle. */
  programCount: number;
  /** Number of lessons in the bundle. */
  lessonCount: number;
  /** Number of scenarios in the bundle. */
  scenarioCount: number;
  /** Number of cards in the bundle. */
  cardCount: number;
  /** Bundle file size in bytes (for warning about localStorage limits). */
  fileSize?: number;
};

/** Result returned when the user confirms the import. */
export type ImportConfirmResult = {
  /** Whether the user confirmed the import. */
  confirmed: true;
  /** The JSON text of the bundle to import. */
  bundleJson: string;
};

/** Action types for the export dialog. */
export type ExportAction =
  | { type: 'pdf'; withHints: boolean }
  | { type: 'json'; version: 'v1' | 'v2' | 'v3' | 'v4' }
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
