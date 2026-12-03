/**
 * Feedback submission dialog.
 *
 * @remarks
 * Contains the general app feedback form (type, severity, screen, description).
 * Opened from `/help/feedback` via `FeedbackFormDialogService` by the
 * «Оставить обращение» button, so the page itself only shows the user's
 * feedback history.
 *
 * Uses `FeedbackStore` for reference data and submission.
 */
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  type Signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { getApiErrorMessage } from '../../../../shared/api/api-error.utils';
import { FeedbackStore } from '../../models/feedback.store';
import {
  FeedbackConflictError,
  type FeedbackSeverity,
  type FeedbackType,
} from '../../models/feedback.types';

/** Result returned when the dialog closes after a successful submission. */
export type FeedbackFormDialogResult = { submitted: boolean };

/** Maximum length for the description field. */
const DESCRIPTION_MAX_LENGTH = 500;

/** Labels for feedback types (Russian). */
const TYPE_LABELS: Record<string, string> = {
  WRONG_TEXT: 'Неправильный текст',
  TOO_DIFFICULT: 'Слишком сложно',
  NEEDS_EXAMPLE: 'Нужен пример',
  NEEDS_CODE: 'Нужен пиньинь/код',
  OTHER: 'Другое',
};

/** Material icons for feedback types. */
const TYPE_ICONS: Record<string, string> = {
  WRONG_TEXT: 'edit',
  TOO_DIFFICULT: 'warning',
  NEEDS_EXAMPLE: 'lightbulb',
  NEEDS_CODE: 'code',
  OTHER: 'help',
};

/** Labels for severity levels (Russian). */
const SEVERITY_LABELS: Record<string, string> = {
  LOW: 'Низкий',
  MEDIUM: 'Средний',
  HIGH: 'Высокий',
  CRITICAL: 'Критический',
};

/** Material icons for severity levels. */
const SEV_ICONS: Record<string, string> = {
  LOW: 'check_circle',
  MEDIUM: 'info',
  HIGH: 'warning',
  CRITICAL: 'error',
};

/** Screen options for app feedback (Russian). */
const SCREEN_OPTIONS = [
  { value: 'cards-select', label: 'Карточки / Практика' },
  { value: 'course-builder', label: 'Конструктор курсов' },
  { value: 'scenario-builder', label: 'Конструктор сценариев' },
  { value: 'card-editor', label: 'Редактор карточек' },
  { value: 'home', label: 'Главная / Обучение' },
  { value: 'user', label: 'Профиль' },
  { value: 'other', label: 'Другое' },
];

/** Default severity by feedback type (plan §6). */
const DEFAULT_SEVERITY_BY_TYPE: Record<string, FeedbackSeverity> = {
  WRONG_TEXT: 'HIGH',
  TOO_DIFFICULT: 'MEDIUM',
  NEEDS_EXAMPLE: 'MEDIUM',
  NEEDS_CODE: 'LOW',
  OTHER: 'LOW',
};

/** Draft state for the feedback form. */
type FeedbackDraft = {
  type: FeedbackType | null;
  severity: FeedbackSeverity | null;
  description: string;
  screen: string;
};

/** Empty draft used on open and after reset. */
const EMPTY_DRAFT: FeedbackDraft = {
  type: null,
  severity: null,
  description: '',
  screen: '',
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-feedback-form-dialog',
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: './feedback-form-dialog.component.html',
  styleUrl: './feedback-form-dialog.component.scss',
})
export class FeedbackFormDialogComponent {
  private readonly store = inject(FeedbackStore);
  private readonly dialogRef =
    inject<MatDialogRef<FeedbackFormDialogComponent, FeedbackFormDialogResult | undefined>>(
      MatDialogRef,
    );

  constructor() {
    // The dialog can be opened before the bootstrap load finished (e.g. `401`
    // before authentication), so request references on open as well. The store
    // call is idempotent and retries if the previous attempt failed.
    void this.store.loadReferences();
  }

  // ── UI state ──

  readonly submitting = signal(false);

  /** Conflict message shown when an active feedback already exists. */
  readonly conflictMessage = signal<string | null>(null);

  readonly draft = signal<FeedbackDraft>({ ...EMPTY_DRAFT });

  readonly descriptionLength = computed(() => this.draft().description.length);

  /** Labels for feedback types. */
  readonly typeLabels = TYPE_LABELS;

  /** Icons for feedback types. */
  readonly typeIcons = TYPE_ICONS;

  /** Labels for severity levels. */
  readonly sevLabels = SEVERITY_LABELS;

  /** Icons for severity levels. */
  readonly sevIcons = SEV_ICONS;

  /** Max description length. */
  readonly descriptionMaxLength = DESCRIPTION_MAX_LENGTH;

  /** Screen options. */
  readonly screenOptions = SCREEN_OPTIONS;

  /** Exposed for template: available feedback types. */
  readonly types: Signal<readonly FeedbackType[]> = this.store.types;

  /** Exposed for template: available severities. */
  readonly severities: Signal<readonly FeedbackSeverity[]> = this.store.severities;

  // ── Actions ──

  /** Updates the draft type and sets default severity. */
  updateType(type: FeedbackType): void {
    const defaultSeverity = DEFAULT_SEVERITY_BY_TYPE[type] ?? null;
    this.draft.update((d) => ({ ...d, type, severity: d.severity ?? defaultSeverity }));
  }

  /** Updates the draft severity. */
  updateSeverity(severity: FeedbackSeverity): void {
    this.draft.update((d) => ({ ...d, severity }));
  }

  /** Updates the draft description. */
  updateDescription(description: string): void {
    this.draft.update((d) => ({ ...d, description }));
  }

  /** Updates the draft screen. */
  updateScreen(screen: string): void {
    this.draft.update((d) => ({ ...d, screen }));
  }

  /** Resets the form to its initial state. */
  resetDraft(): void {
    this.draft.set({ ...EMPTY_DRAFT });
    this.conflictMessage.set(null);
  }

  /** Closes the dialog without submitting. */
  cancel(): void {
    this.dialogRef.close(undefined);
  }

  /** Submits the feedback form and closes the dialog on success. */
  async submitFeedback(): Promise<void> {
    const draft = this.draft();
    if (draft.type === null || this.submitting()) {
      return;
    }

    this.submitting.set(true);
    this.conflictMessage.set(null);

    try {
      const created = await this.store.createFeedback({
        entityType: 'APP',
        entityId: null,
        feedbackType: draft.type,
        severity: draft.severity ?? undefined,
        description: draft.description || undefined,
        suggestedFix: draft.screen ? `Экран: ${draft.screen}` : undefined,
      });

      // The store sets its own error state on failure and keeps the dialog open
      // so the user can retry without losing the draft.
      if (created !== null) {
        this.dialogRef.close({ submitted: true });
      } else {
        this.conflictMessage.set(this.store.error() ?? 'Не удалось отправить отзыв');
      }
    } catch (error) {
      this.conflictMessage.set(
        error instanceof FeedbackConflictError
          ? error.message
          : getApiErrorMessage(error, 'Не удалось отправить отзыв'),
      );
    } finally {
      this.submitting.set(false);
    }
  }
}
