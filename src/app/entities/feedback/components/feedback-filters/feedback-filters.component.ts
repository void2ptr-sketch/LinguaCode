/**
 * Presentational multi-select filters for the feedback list.
 *
 * @remarks
 * Has no dependency on `FeedbackStore`: the hosting page owns the state and
 * receives the full selection through `filtersChange`. The component also
 * exposes a «Сбросить» button and an «Активные» preset
 * (`NEW` + `UNDER_REVIEW`).
 */
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';

import type { FeedbackSeverity, FeedbackStatus, FeedbackType } from '../../models/feedback.types';

/** A single select option with a machine value and a Russian label. */
export type FeedbackFilterOption<T extends string = string> = {
  value: T;
  label: string;
};

/** Full filter selection emitted by the component. */
export type FeedbackFiltersValue = {
  status: FeedbackStatus[];
  severity: FeedbackSeverity[];
  feedbackType: FeedbackType[];
  entityType: string[];
};

/** Default status options. */
export const FEEDBACK_STATUS_FILTER_OPTIONS: readonly FeedbackFilterOption<FeedbackStatus>[] = [
  { value: 'NEW', label: 'Новый' },
  { value: 'UNDER_REVIEW', label: 'На рассмотрении' },
  { value: 'RESOLVED', label: 'Разрешён' },
  { value: 'REJECTED', label: 'Отклонён' },
];

/** Default severity options. */
export const FEEDBACK_SEVERITY_FILTER_OPTIONS: readonly FeedbackFilterOption<FeedbackSeverity>[] = [
  { value: 'CRITICAL', label: 'Критический' },
  { value: 'HIGH', label: 'Высокий' },
  { value: 'MEDIUM', label: 'Средний' },
  { value: 'LOW', label: 'Низкий' },
];

/** Default feedback-type options. */
export const FEEDBACK_TYPE_FILTER_OPTIONS: readonly FeedbackFilterOption<FeedbackType>[] = [
  { value: 'WRONG_TEXT', label: 'Неправильный текст' },
  { value: 'TOO_DIFFICULT', label: 'Слишком сложно' },
  { value: 'NEEDS_EXAMPLE', label: 'Нужен пример' },
  { value: 'NEEDS_CODE', label: 'Нужен пиньинь/код' },
  { value: 'OTHER', label: 'Другое' },
];

/** Default entity-type options. */
export const FEEDBACK_ENTITY_TYPE_FILTER_OPTIONS: readonly FeedbackFilterOption[] = [
  { value: 'CARD', label: 'Карточка' },
  { value: 'SCENARIO', label: 'Сценарий' },
  { value: 'LESSON', label: 'Урок' },
  { value: 'COURSE', label: 'Курс' },
  { value: 'PROGRAM', label: 'Программа' },
  { value: 'APP', label: 'Приложение' },
];

/** Statuses that make up the «Активные» preset. */
const ACTIVE_STATUSES: readonly FeedbackStatus[] = ['NEW', 'UNDER_REVIEW'];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-feedback-filters',
  imports: [MatButtonModule, MatFormFieldModule, MatIconModule, MatSelectModule],
  templateUrl: './feedback-filters.component.html',
  styleUrl: './feedback-filters.component.scss',
})
export class FeedbackFiltersComponent {
  // ── Options ──

  /** Status options shown in the first multi-select. */
  readonly statusOptions = input<readonly FeedbackFilterOption<FeedbackStatus>[]>(
    FEEDBACK_STATUS_FILTER_OPTIONS,
  );

  /** Severity options. */
  readonly severityOptions = input<readonly FeedbackFilterOption<FeedbackSeverity>[]>(
    FEEDBACK_SEVERITY_FILTER_OPTIONS,
  );

  /** Feedback-type options. */
  readonly feedbackTypeOptions = input<readonly FeedbackFilterOption<FeedbackType>[]>(
    FEEDBACK_TYPE_FILTER_OPTIONS,
  );

  /** Entity-type options. */
  readonly entityTypeOptions = input<readonly FeedbackFilterOption[]>(
    FEEDBACK_ENTITY_TYPE_FILTER_OPTIONS,
  );

  // ── Selected values ──

  /** Selected statuses. */
  readonly status = input<readonly FeedbackStatus[]>([]);

  /** Selected severities. */
  readonly severity = input<readonly FeedbackSeverity[]>([]);

  /** Selected feedback types. */
  readonly feedbackType = input<readonly FeedbackType[]>([]);

  /** Selected entity types. */
  readonly entityType = input<readonly string[]>([]);

  /** Emits the complete selection whenever any filter changes. */
  readonly filtersChange = output<FeedbackFiltersValue>();

  /** Handles a status multi-select change. */
  onStatusChange(value: FeedbackStatus[]): void {
    this.emit({ status: value });
  }

  /** Handles a severity multi-select change. */
  onSeverityChange(value: FeedbackSeverity[]): void {
    this.emit({ severity: value });
  }

  /** Handles a feedback-type multi-select change. */
  onFeedbackTypeChange(value: FeedbackType[]): void {
    this.emit({ feedbackType: value });
  }

  /** Handles an entity-type multi-select change. */
  onEntityTypeChange(value: string[]): void {
    this.emit({ entityType: value });
  }

  /** Applies the «Активные» preset (`NEW` + `UNDER_REVIEW`). */
  onActivePreset(): void {
    this.emit({ status: [...ACTIVE_STATUSES] });
  }

  /** Clears every filter. */
  onReset(): void {
    this.filtersChange.emit({
      status: [],
      severity: [],
      feedbackType: [],
      entityType: [],
    });
  }

  /** Builds and emits the full selection, preserving untouched fields. */
  private emit(patch: Partial<FeedbackFiltersValue>): void {
    this.filtersChange.emit({
      status: [...(patch.status ?? this.status())],
      severity: [...(patch.severity ?? this.severity())],
      feedbackType: [...(patch.feedbackType ?? this.feedbackType())],
      entityType: [...(patch.entityType ?? this.entityType())],
    });
  }
}
