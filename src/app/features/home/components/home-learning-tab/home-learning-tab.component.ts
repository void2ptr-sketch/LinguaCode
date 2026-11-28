import {
  Component,
  ChangeDetectionStrategy,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { LearningResultsStore } from '../../../../entities/learning/model/learning-results.store';
import { UserStore } from '../../../../entities/user/model/user.store';
import { LearningDashboardService } from '../../../../entities/learning/services';
import {
  buildContinueLinkQueryParams,
  continueButtonLabel,
} from '../../types/learning-dashboard.types';

/**
 * Home learning tab component. Displays the learning dashboard with course progress,
 * roadmap, and a "Continue" button for resuming the last session.
 * @remarks Reloads automatically when the active language pair or results change.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-home-learning-tab',
  imports: [
    RouterLink,
    RouterOutlet,
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatProgressBarModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './home-learning-tab.component.html',
  styleUrl: './home-learning-tab.component.scss',
})
export class HomeLearningTabComponent {
  private readonly dashboard = inject(LearningDashboardService);
  private readonly userStore = inject(UserStore);
  private readonly resultsStore = inject(LearningResultsStore);

  /**
   * Whether the dashboard is currently loading course data.
   *
   * @remarks
   * Tied directly to `LearningDashboardService.loading`.
   */
  readonly loading = this.dashboard.loading;
  /**
   * Error message if the dashboard failed to load.
   *
   * @remarks
   * Tied directly to `LearningDashboardService.error`.
   */
  readonly error = this.dashboard.error;
  /**
   * Currently loaded course with its lessons.
   *
   * @remarks
   * Tied directly to `LearningDashboardService.course`.
   */
  readonly course = this.dashboard.course;
  /**
   * Resume target for the "Continue" button.
   *
   * @remarks
   * Tied directly to `LearningDashboardService.resumeTarget`.
   */
  readonly resumeTarget = this.dashboard.resumeTarget;
  /**
   * Learning roadmap for the current course.
   *
   * @remarks
   * Tied directly to `LearningDashboardService.roadmap`.
   */
  readonly roadmap = this.dashboard.roadmap;
  /**
   * Overall course progress data.
   *
   * @remarks
   * Tied directly to `LearningDashboardService.courseProgress`.
   */
  readonly courseProgress = this.dashboard.courseProgress;

  /** Current user's display name from the store. */
  readonly displayName = this.userStore.displayName;
  /** Formatted language pair label (e.g., "RU → EN"). */
  readonly languagePairLabel = this.userStore.languagePairLabel;

  /**
   * Computed query parameters for the "Continue" link.
   *
   * @remarks
   * Derived from `resumeTarget` via `buildContinueLinkQueryParams`. Returns `null` when
   * there is no valid resume target.
   */
  readonly continueQueryParams = computed(() => buildContinueLinkQueryParams(this.resumeTarget()));
  /**
   * Computed label for the "Continue" button.
   *
   * @remarks
   * Derived from `resumeTarget` via `continueButtonLabel`. Returns localized strings
   * such as "Continue: Lesson · Scenario" or "Start: Lesson".
   */
  readonly continueLabel = computed(() => continueButtonLabel(this.resumeTarget()));
  /**
   * Overall accuracy percentage from the results store.
   *
   * @remarks
   * Expressed as a number between 0 and 100.
   */
  readonly accuracyPercent = this.resultsStore.accuracyPercent;
  /**
   * Total number of learning results.
   *
   * @remarks
   * Exposed as a signal from `LearningResultsStore.totalCount`.
   */
  readonly totalResults = this.resultsStore.totalCount;

  /**
   * Promise that tracks the currently running reload.
   *
   * @remarks
   * Used to prevent the effect from triggering a new reload while a previous
   * one is still in flight. Unlike a boolean flag, a promise survives the
   * microtask queue — the effect can safely check it before calling reload().
   */
  private runningReload: Promise<void> | null = null;

  private readonly reloadOnContextChange = effect(() => {
    // Track only real context inputs (active pair + results). Reading
    // `loading`/`reloading` here would make the effect re-run every time
    // `reload()` flips those flags, producing an endless
    // reload → request storm loop.
    this.userStore.activeLanguagePairId();
    this.resultsStore.pairResults();

    untracked(() => {
      // Guard reads must stay untracked as well, otherwise they re-subscribe
      // the effect to the dashboard state it is supposed to gate.
      if (this.dashboard.loading() || this.dashboard.reloading() || this.runningReload) {
        return;
      }

      this.runningReload = this.dashboard
        .reload()
        .catch(() => undefined)
        .finally(() => {
          this.runningReload = null;
        });
    });
  });

  /**
   * Retries loading the dashboard data after a failure.
   *
   * @remarks
   * Calls `LearningDashboardService.reload()` to refresh the course, roadmap,
   * and resume target. Intended for use by a "Retry" button in the template.
   */
  retryLoad(): void {
    void this.dashboard.reload();
  }
}
