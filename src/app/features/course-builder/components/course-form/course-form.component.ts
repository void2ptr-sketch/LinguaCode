import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTabsModule } from '@angular/material/tabs';

import {
  ContentHierarchySelectorComponent,
  type HierarchyLevel,
  type HierarchyValue,
} from '../../../../entities/content-hierarchy';
import { courseAuthoringWithIdea } from '../../../../entities/course/utils/course-authoring.utils';
import type { CourseAuthoringStatus, CoursePracticeMode } from '../../../../entities/course/model';
import {
  COURSE_AUTHORING_STATUSES,
  DEFAULT_COURSE_PRACTICE_SETTINGS,
} from '../../../../entities/course/model';
import type { CourseRequiredTier } from '../../../../entities/course/repository/course-catalog.port';
import type { LanguagePairDto } from '../../../../entities/language-pair/api';
import { MarkdownFieldComponent } from '../../../../shared/utils/markdown-field';
import {
  ExportImportPanelComponent,
  type ExportImportRequestedEvent,
} from '../../../../shared/export/ui/export-import-panel';
import { FeedbackListComponent } from '../../../../entities/feedback/components/feedback-list.component';
import type { CourseFormDraft } from '../../types';

/**
 * Full form component for creating and editing courses.
 *
 * Provides UI controls for course title, description, practice settings,
 * and authoring metadata (status, idea).
 *
 * @remarks
 * Emits draft updates through the `draftChange` output for parent component synchronization.
 * @see CourseFormDraft
 */
@Component({
  selector: 'app-course-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatDividerModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTabsModule,
    MarkdownFieldComponent,
    ContentHierarchySelectorComponent,
    ExportImportPanelComponent,
    FeedbackListComponent,
  ],
  templateUrl: './course-form.component.html',
  styleUrl: './course-form.component.scss',
})
export class CourseFormComponent {
  /**
   * Required course form draft being edited or created.
   *
   * @remarks
   * Immutable from the component's perspective — use `draftChange` to emit updates.
   */
  readonly draft = input.required<CourseFormDraft>();
  /**
   * Entity ID (empty for new/uncreated entities).
   *
   * @remarks
   * Used by ExportImportPanel to determine if export is available.
   */
  readonly entityId = input<string>('');
  /**
   * Whether the form is in read-only mode.
   *
   * @remarks
   * When `true`, all input controls are disabled and no changes can be made.
   */
  readonly readOnly = input(false);

  /**
   * Available language pairs from the registry.
   *
   * @remarks
   * Populated by the parent dialog component via `LanguagePairsApiService.listAll()`.
   */
  readonly languagePairs = input<readonly LanguagePairDto[]>([]);

  /**
   * Emits the updated course form draft when the user makes changes.
   *
   * @remarks
   * The parent component (e.g., `CourseBuilderDialogComponent`) listens to this
   * output and updates its own signal with the new draft value.
   */
  readonly draftChange = output<CourseFormDraft>();

  /** Levels rendered on the course «Размещение» tab. */
  readonly hierarchyLevels: readonly HierarchyLevel[] = ['languagePair'];

  /** Current hierarchy value derived from the draft. */
  readonly hierarchyValue = computed<HierarchyValue>(() => ({
    languagePairId: this.draft().languagePairId,
  }));
  /**
   * Emits when the user requests an export or import action via ExportImportPanel.
   *
   * @remarks
   * The payload contains the action type and optionally the selected file for import.
   */
  readonly actionRequested = output<ExportImportRequestedEvent>();

  /** Available authoring status options (e.g., 'draft', 'planned', 'generating'). */
  readonly authoringStatusOptions = COURSE_AUTHORING_STATUSES;

  /**
   * Human-readable labels for course authoring status values.
   *
   * @remarks
   * Maps each `CourseAuthoringStatus` value to its display name in Russian.
   */
  readonly authoringStatusLabels: Record<CourseAuthoringStatus, string> = {
    draft: 'Черновик',
    planned: 'План готов',
    generating: 'Генерация',
    materialized: 'Материализовано',
    failed: 'Ошибка',
  };

  /**
   * Human-readable labels for course practice mode values.
   *
   * @remarks
   * Maps each `CoursePracticeMode` value to its display name in Russian.
   */
  readonly practiceModeLabels: Record<CoursePracticeMode, string> = {
    guided: 'Линейный (последовательный)',
    open: 'Свободный (выбор сценариев)',
  };

  /** Available required tier options for course access control. */
  readonly requiredTierOptions: readonly CourseRequiredTier[] = [
    'FREE',
    'STARTER',
    'GROWTH',
    'PREMIUM',
  ] as const;

  /**
   * Human-readable labels for course required tier values.
   *
   * @remarks
   * Maps each `CourseRequiredTier` value to its display name in Russian.
   */
  readonly requiredTierLabels: Record<CourseRequiredTier, string> = {
    FREE: 'Бесплатный',
    STARTER: 'Starter',
    GROWTH: 'Growth',
    PREMIUM: 'Premium',
  };

