/**
 * Одноразовая миграция legacy v2 ID → детерминированные v4 ID.
 *
 * @remarks
 * При переходе seed-контента на CourseBundle v4 меняются ID программ, уроков
 * и сценариев. Курсы сохраняют slug в качестве ID, карточки сопоставляются по
 * `card.slug`. Миграция обновляет:
 * - `learning-results` (cardId/scenarioId/lessonId/courseId);
 * - пользовательский overlay (ключи и `id` сущностей, `deletedSystemIds`);
 * - `lingua-code.user` (activeCourseId/activeProgramId/lastLessonId/lastScenarioId).
 *
 * Запускается после `ContentSeedRepository.preload()` и после консолидации
 * legacy-ключей overlay.
 */
import { LEARNING_RESULTS_STORAGE_KEY } from '../learning/model/learning-results.persistence';
import { USER_STORAGE_KEY } from '../user/model/user.persistence';
import {
  readUserContentOverlay,
  writeUserContentOverlay,
} from '../user/overlay/user-content-overlay.storage';
import type { UserContentOverlay } from '../user/overlay/user-content-overlay.types';

import { getCardSeedCache } from './content-seed.cache';
import { LEGACY_SEED_ID_MAP } from './legacy-seed-id-map';

/** Ключ флага выполнения миграции. */
export const LEGACY_SEED_ID_MIGRATION_KEY = 'lingua-code.legacy-seed-id-migration';

/** Версия миграции; увеличивать при изменении схемы ID. */
export const LEGACY_SEED_ID_MIGRATION_VERSION = 'v4-1';

/** Поля learning session, которые содержат ID контента. */
const LEARNING_SESSION_ID_FIELDS = [
  'activeCourseId',
  'activeProgramId',
  'lastLessonId',
  'lastScenarioId',
] as const;

/**
 * Строит карту `legacy ID → новый ID`.
 *
 * @remarks
 * Статическая карта покрывает курсы/программы/уроки/сценарии. Карточки
 * добавляются из seed-кэша по `slug`, который в v2 совпадал с ID карточки.
 */
export function buildLegacySeedIdMap(): ReadonlyMap<string, string> {
  const map = new Map<string, string>(Object.entries(LEGACY_SEED_ID_MAP));
  for (const card of getCardSeedCache()) {
    if (card.slug && card.slug !== card.id) {
      map.set(card.slug, card.id);
    }
  }
  return map;
}

/**
 * Выполняет миграцию, если она ещё не выполнялась.
 */
export function migrateLegacySeedIdsIfNeeded(): void {
  if (localStorage.getItem(LEGACY_SEED_ID_MIGRATION_KEY) === LEGACY_SEED_ID_MIGRATION_VERSION) {
    return;
  }

  const map = buildLegacySeedIdMap();
  migrateLearningResults(map);
  migrateUserContentOverlay(map);
  migrateUserPreferences(map);

  localStorage.setItem(LEGACY_SEED_ID_MIGRATION_KEY, LEGACY_SEED_ID_MIGRATION_VERSION);
}

function resolveId(map: ReadonlyMap<string, string>, id: unknown): string | undefined {
  if (typeof id !== 'string' || id.length === 0) return undefined;
  return map.get(id) ?? id;
}

function migrateLearningResults(map: ReadonlyMap<string, string>): void {
  const raw = localStorage.getItem(LEARNING_RESULTS_STORAGE_KEY);
  if (!raw) return;

  try {
    const parsed = JSON.parse(raw) as readonly Record<string, unknown>[];
    if (!Array.isArray(parsed)) return;

    let changed = false;
    const migrated = parsed.map((item) => {
      const next = { ...item };
      for (const field of ['cardId', 'scenarioId', 'lessonId', 'courseId'] as const) {
        const current = next[field];
        const resolved = resolveId(map, current);
        if (resolved !== undefined && resolved !== current) {
          next[field] = resolved;
          changed = true;
        }
      }
      return next;
    });

    if (changed) {
      localStorage.setItem(LEARNING_RESULTS_STORAGE_KEY, JSON.stringify(migrated));
    }
  } catch {
    // Повреждённые данные не должны блокировать старт приложения.
  }
}

