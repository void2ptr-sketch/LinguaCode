/**
 * Inline feedback widget for quiz cards.
 *
 * @remarks
 * Appears after answer check (correct/incorrect). Opens a MatMenu with
 * feedback type selection and optional description. Uses FeedbackStore
 * for deduplication (checks if user already submitted feedback for this
 * entity).
 *
 * Generic — accepts entityType + entityId as signal inputs. Does not
 * import entities/card.
 *
 * @example
 * ```html
 * @if (feedback() === 'correct' || feedback() === 'incorrect') {
 *   <app-feedback-widget
 *     [entityType]="'CARD'"
 *     [entityId]="card().id"
 *   />
 * }
 * ```
 */
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  type Signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatMenu, MatMenuTrigger } from '@angular/material/menu';
import { FormsModule } from '@angular/forms';

import { FeedbackStore } from '../models/feedback.store';
import type { Feedback, FeedbackType, FeedbackSeverity } from '../models/feedback.types';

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

/** Material icons for feedback types (plan §2.1). */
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

/** Draft state for the feedback form. */
type FeedbackDraft = {
  type: FeedbackType | null;
  severity: FeedbackSeverity | null;
  description: string;
};

/**
 * Picks the newest feedback from a list.
 *
 * @remarks
 * The API does not guarantee ordering, so the "refine" mode must not rely on
 * the first array item. Sorting is done by `createdAt` (fallback: `id`).
 */
function pickLatestFeedback(items: readonly Feedback[]): Feedback | null {
  if (items.length === 0) {
    return null;
  }
  return items.reduce((latest, item) => {
    const latestTime = Date.parse(latest.createdAt) || 0;
    const itemTime = Date.parse(item.createdAt) || 0;
    if (itemTime !== latestTime) {
      return itemTime > latestTime ? item : latest;
    }
    return item.id > latest.id ? item : latest;
  });
}

@Component({
  selector: 'app-feedback-widget',
  standalone: true,
  imports: [MatButtonModule, MatIconModule, MatInputModule, MatMenuModule, FormsModule],
  templateUrl: './feedback-widget.component.html',
  styleUrl: './feedback-widget.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FeedbackWidgetComponent {
  private readonly store = inject(FeedbackStore);

  constructor() {
    // Pre-fill the draft as soon as the existing feedback is known. The Material
    // menu trigger opens the overlay before the button's `(click)` handler runs,
    // so pre-filling only in `openMenu()` leaves the first opening of the
    // "refine" menu empty (as if a new feedback were being added).
    effect(() => {
      const last = this.lastFeedback();
      if (!last) {
        return;
      }
      this.draft.set({
        type: last.feedbackType,
        severity: last.severity,
        description: last.description ?? '',
      });
    });
  }

  // ── Signal inputs ──

  readonly entityType = input.required<'CARD' | 'SCENARIO' | 'LESSON' | 'COURSE' | 'PROGRAM'>();
  readonly entityId = input.required<string | null>();

  // ── UI state ──

  readonly menuOpened = signal(false);
  readonly submitting = signal(false);

  readonly draft = signal<FeedbackDraft>({
    type: null,
    severity: null,
    description: '',
  });

  readonly descriptionLength = computed(() => this.draft().description.length);
  readonly isDirty = computed(() => {
    const d = this.draft();
    return d.type !== null || d.severity !== null || d.description.length > 0;
  });

  /** Whether the user already submitted feedback for this entity. */
  readonly hasExistingFeedback = computed(() => {
    const existing = this.store.myFeedbackForEntity()(this.entityType(), this.entityId());
    return existing.length > 0;
  });

  /** Latest submitted feedback for this entity (for "refine" mode). */
  readonly lastFeedback = computed(() =>
    pickLatestFeedback(this.store.myFeedbackForEntity()(this.entityType(), this.entityId())),
  );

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

  /** Exposed for template: available feedback types. */
  readonly types: Signal<readonly FeedbackType[]> = this.store.types;

  /** Exposed for template: available severities. */
  readonly severities: Signal<readonly FeedbackSeverity[]> = this.store.severities;

  // ── Menu ref ──

  readonly menu = viewChild(MatMenu);

  /** Trigger of the currently rendered menu (only one of the two buttons exists). */
  readonly menuTrigger = viewChild(MatMenuTrigger);

  // ── Actions ──

  /** Opens the feedback menu and pre-fills from existing feedback. */
  openMenu(): void {
    if (this.hasExistingFeedback()) {
      // Pre-fill from last feedback for "refine" mode
      const last = this.lastFeedback()!;
      this.draft.set({
        type: last.feedbackType,
        severity: last.severity,
        description: last.description ?? '',
      });
    } else {
      this.draft.set({ type: null, severity: null, description: '' });
    }
    this.menuOpened.set(true);
  }

  /** Closes the menu without submitting. */
  closeMenu(): void {
    // The menu content stops click propagation, so Material does not close the
    // overlay automatically — close the trigger explicitly.
    this.menuTrigger()?.closeMenu();
    this.menuOpened.set(false);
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
        entityType: this.entityType(),
        entityId: this.entityId(),
        feedbackType: draft.type,
        severity: draft.severity ?? undefined,
        description: draft.description || undefined,
        suggestedFix: undefined,
      });
      this.closeMenu();
    } catch {
      // Error is handled by the store (error signal + toast)
    } finally {
      this.submitting.set(false);
    }
  }

  /** Updates the draft type. */
  updateType(type: FeedbackType): void {
    this.draft.update((d) => ({ ...d, type }));
  }

  /** Updates the draft severity. */
  updateSeverity(severity: FeedbackSeverity): void {
    this.draft.update((d) => ({ ...d, severity }));
  }

  /** Updates the draft description. */
  updateDescription(description: string): void {
    this.draft.update((d) => ({ ...d, description }));
  }
}