  /**
   * Emits the updated draft to the parent component.
   *
   * @param nextDraft — The new course form draft value.
   */
  updateDraft(nextDraft: CourseFormDraft): void {
    this.draftChange.emit(nextDraft);
  }

  /**
   * Updates the course title in the draft.
   *
   * @param value — The new title string.
   */
  updateTitle(value: string): void {
    this.updateDraft({ ...this.draft(), title: value });
  }

  /**
   * Updates the course description in the draft.
   *
   * @param value — The new description string.
   */
  updateDescription(value: string): void {
    this.updateDraft({ ...this.draft(), description: value });
  }

  /**
   * Toggles the published flag in the draft.
   *
   * @param value — Whether the course should be published.
   */
  updatePublished(value: boolean): void {
    this.updateDraft({ ...this.draft(), published: value });
  }

  /**
   * Updates the authoring idea in the draft.
   *
   * @param value — The new idea text (Markdown).
   */
  updateAuthoringIdea(value: string): void {
    this.updateDraft({
      ...this.draft(),
      authoring: courseAuthoringWithIdea(this.draft().authoring, value),
    });
  }

  /**
   * Updates the authoring status in the draft.
   *
   * @param value — The new `CourseAuthoringStatus` value.
   */
  updateAuthoringStatus(value: CourseAuthoringStatus): void {
    this.updateDraft({
      ...this.draft(),
      authoring: { ...this.draft().authoring, status: value },
    });
  }

  // ── Practice Settings ──

  /**
   * Updates the practice mode in the draft.
   *
   * @param value — The new `CoursePracticeMode` value.
   */
  updatePracticeMode(value: CoursePracticeMode): void {
    const draft = this.draft();
    this.updateDraft({
      ...draft,
      practiceSettings: {
        ...DEFAULT_COURSE_PRACTICE_SETTINGS,
        ...draft.practiceSettings,
        mode: value,
      },
    });
  }

  /**
   * Updates the `requireLessonForScenarios` setting.
   *
   * @param value — Whether scenarios require a lesson selection.
   */
  updateRequireLessonForScenarios(value: boolean): void {
    const draft = this.draft();
    this.updateDraft({
      ...draft,
      practiceSettings: {
        ...DEFAULT_COURSE_PRACTICE_SETTINGS,
        ...draft.practiceSettings,
        requireLessonForScenarios: value,
      },
    });
  }

  /**
   * Updates the `enforceLessonPrerequisites` setting.
   *
   * @param value — Whether lesson prerequisites are enforced during practice.
   */
  updateEnforceLessonPrerequisites(value: boolean): void {
    const draft = this.draft();
    this.updateDraft({
      ...draft,
      practiceSettings: {
        ...DEFAULT_COURSE_PRACTICE_SETTINGS,
        ...draft.practiceSettings,
        enforceLessonPrerequisites: value,
      },
    });
  }

  /**
   * Updates the `allowDifficultyFilter` setting.
   *
   * @param value — Whether difficulty filtering is allowed on the Scenarios tab.
   */
  updateAllowDifficultyFilter(value: boolean): void {
    const draft = this.draft();
    this.updateDraft({
      ...draft,
      practiceSettings: {
        ...DEFAULT_COURSE_PRACTICE_SETTINGS,
        ...draft.practiceSettings,
        allowDifficultyFilter: value,
      },
    });
  }

  // ── Required Tier & Slug ──

  /**
   * Updates the required tier in the draft.
   *
   * @param value — The new `CourseRequiredTier` value.
   */
  updateRequiredTier(value: CourseRequiredTier): void {
    this.updateDraft({ ...this.draft(), requiredTier: value });
  }

  /**
   * Updates the slug in the draft.
   *
   * @param value — The new slug string.
   */
  updateSlug(value: string): void {
    this.updateDraft({ ...this.draft(), slug: value });
  }

  /**
   * Updates the language pair ID in the draft.
   *
   * @param languagePairId — The numeric language pair ID, or null to clear.
   */
  onLanguagePairChange(languagePairId: number | null): void {
    this.updateDraft({
      ...this.draft(),
      languagePairId: languagePairId ?? undefined,
    });
  }

  /**
   * Applies the shared hierarchy selector value to the course draft.
   *
   * @param value - New hierarchy value.
   */
  onHierarchyChange(value: HierarchyValue): void {
    this.updateDraft({
      ...this.draft(),
      languagePairId: value.languagePairId,
    });
  }

  /**
   * Delegates export/import actions to the parent component.
   *
   * @param event — The action requested via ExportImportPanel.
   */
  onActionRequested(event: ExportImportRequestedEvent): void {
    this.actionRequested.emit(event);
  }
}
