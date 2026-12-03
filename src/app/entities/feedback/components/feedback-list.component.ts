/**
 * Generic feedback list component.
 *
 * @remarks
 * Displays all feedbacks (author/admin selection) with optional filtering by
 * entity type and entity ID. Rendering of an individual entry is delegated to
 * `FeedbackCardComponent`.
 *
 * Used by `/tools/feedback`, `/admin/feedback`, and builder tabs.
 */
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';

import {
  FeedbackCardComponent,
  type FeedbackStatusChange,
} from './feedback-card/feedback-card.component';
import { toFeedbackApiError } from '../models/feedback.errors';
import { FeedbackStore } from '../models/feedback.store';
import { sortFeedbacks } from '../lib/feedback-status';
import type { Feedback, FeedbackScope, FeedbackStatus } from '../models/feedback.types';

/** Status change event bubbled up from a card. */
export type FeedbackListStatusChange = FeedbackStatusChange & {
  feedbackId: number;
  version?: number;
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-feedback-list',
  imports: [FeedbackCardComponent, MatCardModule, MatIconModule, MatProgressBarModule],
  templateUrl: './feedback-list.component.html',
  styleUrl: './feedback-list.component.scss',
})
export class FeedbackListComponent {
  private readonly store = inject(FeedbackStore);
  private readonly snackBar = inject(MatSnackBar);

  // ── Signal inputs ──

  /** Filter by entity type (for builder tabs). */
  readonly entityType = input<string | null>(null);

  /** Filter by entity ID (for builder tabs). */
  readonly entityId = input<string | null>(null);

  /** Whether the current user may review feedbacks (author/admin panel). */
  readonly reviewable = input(false);

  /** Current user ID, used to prevent self-review. */
  readonly currentUserId = input<string | null>(null);

  /**
   * Optional role-based scope.
   *
   * @remarks
   * When omitted, the list keeps the legacy behaviour (reads `allFeedbacks`
   * and filters by `entityType`/`entityId` for builder tabs). When provided,
   * the list renders `store.currentFeedbacks` for the active scope instead.
   */
  readonly scope = input<FeedbackScope | null>(null);

  /** Emits a status change request to the hosting panel. */
  readonly statusChange = output<FeedbackListStatusChange>();

  // ── Data from store ──

  readonly loading = this.store.loading;

  /** Error message from the store, if the last load failed. */
  readonly error = this.store.error;

  constructor() {
    // Builder tabs render this list for a single entity and are not backed by
    // the author/admin panel, which is the only other place that triggers
    // `loadAllFeedbacks`. Load the entity-scoped selection lazily when the tab
    // opens so the feedback actually appears instead of an empty list.
    effect(() => {
      const type = this.entityType();
      if (!type) {
        return;
      }
      void this.store.loadAllFeedbacks({
        pageable: { page: 0, size: 100 },
        entityType: type,
      });
    });

    // Load clarification threads lazily for active feedbacks. The cache
    // presence check keeps the effect idempotent after the load writes back.
    effect(() => {
      const cache = this.store.commentsByFeedback();
      for (const feedback of this.feedbacks()) {
        if (this.isActive(feedback.status) && !cache.has(feedback.id)) {
          void this.store.loadCommentsFor(feedback.id);
        }
      }
    });
  }

  // ── Derived ──

  /** Filtered and sorted feedbacks. */
  readonly feedbacks = computed(() => {
    if (this.scope()) {
      return sortFeedbacks(this.store.currentFeedbacks());
    }

    const type = this.entityType();
    const id = this.entityId();

    let filtered = this.store.allFeedbacks();
    if (type) filtered = filtered.filter((fb) => fb.entityType === type);
    if (id) filtered = filtered.filter((fb) => fb.entityId === id);

    return sortFeedbacks(filtered);
  });

  /** Whether the current user may review a specific feedback. */
  canReviewFor(feedback: Feedback): boolean {
    if (!this.reviewable() || !this.isActive(feedback.status)) {
      return false;
    }
    const currentUserId = this.currentUserId();
    // Separation of duties: an author cannot review their own feedback.
    return currentUserId === null || String(feedback.userId) !== String(currentUserId);
  }

  /** Whether the current user may comment on a specific feedback. */
  canCommentFor(feedback: Feedback): boolean {
    if (!this.isActive(feedback.status)) {
      return false;
    }
    if (this.reviewable()) {
      return true;
    }
    const currentUserId = this.currentUserId();
    return currentUserId !== null && String(feedback.userId) === String(currentUserId);
  }

  /** Comments cached for a feedback. */
  commentsFor(feedback: Feedback) {
    return this.store.commentsFor(feedback.id);
  }

  /** Applies a card status change through the store and notifies the panel. */
  async onStatusChange(feedback: Feedback, change: FeedbackStatusChange): Promise<void> {
    try {
      await this.store.changeStatus(
        feedback.id,
        change.status,
        change.authorReply,
        feedback.version,
      );
      this.snackBar.open('Статус обновлён', 'OK', { duration: 3000 });
      this.statusChange.emit({
        feedbackId: feedback.id,
        version: feedback.version,
        ...change,
      });
    } catch (error) {
      const typed = toFeedbackApiError(error);
      this.snackBar.open(
        typed?.message ?? this.store.error() ?? 'Не удалось обновить статус',
        'OK',
        { duration: 4000 },
      );
    }
  }

  /** Adds a clarification comment through the store. */
  async onAddComment(feedback: Feedback, body: string): Promise<void> {
    const created = await this.store.addCommentTo(feedback.id, body);
    if (!created) {
      this.snackBar.open(this.store.error() ?? 'Не удалось добавить уточнение', 'OK', {
        duration: 4000,
      });
    }
  }

  /** Whether a status is still open for review and comments. */
  private isActive(status: FeedbackStatus): boolean {
    return status === 'NEW' || status === 'UNDER_REVIEW';
  }
}
