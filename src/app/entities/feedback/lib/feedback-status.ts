/**
 * Shared presentation helpers for feedback statuses, severities and dates.
 *
 * @remarks
 * Extracted so that the feedback card, the user history and the author/admin
 * list share a single source of truth for status labels, icons, ordering and
 * relative-time formatting.
 */
import type { Feedback, FeedbackStatus } from '../models/feedback.types';

/** Display metadata for a feedback status. */
export type FeedbackStatusMeta = {
  /** Material icon name. */
  icon: string;
  /** Human-readable Russian label. */
  label: string;
  /** Semantic colour used by the status bar and badges. */
  color: 'primary' | 'warn' | 'accent';
};

/** Status → display metadata mapping. */
export const FEEDBACK_STATUS_CONFIG: Readonly<Record<FeedbackStatus, FeedbackStatusMeta>> = {
  NEW: { icon: 'edit', label: 'Новый', color: 'primary' },
  UNDER_REVIEW: { icon: 'visibility', label: 'На рассмотрении', color: 'accent' },
  RESOLVED: { icon: 'check_circle', label: 'Разрешён', color: 'primary' },
  REJECTED: { icon: 'cancel', label: 'Отклонён', color: 'warn' },
};

/**
 * Display order for statuses.
 *
 * @remarks
 * Also used for sorting: earlier statuses are shown first.
 */
export const FEEDBACK_STATUS_ORDER: readonly FeedbackStatus[] = [
  'NEW',
  'UNDER_REVIEW',
  'RESOLVED',
  'REJECTED',
];

/** Severity order for sorting (CRITICAL first). */
export const FEEDBACK_SEVERITY_ORDER: Readonly<Record<string, number>> = {
  CRITICAL: 1,
  HIGH: 2,
  MEDIUM: 3,
  LOW: 4,
};

/**
 * Sorts feedbacks for display: by status order, then by severity.
 *
 * @param items - Feedback entries to sort (not mutated).
 * @returns A new sorted array.
 */
export function sortFeedbacks(items: readonly Feedback[]): Feedback[] {
  return [...items].sort((a, b) => {
    const sa = FEEDBACK_STATUS_ORDER.indexOf(a.status);
    const sb = FEEDBACK_STATUS_ORDER.indexOf(b.status);
    const statusA = sa === -1 ? FEEDBACK_STATUS_ORDER.length : sa;
    const statusB = sb === -1 ? FEEDBACK_STATUS_ORDER.length : sb;
    if (statusA !== statusB) return statusA - statusB;
    return (FEEDBACK_SEVERITY_ORDER[a.severity] ?? 5) - (FEEDBACK_SEVERITY_ORDER[b.severity] ?? 5);
  });
}

/**
 * Formats an ISO date as a relative Russian time string.
 *
 * @param iso - ISO 8601 date string.
 * @returns Text such as `2 дня назад`.
 */
export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'только что';
  if (mins < 60) return `${mins} мин назад`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ч назад`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ${days === 1 ? 'день' : days < 5 ? 'дня' : 'дней'} назад`;
  const months = Math.floor(days / 30);
  if (months < 12)
    return `${months} ${months === 1 ? 'месяц' : months < 5 ? 'месяца' : 'месяцев'} назад`;
  return `${Math.floor(months / 12)} ${Math.floor(months / 12) === 1 ? 'год' : 'лет'} назад`;
}
