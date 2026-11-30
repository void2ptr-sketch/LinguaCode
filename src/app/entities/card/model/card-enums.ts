/**
 * Канонические значения перечислений карточки и их нормализация.
 *
 * @remarks
 * Backend отдаёт `kind`/`difficulty` в UPPER_CASE (`SELECT`, `BEGINNER`),
 * а доменная модель и CourseBundle v4 используют lower-case/kebab-case
 * (`select`, `beginner`). Нормализация вынесена в отдельный util, чтобы
 * экспорт не тянул `CardBackendAdapter` и не зависел от его внутренних карт.
 */

import type { CardDifficulty, CardKind } from './card.types';

/** Допустимые доменные kind карточки. */
export const CARD_KINDS = [
  'select',
  'code-select',
  'memory',
  'symbol',
  'sound',
  'timed',
  'keyboard',
  'draw',
  'tone',
  'reading',
  'flip',
  'cloze',
  'code-trace',
] as const satisfies readonly CardKind[];

/** Допустимые доменные уровни сложности карточки. */
export const CARD_DIFFICULTIES = [
  'beginner',
  'intermediate',
  'advanced',
  'expert',
] as const satisfies readonly CardDifficulty[];

const CARD_KIND_SET: ReadonlySet<string> = new Set(CARD_KINDS);
const CARD_DIFFICULTY_SET: ReadonlySet<string> = new Set(CARD_DIFFICULTIES);

/** Проверяет, что значение — доменный `CardKind`. */
export function isCardKind(value: unknown): value is CardKind {
  return typeof value === 'string' && CARD_KIND_SET.has(value);
}

/** Проверяет, что значение — доменный `CardDifficulty`. */
export function isCardDifficulty(value: unknown): value is CardDifficulty {
  return typeof value === 'string' && CARD_DIFFICULTY_SET.has(value);
}

/**
 * Приводит `kind` к доменному виду.
 *
 * @remarks
 * Поддерживает backend-формат (`CODE_SELECT`), доменный (`code-select`)
 * и «сырые» значения из mock/fixture. Неизвестное значение → `undefined`.
 */
export function normalizeCardKind(value: unknown): CardKind | undefined {
  if (typeof value !== 'string') return undefined;
  const candidate = value.trim().toLowerCase().replace(/_/g, '-');
  return isCardKind(candidate) ? candidate : undefined;
}

/**
 * Приводит `difficulty` к доменному виду.
 *
 * @remarks
 * `BEGINNER` → `beginner`. Неизвестное значение → `undefined`.
 */
export function normalizeCardDifficulty(value: unknown): CardDifficulty | undefined {
  if (typeof value !== 'string') return undefined;
  const candidate = value.trim().toLowerCase();
  return isCardDifficulty(candidate) ? candidate : undefined;
}
