import {
  normalizeStoredCourse,
  normalizeStoredLesson,
  normalizeStoredProgram,
  mergeStoredCourse,
  mergeStoredLesson,
  normalizeStoredCourseCatalog,
  cloneCourseCatalog,
  isNestedFormat,
  normalizeNestedCourseCatalog,
  isExportFormat,
  normalizeExportCourseCatalog,
} from './course-catalog-state';
import type { Course, Lesson } from '../model';
import type { Program } from '../../program/model';
import type {
  CoursesNestedFixture,
  ExportCourseBundle,
} from '../../content-seed/content-seed.types';
import type { CourseBundleV4 } from './course-bundle.types';

function makeCourse(overrides?: Partial<Course>): Course {
  return {
    id: 'c1',
    title: 'Test Course',
    description: 'Description',
    authorId: 'local-user',
    languagePair: { known: 'ru', learning: 'zh' },
    programIds: ['p1'],
    published: false,
    updatedAt: new Date(0).toISOString(),
    ...overrides,
  } as Course;
}

function makeProgram(overrides?: Partial<Program>): Program {
  return {
    id: 'p1',
    courseId: 'c1',
    title: 'Test Program',
    description: 'Program desc',
    lessonIds: ['l1'],
    order: 0,
    updatedAt: new Date(0).toISOString(),
    ...overrides,
  } as Program;
}

function makeLesson(overrides?: Partial<Lesson>): Lesson {
  return {
    id: 'l1',
    programId: 'p1',
    title: 'Test Lesson',
    description: 'Lesson desc',
    scenarioIds: ['s1'],
    prerequisiteLessonIds: [],
    order: 0,
    updatedAt: new Date(0).toISOString(),
    ...overrides,
  } as Lesson;
}

