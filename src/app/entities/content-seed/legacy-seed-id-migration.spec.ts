import { beforeEach, describe, expect, it } from 'vitest';
import type { Card } from '../card/model';
import { LEARNING_RESULTS_STORAGE_KEY } from '../learning/model/learning-results.persistence';
import { USER_STORAGE_KEY } from '../user/model/user.persistence';
import { USER_CONTENT_OVERLAY_KEY } from '../user/overlay/user-content-overlay.types';

import { resetContentSeedCache, setCardSeedCache } from './content-seed.cache';
import { LEGACY_SEED_ID_MAP } from './legacy-seed-id-map';
import {
  LEGACY_SEED_ID_MIGRATION_KEY,
  LEGACY_SEED_ID_MIGRATION_VERSION,
  buildLegacySeedIdMap,
  migrateLegacySeedIdsIfNeeded,
} from './legacy-seed-id-migration';

const LEGACY_CARD_ID = 'select-1';
const NEW_CARD_ID = 'course-demo-card-kinds-p0-l0-s0-c0';

function readJson(key: string): unknown {
  const raw = localStorage.getItem(key);
  return raw ? JSON.parse(raw) : null;
}

describe('legacy-seed-id-migration', () => {
  beforeEach(() => {
    localStorage.clear();
    resetContentSeedCache();
  });

  it('should include card slug → id pairs in the runtime map', () => {
    setCardSeedCache([
      { id: NEW_CARD_ID, slug: LEGACY_CARD_ID } as unknown as Card,
      { id: 'same-id', slug: 'same-id' } as unknown as Card,
    ]);

    const map = buildLegacySeedIdMap();

    expect(map.get(LEGACY_CARD_ID)).toBe(NEW_CARD_ID);
    // Совпадающие slug/id не дублируются.
    expect(map.get('same-id')).toBeUndefined();
    // Статическая карта курсов/программ/уроков/сценариев тоже доступна.
    expect(map.get('course-zh-a1')).toBe(LEGACY_SEED_ID_MAP['course-zh-a1']);
  });

  it('should migrate learning results, overlay and user preferences', () => {
    setCardSeedCache([{ id: NEW_CARD_ID, slug: LEGACY_CARD_ID } as unknown as Card]);

    localStorage.setItem(
      LEARNING_RESULTS_STORAGE_KEY,
      JSON.stringify([
        {
          id: 'result-1',
          userId: 'local-user',
          cardId: LEGACY_CARD_ID,
          scenarioId: 'scenario-demo-cloze',
          lessonId: 'lesson-zh-greetings',
          courseId: 'course-zh-a1',
          correct: true,
          answeredAt: '2026-11-22T00:00:00.000Z',
        },
        {
          id: 'result-2',
          userId: 'local-user',
          cardId: 'unknown-card',
          scenarioId: '',
          correct: false,
          answeredAt: '2026-11-22T00:00:00.000Z',
        },
      ]),
    );

    localStorage.setItem(
      USER_CONTENT_OVERLAY_KEY,
      JSON.stringify({
        version: 1,
        courses: { 'course-zh-a1': { id: 'course-zh-a1', title: 'ZH A1' } },
        programs: { 'course-zh-a1-program': { id: 'course-zh-a1-program', title: 'Program' } },
        lessons: { 'lesson-zh-greetings': { id: 'lesson-zh-greetings', title: 'Lesson' } },
        scenarios: { 'scenario-demo-cloze': { id: 'scenario-demo-cloze', title: 'Scenario' } },
        cards: { [LEGACY_CARD_ID]: { id: LEGACY_CARD_ID, title: 'Card' } },
        cardIndexMeta: { [LEGACY_CARD_ID]: { pinyin: 'xuan' } },
        deletedSystemIds: { lessons: ['lesson-zh-greetings'] },
      }),
    );

    localStorage.setItem(
      USER_STORAGE_KEY,
      JSON.stringify({
        id: 'local-user',
        displayName: 'Ученик',
        preferences: {
          languagePairs: [
            {
              id: 'pair-1',
              pair: { known: 'ru', learning: 'zh' },
              createdAt: '2026-11-22T00:00:00.000Z',
              settings: {
                learning: {
                  activeCourseId: 'course-zh-a1',
                  activeProgramId: 'course-zh-a1-program',
                  lastLessonId: 'lesson-zh-greetings',
                  lastScenarioId: 'scenario-demo-cloze',
                },
              },
            },
          ],
        },
      }),
    );

    migrateLegacySeedIdsIfNeeded();

    const results = readJson(LEARNING_RESULTS_STORAGE_KEY) as Record<string, unknown>[];
    expect(results[0]).toMatchObject({
      cardId: NEW_CARD_ID,
      scenarioId: 'course-demo-card-kinds-p0-l2-s1',
      lessonId: 'course-zh-radicals-214-p1-l0',
      courseId: 'course-zh-radicals-214',
    });
    // Неизвестные ID остаются как есть.
    expect(results[1]).toMatchObject({ cardId: 'unknown-card' });

    const overlay = readJson(USER_CONTENT_OVERLAY_KEY) as {
      courses: Record<string, { id: string }>;
      programs: Record<string, { id: string }>;
      lessons: Record<string, { id: string }>;
      scenarios: Record<string, { id: string }>;
      cards: Record<string, { id: string }>;
      cardIndexMeta: Record<string, unknown>;
      deletedSystemIds: { lessons: string[] };
    };
    expect(Object.keys(overlay.courses)).toEqual(['course-zh-radicals-214']);
    expect(overlay.courses['course-zh-radicals-214']?.id).toBe('course-zh-radicals-214');
    expect(Object.keys(overlay.programs)).toEqual(['course-zh-radicals-214-p1']);
    expect(Object.keys(overlay.lessons)).toEqual(['course-zh-radicals-214-p1-l0']);
    expect(Object.keys(overlay.scenarios)).toEqual(['course-demo-card-kinds-p0-l2-s1']);
    expect(Object.keys(overlay.cards)).toEqual([NEW_CARD_ID]);
    expect(overlay.cards[NEW_CARD_ID]?.id).toBe(NEW_CARD_ID);
    expect(Object.keys(overlay.cardIndexMeta)).toEqual([NEW_CARD_ID]);
    expect(overlay.deletedSystemIds.lessons).toEqual(['course-zh-radicals-214-p1-l0']);

    const user = readJson(USER_STORAGE_KEY) as {
      preferences: {
        languagePairs: {
          settings: { learning: Record<string, string> };
        }[];
      };
    };
    expect(user.preferences.languagePairs[0]?.settings.learning).toMatchObject({
      activeCourseId: 'course-zh-radicals-214',
      activeProgramId: 'course-zh-radicals-214-p1',
      lastLessonId: 'course-zh-radicals-214-p1-l0',
      lastScenarioId: 'course-demo-card-kinds-p0-l2-s1',
    });

    expect(localStorage.getItem(LEGACY_SEED_ID_MIGRATION_KEY)).toBe(
      LEGACY_SEED_ID_MIGRATION_VERSION,
    );
  });

  it('should run only once', () => {
    setCardSeedCache([{ id: NEW_CARD_ID, slug: LEGACY_CARD_ID } as unknown as Card]);

    migrateLegacySeedIdsIfNeeded();

    // Данные, появившиеся после миграции, повторно не трогаем.
    localStorage.setItem(
      LEARNING_RESULTS_STORAGE_KEY,
      JSON.stringify([{ id: 'late', cardId: LEGACY_CARD_ID }]),
    );

    migrateLegacySeedIdsIfNeeded();

    const results = readJson(LEARNING_RESULTS_STORAGE_KEY) as Record<string, unknown>[];
    expect(results[0]).toMatchObject({ cardId: LEGACY_CARD_ID });
  });

  it('should survive corrupted storage', () => {
    localStorage.setItem(LEARNING_RESULTS_STORAGE_KEY, '{not-json');
    localStorage.setItem(USER_STORAGE_KEY, '{not-json');
    localStorage.setItem(USER_CONTENT_OVERLAY_KEY, '{not-json');

    expect(() => migrateLegacySeedIdsIfNeeded()).not.toThrow();
    expect(localStorage.getItem(LEGACY_SEED_ID_MIGRATION_KEY)).toBe(
      LEGACY_SEED_ID_MIGRATION_VERSION,
    );
  });
});
