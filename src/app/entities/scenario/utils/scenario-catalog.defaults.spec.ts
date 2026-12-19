import {
  getTestDefaultScenarios,
  getTestZhScenarios,
  seedTestContentCache,
} from '../../content-seed/content-seed.test-utils';
import { mergeScenariosWithDefaults } from './scenario-catalog.defaults';
import { resetContentSeedCache } from '../../content-seed/content-seed.cache';
import {
  writeUserContentOverlay,
  emptyUserContentOverlay,
} from '../../user/overlay/user-content-overlay.storage';
import { USER_CONTENT_MIGRATED_KEY } from '../../user/overlay/user-content-overlay.types';

describe('scenario-catalog.defaults', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(USER_CONTENT_MIGRATED_KEY, '1');
    writeUserContentOverlay(emptyUserContentOverlay());
    resetContentSeedCache();
    seedTestContentCache();
  });

  afterEach(() => {
    localStorage.clear();
    localStorage.setItem(USER_CONTENT_MIGRATED_KEY, '1');
    writeUserContentOverlay(emptyUserContentOverlay());
    resetContentSeedCache();
  });

  it('should include ru→zh demo scenarios', () => {
    const zhScenarios = getTestZhScenarios();

    expect(zhScenarios.length).toBeGreaterThanOrEqual(4);
    expect(zhScenarios.every((item) => item.languagePair?.learning === 'zh')).toBe(true);
  });

  it('should merge missing default scenarios into stored list', () => {
    const defaults = getTestDefaultScenarios();
    const stored = [
      {
        id: 'custom-scenario',
        title: 'Custom',
        description: 'User scenario',
        authorId: 'local-user',
        published: true,
        updatedAt: '2026-06-14T10:00:00.000Z',
        cardSource: { mode: 'fixed' as const, cardIds: ['select-zh-1'] },
        languagePair: { known: 'ru' as const, learning: 'zh' as const },
      },
    ];

    const merged = mergeScenariosWithDefaults(stored);

    expect(merged.some((item) => item.id === 'custom-scenario')).toBe(true);
    expect(merged.some((item) => item.id === 'course-zh-radicals-214-p0-l0-s0')).toBe(true);
    expect(merged.length).toBe(defaults.length + 1);
  });

  it('should prefer stored scenario when ids match', () => {
    const defaults = getTestDefaultScenarios();
    const greetingsId = 'course-zh-radicals-214-p0-l0-s0';
    const stored = defaults.map((scenario) =>
      scenario.id === greetingsId
        ? { ...scenario, title: 'Пользовательское приветствие' }
        : scenario,
    );

    const merged = mergeScenariosWithDefaults(stored);
    expect(merged.find((item) => item.id === greetingsId)?.title).toBe(
      'Пользовательское приветствие',
    );
  });

  it('should skip obsolete radicals catalog items', () => {
    const stored = [
      {
        id: 'lesson-radicals-12',
        title: 'Obsolete Radical Lesson 12',
        description: 'This should be skipped',
        authorId: 'system',
        published: true,
        updatedAt: '2026-01-01T00:00:00.000Z',
        cardSource: { mode: 'fixed' as const, cardIds: [] },
        languagePair: { known: 'ru' as const, learning: 'zh' as const },
      },
    ];

    const merged = mergeScenariosWithDefaults(stored);
    // defaults are still added, but obsolete stored items should be filtered
    expect(merged.every((item) => item.id !== 'lesson-radicals-12')).toBe(true);
  });

  it('should use stored scenario when no matching default exists', () => {
    const stored = [
      {
        id: 'brand-new-scenario',
        title: 'Brand New',
        description: 'Not in defaults',
        authorId: 'user',
        published: false,
        updatedAt: '2026-07-01T00:00:00.000Z',
        cardSource: { mode: 'fixed' as const, cardIds: [] },
        languagePair: { known: 'ru' as const, learning: 'zh' as const },
      },
    ];

    const merged = mergeScenariosWithDefaults(stored);
    const item = merged.find((s) => s.id === 'brand-new-scenario');
    expect(item).toBeDefined();
    expect(item?.title).toBe('Brand New');
    expect(item?.published).toBe(false);
  });

  it('should use legacy seed id map for stored scenarios', () => {
    const stored = [
      {
        id: 'legacy-scenario-id',
        title: 'Legacy',
        description: 'Uses legacy id',
        authorId: 'system',
        published: true,
        updatedAt: '2026-01-01T00:00:00.000Z',
        cardSource: { mode: 'fixed' as const, cardIds: [] },
        languagePair: { known: 'ru' as const, learning: 'zh' as const },
      },
    ];

    const merged = mergeScenariosWithDefaults(stored);
    expect(merged.length).toBeGreaterThan(stored.length);
  });
});
