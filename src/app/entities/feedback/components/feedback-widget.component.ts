/**
 * Inline feedback widget for quiz cards.
 *
 * @remarks
 * Appears after answer check (correct/incorrect). Resolves the current user's
 * active feedback for the entity and opens the menu in one of three modes:
 *
 * - **create** — no active feedback; the form starts empty;
 * - **edit** — active feedback in `NEW`; the form is pre-filled and submits
 *   through `PUT /feedback/{id}`;
 * - **clarify** — active feedback in `UNDER_REVIEW`; content fields are
 *   read-only and the user can add a clarification comment.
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
import { MatSnackBar } from '@angular/material/snack-bar';
import { FormsModule } from '@angular/forms';

import { getApiErrorMessage } from '../../../shared/api/api-error.utils';
import { FEEDBACK_ERROR_MESSAGES, readFeedbackErrorCode } from '../models/feedback.errors';
import { FeedbackStore } from '../models/feedback.store';
import {
  FeedbackConflictError,
  type Feedback,
  type FeedbackComment,
  type FeedbackType,
  type FeedbackSeverity,
} from '../models/feedback.types';

/** Maximum length for the description field. */
const DESCRIPTION_MAX_LENGTH = 500;

/** Maximum length for a clarification comment. */
const COMMENT_MAX_LENGTH = 1000;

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

/** Labels for feedback statuses (Russian). */
const STATUS_LABELS: Record<string, string> = {
  NEW: 'Новый',
  UNDER_REVIEW: 'На рассмотрении',
  RESOLVED: 'Разрешён',
  REJECTED: 'Отклонён',
};

/** Draft state for the feedback form. */
type FeedbackDraft = {
  type: FeedbackType | null;
  severity: FeedbackSeverity | null;
  description: string;
};

