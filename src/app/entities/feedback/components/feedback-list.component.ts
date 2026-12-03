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

import {
  FeedbackCardComponent,
  type FeedbackStatusChange,
} from './feedback-card/feedback-card.component';
import { FeedbackStore } from '../models/feedback.store';
import { sortFeedbacks } from '../lib/feedback-status';
import type { Feedback } from '../models/feedback.types';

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

  // ── Signal inputs ──

  /** Filter by entity type (for builder tabs). */
  readonly entityType = input<string | null>(null);

  /** Filter by entity ID (for builder tabs). */
  readonly entityId = input<string | null>(null);

  /** Whether the current user may review feedbacks (author/admin panel). */
  readonly reviewable = input(false);

  /** Current user ID, used to prevent self-review. */
  readonly currentUserId = input<string | null>(null);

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
  }

  // ── Derived ──

  /** Filtered and sorted feedbacks. */
  readonly feedbacks = computed(() => {
    const type = this.entityType();
    const id = this.entityId();

    let filtered = this.store.allFeedbacks();
    if (type) filtered = filtered.filter((fb) => fb.entityType === type);
    if (id) filtered = filtered.filter((fb) => fb.entityId === id);

    return sortFeedbacks(filtered);
  });

  /** Whether the current user may review a specific feedback. */
  canReviewFor(feedback: Feedback): boolean {
    if (!this.reviewable()) {
      return false;
    }
    const currentUserId = this.currentUserId();
    // Separation of duties: an author cannot review their own feedback.
    return currentUserId === null || String(feedback.userId) !== String(currentUserId);
  }

  /** Bubbles a card status change to the hosting panel. */
  onStatusChange(feedback: Feedback, change: FeedbackStatusChange): void {
    this.statusChange.emit({
      feedbackId: feedback.id,
      version: feedback.version,
      ...change,
    });
  }
}