describe('course-catalog-state', () => {
  describe('normalizeStoredCourse', () => {
    it('should fill missing description with empty string', () => {
      const course = makeCourse({ description: undefined as unknown as string });
      const result = normalizeStoredCourse(course);
      expect(result.description).toBe('');
    });

    it('should fill missing authorId with local-user', () => {
      const course = makeCourse({ authorId: undefined as unknown as string });
      const result = normalizeStoredCourse(course);
      expect(result.authorId).toBe('local-user');
    });

    it('should clone programIds array', () => {
      const programIds = ['p1', 'p2'];
      const course = makeCourse({ programIds });
      const result = normalizeStoredCourse(course);
      expect(result.programIds).not.toBe(programIds);
      expect(result.programIds).toEqual(programIds);
    });

    it('should default published to false', () => {
      const course = makeCourse({ published: undefined as unknown as boolean });
      const result = normalizeStoredCourse(course);
      expect(result.published).toBe(false);
    });

    it('should default updatedAt to epoch ISO', () => {
      const course = makeCourse({ updatedAt: undefined as unknown as string });
      const result = normalizeStoredCourse(course);
      expect(result.updatedAt).toBe(new Date(0).toISOString());
    });

    it('should preserve existing values when all fields are present', () => {
      const course = makeCourse();
      const result = normalizeStoredCourse(course);
      expect(result.id).toBe('c1');
      expect(result.title).toBe('Test Course');
      expect(result.published).toBe(false);
    });
  });

  describe('normalizeStoredProgram', () => {
    it('should clone lessonIds array', () => {
      const lessonIds = ['l1', 'l2'];
      const program = makeProgram({ lessonIds });
      const result = normalizeStoredProgram(program);
      expect(result.lessonIds).not.toBe(lessonIds);
      expect(result.lessonIds).toEqual(lessonIds);
    });
  });

  describe('normalizeStoredLesson', () => {
    it('should clone scenarioIds array', () => {
      const scenarioIds = ['s1', 's2'];
      const lesson = makeLesson({ scenarioIds });
      const result = normalizeStoredLesson(lesson);
      expect(result.scenarioIds).not.toBe(scenarioIds);
      expect(result.scenarioIds).toEqual(scenarioIds);
    });

    it('should clone prerequisiteLessonIds array', () => {
      const prereqs = ['l0'];
      const lesson = makeLesson({ prerequisiteLessonIds: prereqs });
      const result = normalizeStoredLesson(lesson);
      expect(result.prerequisiteLessonIds).not.toBe(prereqs);
      expect(result.prerequisiteLessonIds).toEqual(prereqs);
    });

    it('should default missing prerequisiteLessonIds to empty array', () => {
      const lesson = makeLesson({ prerequisiteLessonIds: undefined as unknown as string[] });
      const result = normalizeStoredLesson(lesson);
      expect(result.prerequisiteLessonIds).toEqual([]);
    });
  });

  describe('mergeStoredCourse', () => {
    it('should normalize stored course when no default provided', () => {
      const stored = makeCourse({ title: 'Custom' });
      const result = mergeStoredCourse(stored, undefined);
      expect(result.title).toBe('Custom');
      expect(result.description).toBe('Description');
    });

    it('should prefer stored values over defaults', () => {
      const stored = makeCourse({ title: 'Custom Title', description: 'Custom Desc' });
      const defaults = makeCourse({ title: 'Default Title' });
      const result = mergeStoredCourse(stored, defaults);
      expect(result.title).toBe('Custom Title');
      expect(result.description).toBe('Custom Desc');
    });

    it('should always use default languagePair', () => {
      const stored = makeCourse({
        languagePair: { known: 'en', learning: 'zh' } as Course['languagePair'],
      });
      const defaults = makeCourse({ languagePair: { known: 'ru', learning: 'zh' } });
      const result = mergeStoredCourse(stored, defaults);
      expect(result.languagePair).toEqual({ known: 'ru', learning: 'zh' });
    });

    it('should use stored programIds when non-empty', () => {
      const stored = makeCourse({ programIds: ['custom-p1', 'custom-p2'] });
      const defaults = makeCourse({ programIds: ['default-p1'] });
      const result = mergeStoredCourse(stored, defaults);
      expect(result.programIds).toEqual(['custom-p1', 'custom-p2']);
    });

    it('should use default programIds when stored is empty', () => {
      const stored = makeCourse({ programIds: [] });
      const defaults = makeCourse({ programIds: ['default-p1'] });
      const result = mergeStoredCourse(stored, defaults);
      expect(result.programIds).toEqual(['default-p1']);
    });
  });

  describe('mergeStoredLesson', () => {
    it('should normalize stored lesson when no default provided', () => {
      const stored = makeLesson({ title: 'Custom Lesson' });
      const result = mergeStoredLesson(stored, undefined);
      expect(result.title).toBe('Custom Lesson');
    });

    it('should prefer stored values over defaults', () => {
      const stored = makeLesson({ title: 'Custom Title' });
      const defaults = makeLesson({ title: 'Default Title' });
      const result = mergeStoredLesson(stored, defaults);
      expect(result.title).toBe('Custom Title');
    });

    it('should use stored scenarioIds when non-empty', () => {
      const stored = makeLesson({ scenarioIds: ['custom-s1'] });
      const defaults = makeLesson({ scenarioIds: ['default-s1'] });
      const result = mergeStoredLesson(stored, defaults);
      expect(result.scenarioIds).toEqual(['custom-s1']);
    });

    it('should use default scenarioIds when stored is empty', () => {
      const stored = makeLesson({ scenarioIds: [] });
      const defaults = makeLesson({ scenarioIds: ['default-s1'] });
      const result = mergeStoredLesson(stored, defaults);
      expect(result.scenarioIds).toEqual(['default-s1']);
    });

    it('should use stored prerequisiteLessonIds when non-empty', () => {
      const stored = makeLesson({ prerequisiteLessonIds: ['prereq-l1'] });
      const defaults = makeLesson({ prerequisiteLessonIds: ['default-prereq'] });
      const result = mergeStoredLesson(stored, defaults);
      expect(result.prerequisiteLessonIds).toEqual(['prereq-l1']);
    });
  });

  describe('normalizeStoredCourseCatalog', () => {
    it('should return empty catalog for invalid input', () => {
      const result = normalizeStoredCourseCatalog({});
      expect(result.courses).toEqual([]);
      expect(result.programs).toEqual([]);
      expect(result.lessons).toEqual([]);
    });

    it('should filter out invalid courses, programs and lessons', () => {
      const catalog = normalizeStoredCourseCatalog({
        courses: [
          makeCourse({ title: 'Valid' }),
          { id: 'invalid' } as unknown as Course,
          'not-an-object' as unknown as Course,
          null as unknown as Course,
        ],
        programs: [
          makeProgram({ title: 'Valid Program' }),
          { id: 'invalid' } as unknown as Program,
        ],
        lessons: [makeLesson({ title: 'Valid Lesson' }), { id: 'invalid' } as unknown as Lesson],
      });
      expect(catalog.courses).toHaveLength(1);
      expect(catalog.programs).toHaveLength(1);
      expect(catalog.lessons).toHaveLength(1);
    });

    it('should normalize valid courses, programs and lessons', () => {
      const catalog = normalizeStoredCourseCatalog({
        courses: [makeCourse()],
        programs: [makeProgram()],
        lessons: [makeLesson()],
      });
      expect(catalog.courses).toHaveLength(1);
      expect(catalog.courses[0].description).toBe('Description');
      expect(catalog.courses[0].authorId).toBe('local-user');
      expect(catalog.programs).toHaveLength(1);
      expect(catalog.lessons).toHaveLength(1);
    });

    it('should handle non-array courses, programs and lessons', () => {
      const catalog = normalizeStoredCourseCatalog({
        courses: 'not-an-array' as unknown as Course[],
        programs: 'not-an-array' as unknown as Program[],
        lessons: 123 as unknown as Lesson[],
      });
      expect(catalog.courses).toEqual([]);
      expect(catalog.programs).toEqual([]);
      expect(catalog.lessons).toEqual([]);
    });
  });

  describe('cloneCourseCatalog', () => {
    it('should return a deep clone with normalized courses, programs and lessons', () => {
      const catalog = {
        courses: [makeCourse({ title: 'Original' })],
        programs: [makeProgram({ title: 'Original Program' })],
        lessons: [makeLesson({ title: 'Original Lesson' })],
      };
      const cloned = cloneCourseCatalog(catalog);

      expect(cloned).not.toBe(catalog);
      expect(cloned.courses).not.toBe(catalog.courses);
      expect(cloned.programs).not.toBe(catalog.programs);
      expect(cloned.lessons).not.toBe(catalog.lessons);
      expect(cloned.courses[0]).not.toBe(catalog.courses[0]);
      expect(cloned.programs[0]).not.toBe(catalog.programs[0]);
      expect(cloned.lessons[0]).not.toBe(catalog.lessons[0]);
    });

    it('should not be affected by mutations to the original catalog', () => {
      const catalog = {
        courses: [makeCourse({ title: 'Original' })],
        programs: [],
        lessons: [],
      };
      const cloned = cloneCourseCatalog(catalog);

      catalog.courses[0].title = 'Modified';

      expect(cloned.courses[0].title).toBe('Original');
    });
  });

  describe('isNestedFormat', () => {
    it('should return true for nested format (programs array, no courses)', () => {
      const nested = {
        programs: [{ id: 'p1', title: 'P', description: '', order: 0, lessons: [] }],
      };
      expect(isNestedFormat(nested as unknown as Partial<Course[]>)).toBe(true);
    });

    it('should return false for legacy format (courses array present)', () => {
      const legacy = { courses: [{ id: 'c1', title: 'C', programIds: [] }] };
      expect(isNestedFormat(legacy as unknown as Partial<Course[]>)).toBe(false);
    });

    it('should return false for empty object', () => {
      expect(isNestedFormat({} as unknown as Partial<Course[]>)).toBe(false);
    });

    it('should return false for null', () => {
      expect(isNestedFormat(null as unknown as Partial<Course[]>)).toBe(false);
    });

    it('should return false when both programs and courses are arrays', () => {
      const mixed = {
        programs: [{ id: 'p1', title: 'P', description: '', order: 0, lessons: [] }],
        courses: [{ id: 'c1', title: 'C', programIds: [] }],
      };
      expect(isNestedFormat(mixed as unknown as Partial<Course[]>)).toBe(false);
    });
  });

  describe('normalizeNestedCourseCatalog', () => {
    function makeNestedFixture(overrides?: Partial<CoursesNestedFixture>): CoursesNestedFixture {
      return {
        id: 'course-nested-1',
        title: 'Nested Course',
        description: 'A nested course for testing',
        languagePair: { known: 'ru', learning: 'en' },
        published: true,
        authoring: null,
        updatedAt: '2026-01-01T00:00:00.000Z',
        programs: [
          {
            id: 'program-1',
            title: 'Program 1',
            description: 'First program',
            order: 0,
            prerequisiteProgramIds: [],
            lessons: [
              {
                id: 'lesson-1',
                title: 'Lesson 1',
                description: 'First lesson',
                order: 0,
                prerequisiteLessonIds: [],
                scenarios: [
                  {
                    id: 'scenario-1',
                    title: 'Scenario 1',
                    description: 'First scenario',
                    order: 0,
                    published: true,
                    cards: [
                      {
                        id: 'card-1',
                        kind: 'select',
                        title: 'Card 1',
                        appearance: { theme: 'azure-blue', fontSize: 'md' },
                        direction: 'known-to-learning' as const,
                        promptKnown: 'Hello',
                        optionsLearning: ['Привет'],
                        correctIndex: 0,
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
        ...overrides,
      };
    }

    it('should return a catalog with one course, one program, one lesson', () => {
      const fixture = makeNestedFixture();
      const result = normalizeNestedCourseCatalog(fixture);

      expect(result.catalog.courses).toHaveLength(1);
      expect(result.catalog.courses[0].id).toBe('course-nested-1');
      expect(result.catalog.courses[0].title).toBe('Nested Course');
      expect(result.catalog.programs).toHaveLength(1);
      expect(result.catalog.programs[0].id).toBe('program-1');
      expect(result.catalog.programs[0].courseId).toBe('course-nested-1');
      expect(result.catalog.lessons).toHaveLength(1);
      expect(result.catalog.lessons[0].id).toBe('lesson-1');
      expect(result.catalog.lessons[0].programId).toBe('program-1');
    });

    it('should assign programIds to the course', () => {
      const fixture = makeNestedFixture();
      const result = normalizeNestedCourseCatalog(fixture);

      expect(result.catalog.courses[0].programIds).toEqual(['program-1']);
    });

    it('should assign lessonIds to the program', () => {
      const fixture = makeNestedFixture();
      const result = normalizeNestedCourseCatalog(fixture);

      expect(result.catalog.programs[0].lessonIds).toEqual(['lesson-1']);
    });

    it('should create scenarios with cardSource from inline cards', () => {
      const fixture = makeNestedFixture();
      const result = normalizeNestedCourseCatalog(fixture);

      expect(result.catalog.lessons[0].scenarioIds).toHaveLength(1);
      // Scenarios are not directly returned in catalog — they are stored separately
      // The cards should be in the cards array
    });

    it('should extract cards and assign courseId/lessonId/scenarioId', () => {
      const fixture = makeNestedFixture();
      const result = normalizeNestedCourseCatalog(fixture);

      expect(result.cards).toHaveLength(1);
      expect(result.cards[0].id).toBe('card-1');
      expect((result.cards[0] as { courseId?: string }).courseId).toBe('course-nested-1');
      expect((result.cards[0] as { lessonId?: string }).lessonId).toBe('lesson-1');
    });

    it('should handle multiple programs, lessons, and scenarios', () => {
      const fixture = makeNestedFixture({
        programs: [
          {
            id: 'program-1',
            title: 'Program 1',
            description: '',
            order: 0,
            prerequisiteProgramIds: [],
            lessons: [
              {
                id: 'lesson-1',
                title: 'Lesson 1',
                description: '',
                order: 0,
                prerequisiteLessonIds: [],
                scenarios: [
                  {
                    id: 'scenario-1',
                    title: 'Scenario 1',
                    description: '',
                    order: 0,
                    published: true,
                    cards: [
                      {
                        id: 'card-1',
                        kind: 'select',
                        title: 'C1',
                        appearance: { theme: 'a', fontSize: 'md' },
                        direction: 'known-to-learning' as const,
                        promptKnown: 'a',
                        optionsLearning: ['b'],
                        correctIndex: 0,
                      },
                    ],
                  },
                  {
                    id: 'scenario-2',
                    title: 'Scenario 2',
                    description: '',
                    order: 1,
                    published: true,
                    cards: [
                      {
                        id: 'card-2',
                        kind: 'flip',
                        title: 'C2',
                        appearance: { theme: 'a', fontSize: 'md' },
                        front: 'a',
                        back: 'b',
                      },
                    ],
                  },
                ],
              },
            ],
          },
          {
            id: 'program-2',
            title: 'Program 2',
            description: '',
            order: 1,
            prerequisiteProgramIds: [],
            lessons: [
              {
                id: 'lesson-2',
                title: 'Lesson 2',
                description: '',
                order: 0,
                prerequisiteLessonIds: [],
                scenarios: [
                  {
                    id: 'scenario-3',
                    title: 'Scenario 3',
                    description: '',
                    order: 0,
                    published: true,
                    cards: [
                      {
                        id: 'card-3',
                        kind: 'select',
                        title: 'C3',
                        appearance: { theme: 'a', fontSize: 'md' },
                        direction: 'known-to-learning' as const,
                        promptKnown: 'c',
                        optionsLearning: ['d'],
                        correctIndex: 0,
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      });
      const result = normalizeNestedCourseCatalog(fixture);

      expect(result.catalog.courses).toHaveLength(1);
      expect(result.catalog.programs).toHaveLength(2);
      expect(result.catalog.lessons).toHaveLength(2);
      expect(result.cards).toHaveLength(3);
      expect(result.catalog.courses[0].programIds).toEqual(['program-1', 'program-2']);
      expect(result.catalog.programs[0].lessonIds).toEqual(['lesson-1']);
      expect(result.catalog.programs[1].lessonIds).toEqual(['lesson-2']);
    });

    it('should handle empty cards array with _cardIds fallback', () => {
      const fixture = makeNestedFixture({
        programs: [
          {
            id: 'program-1',
            title: 'Program 1',
            description: '',
            order: 0,
            prerequisiteProgramIds: [],
            lessons: [
              {
                id: 'lesson-1',
                title: 'Lesson 1',
                description: '',
                order: 0,
                prerequisiteLessonIds: [],
                scenarios: [
                  {
                    id: 'scenario-1',
                    title: 'Scenario 1',
                    description: '',
                    order: 0,
                    published: true,
                    cards: [],
                    _cardIds: ['external-card-1', 'external-card-2'],
                  },
                ],
              },
            ],
          },
        ],
      });
      const result = normalizeNestedCourseCatalog(fixture);

      expect(result.cards).toHaveLength(0); // _cardIds are references, not full cards
      expect(result.catalog.lessons[0].scenarioIds).toHaveLength(1);
    });

    it('should handle scenarios without cards and without _cardIds', () => {
      const fixture = makeNestedFixture({
        programs: [
          {
            id: 'program-1',
            title: 'Program 1',
            description: '',
            order: 0,
            prerequisiteProgramIds: [],
            lessons: [
              {
                id: 'lesson-1',
                title: 'Lesson 1',
                description: '',
                order: 0,
                prerequisiteLessonIds: [],
                scenarios: [
                  {
                    id: 'scenario-empty',
                    title: 'Empty Scenario',
                    description: '',
                    order: 0,
                    published: true,
                  },
                ],
              },
            ],
          },
        ],
      });
      const result = normalizeNestedCourseCatalog(fixture);

      expect(result.cards).toHaveLength(0);
      expect(result.catalog.lessons[0].scenarioIds).toHaveLength(1);
    });

    it('should default missing description and published fields', () => {
      const fixture = makeNestedFixture({
        description: undefined as unknown as string,
        published: undefined as unknown as boolean,
        programs: [
          {
            id: 'program-1',
            title: 'Program 1',
            description: undefined as unknown as string,
            order: 0,
            prerequisiteProgramIds: [],
            lessons: [
              {
                id: 'lesson-1',
                title: 'Lesson 1',
                description: undefined as unknown as string,
                order: 0,
                prerequisiteLessonIds: undefined as unknown as string[],
                scenarios: [
                  {
                    id: 'scenario-1',
                    title: 'Scenario 1',
                    description: undefined as unknown as string,
                    order: 0,
                    published: undefined as unknown as boolean,
                  },
                ],
              },
            ],
          },
        ],
      });
      const result = normalizeNestedCourseCatalog(fixture);

      expect(result.catalog.courses[0].description).toBe('');
      expect(result.catalog.courses[0].published).toBe(false);
      expect(result.catalog.programs[0].description).toBe('');
    });

    it('should preserve prerequisiteLessonIds', () => {
      const fixture = makeNestedFixture({
        programs: [
          {
            id: 'program-1',
            title: 'Program 1',
            description: '',
            order: 0,
            prerequisiteProgramIds: [],
            lessons: [
              {
                id: 'lesson-1',
                title: 'Lesson 1',
                description: '',
                order: 0,
                prerequisiteLessonIds: ['lesson-0'],
                scenarios: [
                  {
                    id: 'scenario-1',
                    title: 'Scenario 1',
                    description: '',
                    order: 0,
                    published: true,
                  },
                ],
              },
            ],
          },
        ],
      });
      const result = normalizeNestedCourseCatalog(fixture);

      expect(result.catalog.lessons[0].prerequisiteLessonIds).toEqual(['lesson-0']);
    });
  });

  // ─── Export format (v2) ──────────────────────────────────────────────────────

  describe('isExportFormat', () => {
    it('should return true for export format (formatVersion 2 + course + programs)', () => {
      const exportBundle = {
        formatVersion: 2,
        exportedAt: '2026-01-01T00:00:00.000Z',
        course: {
          id: 'c1',
          title: 'Test',
          description: '',
          languagePair: { source: 'ru', target: 'en' },
          published: true,
          updatedAt: '',
        },
        programs: [{ program: { id: 'p1', title: 'P', description: '', order: 0 }, lessons: [] }],
      };
      expect(isExportFormat(exportBundle as unknown as Partial<Course[]>)).toBe(true);
    });

    it('should return false for nested format (no formatVersion, no course wrapper)', () => {
      const nested = {
        programs: [{ id: 'p1', title: 'P', description: '', order: 0, lessons: [] }],
      };
      expect(isExportFormat(nested as unknown as Partial<Course[]>)).toBe(false);
    });

    it('should return false for legacy format (courses array present)', () => {
      const legacy = { courses: [{ id: 'c1', title: 'C', programIds: [] }] };
      expect(isExportFormat(legacy as unknown as Partial<Course[]>)).toBe(false);
    });

    it('should return false for empty object', () => {
      expect(isExportFormat({} as unknown as Partial<Course[]>)).toBe(false);
    });

    it('should return false for null', () => {
      expect(isExportFormat(null as unknown as Partial<Course[]>)).toBe(false);
    });

    it('should return false when formatVersion is not 2', () => {
      const wrongVersion = { formatVersion: 1, course: {}, programs: [] };
      expect(isExportFormat(wrongVersion as unknown as Partial<Course[]>)).toBe(false);
    });

    it('should return false when course is missing', () => {
      const noCourse = { formatVersion: 2, programs: [] };
      expect(isExportFormat(noCourse as unknown as Partial<Course[]>)).toBe(false);
    });

    it('should return true for ID-less v4 export format', () => {
      const v4Bundle = {
        formatVersion: 4,
        course: { ref: 'c0', programs: [] },
      };
      expect(isExportFormat(v4Bundle as unknown as Partial<Course[]>)).toBe(true);
    });

    it('should return false for v4 without nested course.programs', () => {
      const v4Bundle = { formatVersion: 4, course: { ref: 'c0' } };
      expect(isExportFormat(v4Bundle as unknown as Partial<Course[]>)).toBe(false);
    });
  });

  describe('normalizeExportCourseCatalog', () => {
    function makeExportFixture(overrides?: Partial<ExportCourseBundle>): ExportCourseBundle {
      return {
        formatVersion: 2,
        exportedAt: '2026-01-01T00:00:00.000Z',
        sourceAuthorId: 'user-123',
        course: {
          id: 'course-export-1',
          title: 'Export Course',
          description: 'An export course for testing',
          languagePair: { source: 'ru', target: 'en' },
          published: true,
          updatedAt: '2026-01-01T00:00:00.000Z',
          authoring: {
            idea: '',
            status: 'materialized',
            materializedAt: '2026-01-01T00:00:00.000Z',
            lastError: null,
          },
        },
        programs: [
          {
            program: {
              id: 'program-export-1',
              title: 'Program 1',
              description: 'First program',
              order: 0,
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
            order: 0,
            lessons: [
              {
                lesson: {
                  id: 'lesson-export-1',
                  title: 'Lesson 1',
                  description: 'First lesson',
                  order: 0,
                  updatedAt: '2026-01-01T00:00:00.000Z',
                },
                order: 0,
                scenarios: [
                  {
                    scenario: {
                      id: 'scenario-export-1',
                      title: 'Scenario 1',
                      description: 'First scenario',
                      order: 0,
                      published: true,
                      cardSource: { mode: 'fixed' },
                      updatedAt: '2026-01-01T00:00:00.000Z',
                    },
                    order: 0,
                    cards: [
                      {
                        card: {
                          id: 'card-export-1',
                          kind: 'select',
                          title: 'Card 1',
                          appearance: { theme: 'azure-blue', fontSize: 'md' },
                          direction: 'known-to-learning' as const,
                          promptKnown: 'Hello',
                          optionsLearning: ['Привет'],
                          correctIndex: 0,
                        },
                        order: 0,
                        meta: { difficulty: 'easy', tags: ['greeting'] },
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
        ...overrides,
      };
    }

    it('should normalise an ID-less v4 bundle and wire parent IDs', () => {
      const v4Bundle = {
        formatVersion: 4,
        exportedAt: '2026-01-01T00:00:00.000Z',
        sourceAuthor: { login: 'user-123' },
        scope: {
          kind: 'course',
          ref: 'c0',
          title: 'V4 Course',
          path: [{ kind: 'course', ref: 'c0', title: 'V4 Course' }],
          ancestors: [],
        },
        root: { kind: 'course', ref: 'c0', title: 'V4 Course' },
        course: {
          ref: 'c0',
          title: 'V4 Course',
          description: '',
          languagePair: { known: 'ru', learning: 'en' },
          published: true,
          programs: [
            {
              ref: 'p0',
              title: 'Program',
              description: '',
              lessons: [
                {
                  ref: 'p0/l0',
                  title: 'Lesson',
                  description: '',
                  scenarios: [
                    {
                      ref: 'p0/l0/s0',
                      title: 'Scenario',
                      description: '',
                      published: true,
                      cardSource: { mode: 'fixed' },
                      cards: [
                        {
                          ref: 'p0/l0/s0/c0',
                          kind: 'select',
                          title: 'Card',
                          appearance: { theme: 'azure-blue', fontSize: 'md' },
                          meta: { pinyin: null, tones: null },
                          promptKnown: 'Hello',
                          optionsLearning: ['Привет'],
                          correctIndex: 0,
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      } as unknown as CourseBundleV4;

      const result = normalizeExportCourseCatalog(v4Bundle);

      expect(result.catalog.courses).toHaveLength(1);
      expect(result.catalog.programs).toHaveLength(1);
      expect(result.catalog.lessons).toHaveLength(1);
      expect(result.scenarios).toHaveLength(1);
      expect(result.cards).toHaveLength(1);

      const course = result.catalog.courses[0];
      const program = result.catalog.programs[0];
      const lesson = result.catalog.lessons[0];
      const scenario = result.scenarios[0];
      const card = result.cards[0];

      expect(course.programIds).toEqual([program.id]);
      expect(program.lessonIds).toEqual([lesson.id]);
      expect(lesson.scenarioIds).toEqual([scenario.id]);
      expect(scenario.cardSource).toEqual({ mode: 'fixed', cardIds: [card.id] });
      expect(card.scenarioId).toBe(scenario.id);
      expect(card.lessonId).toBe(lesson.id);
      expect(card.programId).toBe(program.id);
      expect(card.courseId).toBe(course.id);
    });

    it('should return a catalog with one course, one program, one lesson', () => {
      const fixture = makeExportFixture();
      const result = normalizeExportCourseCatalog(fixture);

      expect(result.catalog.courses).toHaveLength(1);
      expect(result.catalog.courses[0].id).toBe('course-export-1');
      expect(result.catalog.courses[0].title).toBe('Export Course');
      expect(result.catalog.programs).toHaveLength(1);
      expect(result.catalog.programs[0].id).toBe('program-export-1');
      expect(result.catalog.programs[0].courseId).toBe('course-export-1');
      expect(result.catalog.lessons).toHaveLength(1);
      expect(result.catalog.lessons[0].id).toBe('lesson-export-1');
      expect(result.catalog.lessons[0].programId).toBe('program-export-1');
    });

    it('should assign programIds to the course', () => {
      const fixture = makeExportFixture();
      const result = normalizeExportCourseCatalog(fixture);

      expect(result.catalog.courses[0].programIds).toEqual(['program-export-1']);
    });

    it('should assign lessonIds to the program', () => {
      const fixture = makeExportFixture();
      const result = normalizeExportCourseCatalog(fixture);

      expect(result.catalog.programs[0].lessonIds).toEqual(['lesson-export-1']);
    });

    it('should assign scenarioIds to the lesson', () => {
      const fixture = makeExportFixture();
      const result = normalizeExportCourseCatalog(fixture);

      expect(result.catalog.lessons[0].scenarioIds).toEqual(['scenario-export-1']);
    });

    it('should extract cards and assign courseId/lessonId/scenarioId', () => {
      const fixture = makeExportFixture();
      const result = normalizeExportCourseCatalog(fixture);

      expect(result.cards).toHaveLength(1);
      expect(result.cards[0].id).toBe('card-export-1');
      expect((result.cards[0] as { courseId?: string }).courseId).toBe('course-export-1');
      expect((result.cards[0] as { lessonId?: string }).lessonId).toBe('lesson-export-1');
      expect((result.cards[0] as { scenarioId?: string }).scenarioId).toBe('scenario-export-1');
    });

    it('should extract meta from card wrapper', () => {
      const fixture = makeExportFixture();
      const result = normalizeExportCourseCatalog(fixture);

      expect((result.cards[0] as { meta?: { difficulty?: string; tags?: string[] } }).meta).toEqual(
        {
          difficulty: 'easy',
          tags: ['greeting'],
        },
      );
    });

    it('should map languagePair: source/target → known/learning', () => {
      const fixture = makeExportFixture({
        course: {
          id: 'c1',
          title: 'Test',
          description: '',
          languagePair: { source: 'ru', target: 'en' },
          published: false,
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      });
      const result = normalizeExportCourseCatalog(fixture);

      expect(result.catalog.courses[0].languagePair).toEqual({ known: 'ru', learning: 'en' });
    });

    it('should preserve authoring.status from export bundle', () => {
      const fixture = makeExportFixture();
      const result = normalizeExportCourseCatalog(fixture);

      expect(result.catalog.courses[0].authoring?.status).toBe('materialized');
    });

    it('should handle cardSource.mode = "fixed" without cardIds — fill from cards[]', () => {
      const fixture = makeExportFixture();
      const result = normalizeExportCourseCatalog(fixture);

      expect(result.scenarios).toHaveLength(1);
      const cardSource = result.scenarios[0].cardSource;
      expect(cardSource).toEqual({ mode: 'fixed', cardIds: ['card-export-1'] });
    });

    it('should handle multiple programs, lessons, and scenarios', () => {
      const fixture = makeExportFixture({
        programs: [
          {
            program: { id: 'p1', title: 'P1', description: '', order: 0, updatedAt: '' },
            order: 0,
            lessons: [
              {
                lesson: { id: 'l1', title: 'L1', description: '', order: 0, updatedAt: '' },
                order: 0,
                scenarios: [
                  {
                    scenario: {
                      id: 's1',
                      title: 'S1',
                      description: '',
                      order: 0,
                      published: true,
                      updatedAt: '',
                    },
                    order: 0,
                    cards: [
                      {
                        card: {
                          id: 'c1',
                          kind: 'select',
                          title: 'C1',
                          appearance: { theme: 'a', fontSize: 'md' },
                          direction: 'known-to-learning' as const,
                          promptKnown: 'a',
                          optionsLearning: ['b'],
                          correctIndex: 0,
                        },
                        order: 0,
                      },
                    ],
                  },
                ],
              },
            ],
          },
          {
            program: { id: 'p2', title: 'P2', description: '', order: 1, updatedAt: '' },
            order: 1,
            lessons: [
              {
                lesson: { id: 'l2', title: 'L2', description: '', order: 0, updatedAt: '' },
                order: 0,
                scenarios: [
                  {
                    scenario: {
                      id: 's2',
                      title: 'S2',
                      description: '',
                      order: 0,
                      published: true,
                      updatedAt: '',
                    },
                    order: 0,
                    cards: [
                      {
                        card: {
                          id: 'c2',
                          kind: 'flip',
                          title: 'C2',
                          appearance: { theme: 'a', fontSize: 'md' },
                          front: 'a',
                          back: 'b',
                        },
                        order: 0,
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      });
      const result = normalizeExportCourseCatalog(fixture);

      expect(result.catalog.courses).toHaveLength(1);
      expect(result.catalog.programs).toHaveLength(2);
      expect(result.catalog.lessons).toHaveLength(2);
      expect(result.scenarios).toHaveLength(2);
      expect(result.cards).toHaveLength(2);
      expect(result.catalog.courses[0].programIds).toEqual(['p1', 'p2']);
      expect(result.catalog.programs[0].lessonIds).toEqual(['l1']);
      expect(result.catalog.programs[1].lessonIds).toEqual(['l2']);
    });

    it('should handle scenarios without cards', () => {
      const fixture = makeExportFixture({
        programs: [
          {
            program: { id: 'p1', title: 'P1', description: '', order: 0, updatedAt: '' },
            order: 0,
            lessons: [
              {
                lesson: { id: 'l1', title: 'L1', description: '', order: 0, updatedAt: '' },
                order: 0,
                scenarios: [
                  {
                    scenario: {
                      id: 's1',
                      title: 'S1',
                      description: '',
                      order: 0,
                      published: true,
                      updatedAt: '',
                    },
                    order: 0,
                    cards: [],
                  },
                ],
              },
            ],
          },
        ],
      });
      const result = normalizeExportCourseCatalog(fixture);

      expect(result.cards).toHaveLength(0);
      expect(result.catalog.lessons[0].scenarioIds).toHaveLength(1);
      expect(result.scenarios[0].cardSource).toEqual({ mode: 'fixed', cardIds: [] });
    });

    it('should default missing description fields', () => {
      const fixture = makeExportFixture({
        course: {
          id: 'c1',
          title: 'C',
          description: undefined as unknown as string,
          languagePair: { source: 'ru', target: 'en' },
          published: undefined as unknown as boolean,
          updatedAt: '',
        },
        programs: [
          {
            program: {
              id: 'p1',
              title: 'P1',
              description: undefined as unknown as string,
              order: 0,
              updatedAt: undefined as unknown as string,
            },
            order: 0,
            lessons: [
              {
                lesson: {
                  id: 'l1',
                  title: 'L1',
                  description: undefined as unknown as string,
                  order: 0,
                  updatedAt: undefined as unknown as string,
                },
                order: 0,
                scenarios: [
                  {
                    scenario: {
                      id: 's1',
                      title: 'S1',
                      description: undefined as unknown as string,
                      order: 0,
                      published: undefined as unknown as boolean,
                      updatedAt: undefined as unknown as string,
                    },
                    order: 0,
                    cards: [],
                  },
                ],
              },
            ],
          },
        ],
      });
      const result = normalizeExportCourseCatalog(fixture);

      expect(result.catalog.courses[0].description).toBe('');
      expect(result.catalog.courses[0].published).toBe(false);
      expect(result.catalog.programs[0].description).toBe('');
      expect(result.catalog.lessons[0].description).toBe('');
    });
  });
});