/** Empty draft. */
const EMPTY_DRAFT: FeedbackDraft = {
  type: null,
  severity: null,
  description: '',
};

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
  private readonly snackBar = inject(MatSnackBar);

  /** Guards against stale active-lookup responses when the card changes. */
  #loadToken = 0;

  constructor() {
    // Resolve the active feedback as soon as the entity is known. The Material
    // menu trigger opens the overlay before the button's `(click)` handler runs,
    // so pre-filling only in `openMenu()` would leave the first opening of the
    // "refine" menu empty (as if a new feedback were being added).
    effect(() => {
      const entityType = this.entityType();
      const entityId = this.entityId();

      // Optimistic pre-fill from the in-memory cache so the menu opens with the
      // active feedback immediately; the API lookup below reconciles it.
      const cached = this.store
        .myFeedbackForEntity()(entityType, entityId)
        .filter((fb) => fb.status === 'NEW' || fb.status === 'UNDER_REVIEW')
        .sort((a, b) => b.id - a.id)[0];
      if (cached) {
        this.activeFeedback.set(cached);
        this.applyDraft(cached);
      }

      void this.loadActive(entityType, entityId);
    });
  }

  // ── Signal inputs ──

  readonly entityType = input.required<'CARD' | 'SCENARIO' | 'LESSON' | 'COURSE' | 'PROGRAM'>();
  readonly entityId = input.required<string | null>();

  // ── UI state ──

  readonly menuOpened = signal(false);
  readonly submitting = signal(false);
  readonly loadingActive = signal(false);
  readonly conflictMessage = signal<string | null>(null);

  /** Current user's active feedback for this entity, if any. */
  readonly activeFeedback = signal<Feedback | null>(null);

  /** Clarification comments loaded for an `UNDER_REVIEW` feedback. */
  readonly comments = signal<readonly FeedbackComment[]>([]);

  readonly commentDraft = signal('');

  readonly draft = signal<FeedbackDraft>({ ...EMPTY_DRAFT });

  readonly descriptionLength = computed(() => this.draft().description.length);
  readonly commentLength = computed(() => this.commentDraft().length);

  readonly isDirty = computed(() => {
    const d = this.draft();
    return d.type !== null || d.severity !== null || d.description.length > 0;
  });

  /** Whether the user already submitted feedback for this entity. */
  readonly hasExistingFeedback = computed(() => this.activeFeedback() !== null);

  /** Active feedback (kept for template/tests compatibility). */
  readonly lastFeedback = computed(() => this.activeFeedback());

  /** Current active status, or `null` when there is no active feedback. */
  readonly activeStatus = computed(() => this.activeFeedback()?.status ?? null);

  /** Whether the feedback is being reviewed by the content author. */
  readonly isUnderReview = computed(() => this.activeStatus() === 'UNDER_REVIEW');

  /**
   * Whether the content fields can be edited.
   *
   * @remarks
   * New feedbacks and `NEW` feedbacks are editable; `UNDER_REVIEW` feedbacks
   * accept clarifications only.
   */
  readonly isEditable = computed(() => {
    const status = this.activeStatus();
    return status === null || status === 'NEW';
  });

  /** Whether the submit button is enabled. */
  readonly canSubmit = computed(() => {
    if (this.submitting()) {
      return false;
    }
    if (this.isUnderReview()) {
      return this.commentDraft().trim().length > 0;
    }
    return this.draft().type !== null;
  });

  /** Labels for feedback types. */
  readonly typeLabels = TYPE_LABELS;

  /** Icons for feedback types. */
  readonly typeIcons = TYPE_ICONS;

  /** Labels for severity levels. */
  readonly sevLabels = SEVERITY_LABELS;

  /** Icons for severity levels. */
  readonly sevIcons = SEV_ICONS;

  /** Labels for statuses. */
  readonly statusLabels = STATUS_LABELS;

  /** Max description length. */
  readonly descriptionMaxLength = DESCRIPTION_MAX_LENGTH;

  /** Max comment length. */
  readonly commentMaxLength = COMMENT_MAX_LENGTH;

  /** Exposed for template: available feedback types. */
  readonly types: Signal<readonly FeedbackType[]> = this.store.types;

  /** Exposed for template: available severities. */
  readonly severities: Signal<readonly FeedbackSeverity[]> = this.store.severities;

  // ── Menu ref ──

  readonly menu = viewChild(MatMenu);

  /** Trigger of the currently rendered menu (only one of the two buttons exists). */
  readonly menuTrigger = viewChild(MatMenuTrigger);

  // ── Actions ──

  /** Opens the feedback menu and pre-fills from the active feedback. */
  openMenu(): void {
    const active = this.activeFeedback();
    this.applyDraft(active);
    this.conflictMessage.set(null);
    this.menuOpened.set(true);
    // Reconcile the optimistic snapshot with the server so the next `PUT`
    // carries a fresh `version` (a stale one causes `409 STALE_VERSION`).
    void this.refreshActive();
  }

  /** Closes the menu without submitting. */
  closeMenu(): void {
    // The menu content stops click propagation, so Material does not close the
    // overlay automatically — close the trigger explicitly.
    this.menuTrigger()?.closeMenu();
    this.menuOpened.set(false);
  }

  /** Submits the feedback form: create, update, or add a clarification. */
  async submitFeedback(): Promise<void> {
    const draft = this.draft();
    const active = this.activeFeedback();

    if (active && active.status === 'UNDER_REVIEW') {
      await this.submitComment(active);
      return;
    }

    if (draft.type === null || this.submitting()) {
      return;
    }

    const type = draft.type;
    this.submitting.set(true);
    this.conflictMessage.set(null);

    try {
      if (active) {
        const updated = await this.saveUpdate(active, draft, type);
        this.finishUpdate(updated);
        return;
      }

      const created = await this.store.createFeedback({
        entityType: this.entityType(),
        entityId: this.entityId(),
        feedbackType: type,
        severity: draft.severity ?? undefined,
        description: draft.description || undefined,
        suggestedFix: undefined,
      });

      if (created) {
        this.activeFeedback.set(created);
        this.applyDraft(created);
        this.closeMenu();
        this.notifySuccess('Отзыв отправлен');
      }
    } catch (error) {
      await this.handleSubmitError(error, draft);
    } finally {
      this.submitting.set(false);
    }
  }

  /** Repeats the last failed submission without losing the draft. */
  async retrySubmit(): Promise<void> {
    if (this.submitting()) {
      return;
    }
    await this.submitFeedback();
  }

  /** Adds a clarification comment to an `UNDER_REVIEW` feedback. */
  private async submitComment(active: Feedback): Promise<void> {
    const body = this.commentDraft().trim();
    if (!body || this.submitting()) {
      return;
    }

    this.submitting.set(true);
    this.conflictMessage.set(null);

    try {
      const comment = await this.store.addComment(active.id, body);
      if (comment) {
        this.comments.update((items) => [...items, comment]);
        this.commentDraft.set('');
        this.closeMenu();
      }
    } finally {
      this.submitting.set(false);
    }
  }

  /**
   * Persists an update, transparently retrying once when the `version` is stale.
   *
   * @remarks
   * The user's draft is never overwritten by the freshly fetched feedback: only
   * the optimistic-locking metadata (`version`, `status`) is refreshed, then the
   * same payload is retried. A second `STALE_VERSION` is surfaced to the user.
   */
  private async saveUpdate(
    active: Feedback,
    draft: FeedbackDraft,
    type: FeedbackType,
    allowRetry = true,
  ): Promise<Feedback> {
    const version = await this.resolveVersion(active);

    try {
      return await this.store.updateFeedback(active.id, {
        feedbackType: type,
        severity: draft.severity ?? undefined,
        description: draft.description || undefined,
        version,
      });
    } catch (error) {
      const code =
        error instanceof FeedbackConflictError ? error.code : readFeedbackErrorCode(error);

      if (allowRetry && code === 'STALE_VERSION') {
        const fresh = await this.store.getById(active.id);
        if (fresh) {
          this.syncMeta(fresh);
          return this.saveUpdate(fresh, draft, type, false);
        }
      }

      throw error;
    }
  }

  /** Returns a usable `version`, fetching it when the snapshot has none. */
  private async resolveVersion(active: Feedback): Promise<number | undefined> {
    if (typeof active.version === 'number') {
      return active.version;
    }
    const fresh = await this.store.getById(active.id);
    if (fresh) {
      this.syncMeta(fresh);
      return fresh.version;
    }
    return undefined;
  }

  /** Applies a successful update to the widget state and closes the menu. */
  private finishUpdate(updated: Feedback): void {
    this.activeFeedback.set(updated);
    this.applyDraft(updated);
    this.closeMenu();
    this.notifySuccess('Изменения сохранены');
  }

  /** Turns a failed submission into a visible message and a recoverable state. */
  private async handleSubmitError(error: unknown, draft: FeedbackDraft): Promise<void> {
    const code = error instanceof FeedbackConflictError ? error.code : readFeedbackErrorCode(error);
    const active = this.activeFeedback();

    if (code === 'ACTIVE_FEEDBACK_EXISTS') {
      await this.handleConflict(error);
      return;
    }

    if ((code === 'FEEDBACK_NOT_EDITABLE' || code === 'FEEDBACK_CLOSED') && active) {
      const fresh = await this.store.getById(active.id);
      if (fresh && fresh.status !== 'NEW') {
        if (fresh.status === 'UNDER_REVIEW') {
          this.syncMeta(fresh);
          const text = draft.description.trim();
          if (text && !this.commentDraft().trim()) {
            this.commentDraft.set(text);
          }
        } else {
          // Closed feedback: keep the user's text and offer a new submission.
          this.activeFeedback.set(null);
          this.draft.set({ ...draft });
          this.commentDraft.set('');
        }
        this.conflictMessage.set(FEEDBACK_ERROR_MESSAGES[code]);
        return;
      }
    }

    if (code === 'STALE_VERSION') {
      this.conflictMessage.set(FEEDBACK_ERROR_MESSAGES.STALE_VERSION);
      return;
    }

    this.conflictMessage.set(
      error instanceof FeedbackConflictError
        ? error.message
        : getApiErrorMessage(error, 'Не удалось сохранить изменения. Попробуйте ещё раз'),
    );
  }

  /** Switches to the existing feedback after a `409 Conflict`. */
  private async handleConflict(error: unknown): Promise<void> {
    if (!(error instanceof FeedbackConflictError)) {
      return;
    }

    this.conflictMessage.set(error.message);

    const active =
      (await this.store.getActiveFeedback({
        entityType: this.entityType(),
        entityId: this.entityId(),
      })) ??
      (error.existingFeedbackId !== null
        ? await this.store.getById(error.existingFeedbackId)
        : null);

    if (active) {
      this.activeFeedback.set(active);
      this.applyDraft(active);
      if (active.status === 'UNDER_REVIEW') {
        void this.loadComments(active.id);
      }
    }
  }

  /** Refreshes the active feedback metadata without touching the user's draft. */
  private async refreshActive(): Promise<void> {
    const active = await this.store.getActiveFeedback({
      entityType: this.entityType(),
      entityId: this.entityId(),
    });
    if (!active) {
      return;
    }
    const current = this.activeFeedback();
    this.activeFeedback.set(active);
    if (!current || current.id !== active.id) {
      if (!this.isDirty()) {
        this.applyDraft(active);
      }
    }
    if (active.status === 'UNDER_REVIEW' && current?.status !== 'UNDER_REVIEW') {
      void this.loadComments(active.id);
    }
  }

  /** Updates the optimistic-locking metadata without overwriting the draft. */
  private syncMeta(feedback: Feedback): void {
    this.activeFeedback.set(feedback);
    if (feedback.status === 'UNDER_REVIEW') {
      void this.loadComments(feedback.id);
    }
  }

  /** Shows a transient confirmation toast. */
  private notifySuccess(message: string): void {
    this.snackBar.open(message, 'Закрыть', { duration: 3000 });
  }

  /** Updates the draft type. */
  updateType(type: FeedbackType): void {
    if (!this.isEditable()) {
      return;
    }
    this.draft.update((d) => ({ ...d, type }));
  }

  /** Updates the draft severity. */
  updateSeverity(severity: FeedbackSeverity): void {
    if (!this.isEditable()) {
      return;
    }
    this.draft.update((d) => ({ ...d, severity }));
  }

  /** Updates the draft description. */
  updateDescription(description: string): void {
    if (!this.isEditable()) {
      return;
    }
    this.draft.update((d) => ({ ...d, description }));
  }

  /** Updates the clarification comment. */
  updateComment(comment: string): void {
    this.commentDraft.set(comment);
  }

  // ── Internals ──

  /** Loads the active feedback for the entity, ignoring stale responses. */
  private async loadActive(
    entityType: 'CARD' | 'SCENARIO' | 'LESSON' | 'COURSE' | 'PROGRAM',
    entityId: string | null,
  ): Promise<void> {
    const token = ++this.#loadToken;
    this.loadingActive.set(true);

    const active = await this.store.getActiveFeedback({ entityType, entityId });

    if (token !== this.#loadToken) {
      return;
    }

    const previous = this.activeFeedback();
    this.activeFeedback.set(active);
    this.loadingActive.set(false);

    if (active) {
      // Do not clobber edits the user has already made for the same feedback
      // while the active lookup was in flight.
      if (!(this.isDirty() && previous?.id === active.id)) {
        this.applyDraft(active);
      }
      if (active.status === 'UNDER_REVIEW') {
        void this.loadComments(active.id);
      }
    } else {
      this.applyDraft(null);
      this.comments.set([]);
      this.commentDraft.set('');
    }
  }

  /** Loads clarification comments for a feedback. */
  private async loadComments(feedbackId: number): Promise<void> {
    const comments = await this.store.loadComments(feedbackId);
    this.comments.set(comments);
  }

  /** Applies the active feedback (or an empty draft) to the form. */
  private applyDraft(feedback: Feedback | null): void {
    if (!feedback) {
      this.draft.set({ ...EMPTY_DRAFT });
      return;
    }
    this.draft.set({
      type: feedback.feedbackType,
      severity: feedback.severity,
      description: feedback.description ?? '',
    });
  }
}
