/**
 * Data passed to the scenario builder dialog.
 *
 * @remarks
 * Discriminated union: `mode: 'create'` for new scenarios — optionally
 * pre-filled with context from the content explorer tree (course, program,
 * lesson, language pair ID); `mode: 'edit'` includes the scenario ID to edit.
 */
export type ScenarioBuilderDialogData =
  | {
      mode: 'create';
      lessonId?: string;
      courseId?: string;
      programId?: string;
      languagePairId?: number;
    }
  | { mode: 'edit'; scenarioId: string };

/**
 * Placement saved by the scenario dialog.
 *
 * @remarks
 * Mirrors the `Размещение` tab and lets the Content Explorer re-parent the
 * scenario node without an extra `GET /scenarios/{id}` request.
 */
export type ScenarioDialogPlacement = {
  languagePairId?: number;
  courseId?: string;
  programId?: string;
  lessonId?: string;
};

/**
 * Result returned from the scenario builder dialog.
 *
 * @remarks
 * `saved: true` indicates the scenario was successfully saved; `false` means the user discarded changes.
 * `scenarioId` is set on successful save (create: ID of the newly created scenario;
 * edit: ID of the updated scenario) and stays absent/undefined on cancel.
 * `placement` carries the hierarchy saved on the `Размещение` tab.
 */
export type ScenarioBuilderDialogResult = {
  saved: boolean;
  /** ID of the created/updated scenario (present only when `saved: true`). */
  scenarioId?: string;
  /** Hierarchy placement saved with the scenario. */
  placement?: ScenarioDialogPlacement;
};
