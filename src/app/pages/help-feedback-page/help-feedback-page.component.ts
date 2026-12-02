/**
 * General app feedback page.
 *
 * @remarks
 * Allows users to submit feedback about the app itself (no entity binding).
 * Uses `FeedbackStore` for submission. Form fields: type, description, screen.
 *
 * Route: `/help/feedback`
 *
 * @example
 * ```html
 * <!-- In app.routes.ts -->
 * {
 *   path: 'help/feedback',
 *   loadComponent: () =>
 *     import('./help-feedback-page.component').then((m) => m.HelpFeedbackPageComponent),
 * }
 * ```
 */
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  type Signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { FormsModule } from '@angular/forms';

import { FeedbackStore } from '../../entities/feedback/models/feedback.store';
import { MyFeedbackHistoryComponent } from '../../entities/feedback/components/my-feedback-history/my-feedback-history.component';
import type { FeedbackType, FeedbackSeverity } from '../../entities/feedback/models/feedback.types';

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

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-help-feedback-page',
  imports: [
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MyFeedbackHistoryComponent,
  ],
  templateUrl: './help-feedback-page.component.html',
  styleUrl: './help-feedback-page.component.scss',
})
export class HelpFeedbackPageComponent {
  private readonly store = inject(FeedbackStore);

  constructor() {
    // Load reference data when the page opens. The store call is idempotent and
    // retries if the bootstrap load failed (e.g. `401` before the user
    // authenticated), so the type/severity selects are never left empty.
    void this.store.loadReferences();
  }

  // ── UI state ──

  readonly submitting = signal(false);

  readonly draft = signal<FeedbackDraft>({
    type: null,
    severity: null,
    description: '',
    screen: '',
  });

  readonly descriptionLength = computed(() => this.draft().description.length);
  readonly isDirty = computed(() => {
    const d = this.draft();
    return (
      d.type !== null || d.severity !== null || d.description.length > 0 || d.screen.length > 0
    );
  });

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

  /** Submits the feedback form. */
  async submitFeedback(): Promise<void> {
    const draft = this.draft();
    if (draft.type === null) {
      return;
    }

    this.submitting.set(true);

    try {
      await this.store.createFeedback({
        entityType: 'APP',
        entityId: null,
        feedbackType: draft.type,
        severity: draft.severity ?? undefined,
        description: draft.description || undefined,
        suggestedFix: draft.screen ? `Экран: ${draft.screen}` : undefined,
      });

      // Reset form on success
      this.draft.set({ type: null, severity: null, description: '', screen: '' });
    } catch {
      // Error is handled by the store (error signal + toast)
    } finally {
      this.submitting.set(false);
    }
  }
}
