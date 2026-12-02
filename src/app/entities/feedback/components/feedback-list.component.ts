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
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';

import { FeedbackCardComponent } from './feedback-card/feedback-card.component';
import { FeedbackStore } from '../models/feedback.store';
import { sortFeedbacks } from '../lib/feedback-status';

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

  // ── Data from store ──

  readonly loading = this.store.loading;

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
}