function migrateUserContentOverlay(map: ReadonlyMap<string, string>): void {
  const overlay = readUserContentOverlay();
  const next: UserContentOverlay = {
    ...overlay,
    courses: remapEntityRecord(overlay.courses, map),
    programs: remapEntityRecord(overlay.programs, map),
    lessons: remapEntityRecord(overlay.lessons, map),
    scenarios: remapEntityRecord(overlay.scenarios, map),
    cards: remapEntityRecord(overlay.cards, map),
    cardIndexMeta: remapKeyedRecord(overlay.cardIndexMeta, map),
    deletedSystemIds: remapDeletedSystemIds(overlay.deletedSystemIds, map),
  };

  writeUserContentOverlay(next);
}

function remapEntityRecord<T extends object>(
  record: Record<string, T>,
  map: ReadonlyMap<string, string>,
): Record<string, T> {
  const result: Record<string, T> = {};
  for (const [id, value] of Object.entries(record)) {
    const nextId = map.get(id) ?? id;
    const nextValue =
      value && typeof value === 'object' && 'id' in value
        ? ({ ...(value as Record<string, unknown>), id: nextId } as T)
        : value;
    result[nextId] = nextValue;
  }
  return result;
}

function remapKeyedRecord<T>(
  record: Record<string, T>,
  map: ReadonlyMap<string, string>,
): Record<string, T> {
  const result: Record<string, T> = {};
  for (const [id, value] of Object.entries(record)) {
    result[map.get(id) ?? id] = value;
  }
  return result;
}

function remapDeletedSystemIds(
  deleted: UserContentOverlay['deletedSystemIds'],
  map: ReadonlyMap<string, string>,
): UserContentOverlay['deletedSystemIds'] {
  if (!deleted) return deleted;

  const result: Record<string, readonly string[]> = {};
  for (const [kind, ids] of Object.entries(deleted)) {
    if (!Array.isArray(ids)) continue;
    result[kind] = [...new Set(ids.map((id) => map.get(id) ?? id))];
  }
  return result as UserContentOverlay['deletedSystemIds'];
}

function migrateUserPreferences(map: ReadonlyMap<string, string>): void {
  const raw = localStorage.getItem(USER_STORAGE_KEY);
  if (!raw) return;

  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const preferences = parsed['preferences'];
    if (!preferences || typeof preferences !== 'object') return;

    const languagePairs = (preferences as Record<string, unknown>)['languagePairs'];
    if (!Array.isArray(languagePairs)) return;

    let changed = false;
    const migratedPairs = languagePairs.map((entry) => {
      if (!entry || typeof entry !== 'object') return entry;
      const settings = (entry as Record<string, unknown>)['settings'];
      if (!settings || typeof settings !== 'object') return entry;
      const learning = (settings as Record<string, unknown>)['learning'];
      if (!learning || typeof learning !== 'object') return entry;

      const nextLearning: Record<string, unknown> = { ...(learning as Record<string, unknown>) };
      for (const field of LEARNING_SESSION_ID_FIELDS) {
        const current = nextLearning[field];
        const resolved = resolveId(map, current);
        if (resolved !== undefined && resolved !== current) {
          nextLearning[field] = resolved;
          changed = true;
        }
      }

      return {
        ...(entry as Record<string, unknown>),
        settings: {
          ...(settings as Record<string, unknown>),
          learning: nextLearning,
        },
      };
    });

    if (changed) {
      localStorage.setItem(
        USER_STORAGE_KEY,
        JSON.stringify({
          ...parsed,
          preferences: {
            ...(preferences as Record<string, unknown>),
            languagePairs: migratedPairs,
          },
        }),
      );
    }
  } catch {
    // Повреждённые данные не должны блокировать старт приложения.
  }
}
