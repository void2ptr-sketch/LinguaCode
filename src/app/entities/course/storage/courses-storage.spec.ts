import {
  seedTestContentCache,
  getTestDefaultCourseCatalog,
  getTestZhCourseCatalog,
} from '../../content-seed/content-seed.test-utils';
import { mergeCourseCatalogWithDefaults } from './courses-storage';

describe('courses-storage', () => {
  beforeEach(() => {
    seedTestContentCache();
  });

  it('should include ru→zh demo courses and lessons', () => {
    const zhCatalog = getTestZhCourseCatalog();

    expect(zhCatalog.courses).toHaveLength(1);
    expect(zhCatalog.lessons).toHaveLength(8);
    expect(zhCatalog.courses.every((course) => course.languagePair.learning === 'zh')).toBe(true);
  });

  it('should merge missing default courses and lessons into stored catalog', () => {
    const defaults = getTestDefaultCourseCatalog();
    const stored = {
      courses: [
        {
          id: 'custom-course',
          title: 'Custom course',
          slug: 'custom-course',
          description: 'User course',
          authorId: 'local-user',
          languagePair: { known: 'ru' as const, learning: 'zh' as const },
          programIds: ['program-1'],
          published: true,
          updatedAt: '2026-06-14T10:00:00.000Z',
        },
      ],
      programs: [],
      lessons: [
        {
          id: 'custom-lesson',
          programId: 'program-1',
          title: 'Custom lesson',
          description: 'User lesson',
          scenarioIds: ['scenario-zh-greetings'],
          prerequisiteLessonIds: [],
          order: 0,
          updatedAt: '2026-06-14T10:00:00.000Z',
        },
      ],
    };

    const merged = mergeCourseCatalogWithDefaults(stored);

    expect(merged.courses.some((course) => course.id === 'custom-course')).toBe(true);
    expect(merged.courses.some((course) => course.id === 'course-zh-radicals-214')).toBe(true);
    expect(merged.lessons.some((lesson) => lesson.id === 'course-zh-radicals-214-p1-l0')).toBe(
      true,
    );
    expect(merged.courses.length).toBe(defaults.courses.length + 1);
    expect(merged.lessons.length).toBe(defaults.lessons.length + 1);
  });

  it('should keep default languagePair when stored course overrides without it', () => {
    const merged = mergeCourseCatalogWithDefaults({
      courses: [
        {
          id: 'course-zh-radicals-214',
          title: 'Пользовательское название',
          slug: 'course-zh-radicals-214',
          description: '',
          authorId: 'local-user',
          languagePair:
            undefined as unknown as import('../../language-pair/model/language-pair.types').LanguagePair,
          programIds: [],
          published: true,
          updatedAt: '2026-06-14T10:00:00.000Z',
        },
      ],
      programs: [],
      lessons: [],
    });

    const radicals = merged.courses.find((course) => course.id === 'course-zh-radicals-214');
    expect(radicals?.title).toBe('Пользовательское название');
    expect(radicals?.languagePair).toEqual({ known: 'ru', learning: 'zh' });
    expect(radicals?.programIds.length).toBeGreaterThan(0);
  });

  it('should keep default zh languagePair when stored seed course has en pair', () => {
    const merged = mergeCourseCatalogWithDefaults({
      courses: [
        {
          id: 'course-zh-radicals-214',
          title: '214 китайских радикалов',
          slug: 'course-zh-radicals-214',
          description: '',
          authorId: 'local-user',
          languagePair: { known: 'ru', learning: 'en' },
          programIds: [],
          published: true,
          updatedAt: '2026-06-14T10:00:00.000Z',
        },
      ],
      programs: [],
      lessons: [],
    });

    expect(
      merged.courses.find((course) => course.id === 'course-zh-radicals-214')?.languagePair,
    ).toEqual({ known: 'ru', learning: 'zh' });
  });
});
