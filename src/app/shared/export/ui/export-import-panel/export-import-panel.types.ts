/**
 * Types for the universal ExportImportPanel component.
 */

/** Rendering mode for the export/import panel. */
export type ExportImportMode = 'inline' | 'dialog' | 'tab';

/** Entity kinds supported by the panel. */
export type ExportImportEntityKind = 'course' | 'program' | 'lesson' | 'scenario' | 'card';

/** Export action type (delegated to ExportService). */
export type ExportImportAction =
  | 'pdf-without-hints'
  | 'pdf-with-hints'
  | 'json'
  | 'scorm'
  | 'import'
  /** Импорт SCORM-пакета (ZIP) — доступен только для курса. */
  | 'import-scorm';

/** Context passed to the ExportImportPanel component. */
export type ExportImportContext = {
  /** Kind of the entity being exported/imported. */
  entityKind: ExportImportEntityKind;
  /** ID of the entity (may be empty for new/uncreated entities). */
  entityId: string;
  /** Rendering mode: inline buttons, dialog opener, or full tab. */
  mode?: ExportImportMode;
  /** Disable all actions. */
  disabled?: boolean;
  /** Show import button/action. */
  showImport?: boolean;
};

/** Event emitted when an export/import action is requested. */
export type ExportImportRequestedEvent = {
  /** The action to perform. */
  action: ExportImportAction;
  /**
   * Entity kind the panel was rendered for.
   *
   * @remarks
   * Optional for backward compatibility with hand-built events in tests;
   * `ExportImportPanel` always emits it. The page validates it against the
   * selected node when present.
   */
  entityKind?: ExportImportEntityKind;
  /** Entity ID the panel was rendered for (optional, see `entityKind`). */
  entityId?: string;
  /** The file selected for import (only for 'import' action). */
  file?: File;
};
