/**
 * Mode of the course builder dialog.
 *
 * @remarks
 * `create` — new course; `edit` — existing course.
 */
export type CourseBuilderDialogMode = 'create' | 'edit';

/**
 * Data passed to the course builder dialog.
 *
 * @remarks
 * Contains the mode and optional course ID for editing.
 */
export type CourseBuilderDialogData = {
  /** Dialog mode: create or edit. */
  mode: CourseBuilderDialogMode;
  /** Course ID when in edit mode; empty string in create mode. */
  courseId: string;
  /**
   * Forces the dialog into edit mode even when the current user is not
   * recognized as an author on the frontend (e.g. authorId mismatch).
   *
   * @remarks
   * Used by the content explorer («Редактировать в конструкторе курсов»).
   * Backend permissions are still enforced on save.
   */
  forceEdit?: boolean;
};

/**
 * Result returned from the course builder dialog.
 *
 * @remarks
 * `saved: true` indicates the course was successfully saved; `false` means the user discarded changes.
 * `imported: true` indicates a SCORM package was imported and a **new** course
 * was created — callers should refresh the course list/tree instead of the
 * edited node.
 */
export type CourseBuilderDialogResult = {
  saved: boolean;
  imported?: boolean;
};
