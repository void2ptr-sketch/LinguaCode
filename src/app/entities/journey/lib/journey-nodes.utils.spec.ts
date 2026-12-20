import {
  buildScenarioMap,
  buildJourneyNodes,
  mapScenarioToNode,
  computeContentTypes,
} from './journey-nodes.utils';
import type { CourseWithPrograms } from '../../course/model';
import type { Scenario } from '../../scenario/model';
import type { CardBase } from '../../card/model';
import type { JourneyLocationNode } from '../../learning/model';
describe('journey-nodes.utils', () => {
  describe('buildScenarioMap', () => {
    it('should create a map from scenario array', () => {
      const scenarios: Scenario[] = [
        {
          id: 's1',
          title: 'First',
          description: 'Desc 1',
          authorId: 'u1',
          cardSource: { mode: 'fixed', cardIds: ['c1'] },
          published: true,
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 's2',
          title: 'Second',
          description: 'Desc 2',
          authorId: 'u1',
          cardSource: { mode: 'fixed', cardIds: ['c1', 'c2'] },
          published: true,
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ];

      const map = buildScenarioMap(scenarios);

      expect(map.size).toBe(2);
      expect(map.get('s1')?.title).toBe('First');
      expect(map.get('s2')?.title).toBe('Second');
      expect(map.get('nonexistent')).toBeUndefined();
    });

    it('should return empty map for empty array', () => {
      const map = buildScenarioMap([]);
      expect(map.size).toBe(0);
    });
  });

  describe('mapScenarioToNode', () => {
    const baseScenario: Scenario = {
      id: 'scenario-test-01',
      title: 'Тестовый сценарий',
      description: 'Описание сценария',
      authorId: 'system',
      cardSource: { mode: 'fixed', cardIds: ['c1', 'c2', 'c3'] },
      published: true,
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const baseOptions = {
      lessonId: 'lesson-1',
      lessonTitle: 'Урок 1',
      courseId: 'course-1',
      courseTitle: 'Курс 1',
      order: 0,
      status: 'available' as const,
      contentTypes: ['practice'] as JourneyLocationNode['contentTypes'],
      completionPercent: 0,
      visited: false,
      favorite: false,
      blockReason: null,
    };

    it('should map scenario to node with correct fields', () => {
      const node = mapScenarioToNode(baseScenario, baseOptions);

      expect(node.id).toBe('node-scenario-test-01');
      expect(node.title).toBe('Тестовый сценарий');
      expect(node.description).toBe('Описание сценария');
      expect(node.cardCount).toBe(3);
      expect(node.order).toBe(0);
      expect(node.status).toBe('available');
      expect(node.contentTypes).toEqual(['practice']);
      expect(node.lessonId).toBe('lesson-1');
      expect(node.lessonTitle).toBe('Урок 1');
      expect(node.courseId).toBe('course-1');
      expect(node.courseTitle).toBe('Курс 1');
      expect(node.completionPercent).toBe(0);
      expect(node.visited).toBe(false);
      expect(node.favorite).toBe(false);
      expect(node.blockReason).toBeNull();
      expect(node.scenarioId).toBe('scenario-test-01');
    });

    it('should set cardCount to 0 for criteria-based cardSource', () => {
      const criteriaScenario: Scenario = {
        ...baseScenario,
        id: 'scenario-criteria',
        cardSource: { mode: 'criteria', criteria: {} },
      };

      const node = mapScenarioToNode(criteriaScenario, baseOptions);
      expect(node.cardCount).toBe(0);
    });

    it('should count cards for snapshot-based cardSource', () => {
      const snapshotScenario: Scenario = {
        ...baseScenario,
        id: 'scenario-snapshot',
        cardSource: {
          mode: 'snapshot',
          cardIds: ['c1', 'c2', 'c3'],
          criteria: {},
          frozenAt: '2026-01-01T00:00:00.000Z',
        },
      };

      const node = mapScenarioToNode(snapshotScenario, baseOptions);
      expect(node.cardCount).toBe(3);
    });

    it('should handle empty description', () => {
      const scenario: Scenario = {
        ...baseScenario,
        description: '',
      };

      const node = mapScenarioToNode(scenario, baseOptions);
      expect(node.description).toBe('');
    });

    it('should handle missing description', () => {
      const scenario: Scenario = {
        ...baseScenario,
        description: undefined as unknown as string,
      };

      const node = mapScenarioToNode(scenario, baseOptions);
      expect(node.description).toBe('');
    });
  });

  describe('computeContentTypes', () => {
    const mockCards: CardBase[] = [
      {
        id: 'draw-001',
        kind: 'draw',
        title: 'Draw card',
        appearance: { theme: '', fontSize: 'md' },
      },
      {
        id: 'select-001',
        kind: 'select',
        title: 'Select card',
        appearance: { theme: '', fontSize: 'md' },
      },
      {
        id: 'timed-001',
        kind: 'timed',
        title: 'Timed card',
        appearance: { theme: '', fontSize: 'md' },
      },
      {
        id: 'memory-001',
        kind: 'memory',
        title: 'Memory card',
        appearance: { theme: '', fontSize: 'md' },
      },
    ];

    it('should compute contentTypes from card IDs', () => {
      const types = computeContentTypes(['draw-001', 'select-001'], mockCards);
      expect(types).toContain('practice');
      expect(types).toContain('theory');
      expect(types).toHaveLength(2);
    });

    it('should return single type for same-kind cards', () => {
      const types = computeContentTypes(['draw-001', 'draw-001'], mockCards);
      expect(types).toEqual(['practice']);
    });

    it('should return empty array for unknown card IDs', () => {
      const types = computeContentTypes(['unknown-001'], mockCards);
      expect(types).toEqual([]);
    });

    it('should return empty array for empty cardIds', () => {
      const types = computeContentTypes([], mockCards);
      expect(types).toEqual([]);
    });
  });

  describe('buildJourneyNodes', () => {
    const baseCourse: CourseWithPrograms = {
      id: 'course-radicals',
      title: 'Радикалы Канси',
      description: 'Курс радикалов',
      authorId: 'system',
      languagePair: { known: 'ru', learning: 'zh' },
      programIds: ['program-1', 'program-2'],
      published: true,
      updatedAt: '2026-01-01T00:00:00.000Z',
      programs: [
        {
          id: 'program-1',
          courseId: 'course-radicals',
          title: 'Урок 1',
          description: 'Описание урока 1',
          lessonIds: ['lesson-1'],
          order: 1,
          updatedAt: '2026-01-01T00:00:00.000Z',
          lessons: [
            {
              id: 'lesson-1',
              programId: 'program-1',
              title: 'Урок 1',
              description: 'Описание урока 1',
              scenarioIds: ['scenario-01', 'scenario-02'],
              prerequisiteLessonIds: [],
              order: 1,
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        },
        {
          id: 'program-2',
          courseId: 'course-radicals',
          title: 'Урок 2',
          description: 'Описание урока 2',
          lessonIds: ['lesson-2'],
          order: 2,
          updatedAt: '2026-01-01T00:00:00.000Z',
          lessons: [
            {
              id: 'lesson-2',
              programId: 'program-2',
              title: 'Урок 2',
              description: 'Описание урока 2',
              scenarioIds: ['scenario-03'],
              prerequisiteLessonIds: ['lesson-1'],
              order: 2,
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        },
      ],
    };

    const scenarioMap = buildScenarioMap([
      {
        id: 'scenario-01',
        title: 'Радикалы 1–10',
        description: '10 карточек: радикалы Канси №1–10',
        authorId: 'system',
        cardSource: {
          mode: 'fixed',
          cardIds: Array.from({ length: 10 }, (_, i) => `card-${i + 1}`),
        },
        published: true,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'scenario-02',
        title: 'Радикалы 11–20',
        description: '10 карточек: радикалы Канси №11–20',
        authorId: 'system',
        cardSource: {
          mode: 'fixed',
          cardIds: Array.from({ length: 10 }, (_, i) => `card-${i + 11}`),
        },
        published: true,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'scenario-03',
        title: 'Радикалы 21–30',
        description: '10 карточек: радикалы Канси №21–30',
        authorId: 'system',
        cardSource: {
          mode: 'fixed',
          cardIds: Array.from({ length: 10 }, (_, i) => `card-${i + 21}`),
        },
        published: true,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);

    // Mock cards with known kinds for content type computation
    const mockCards: CardBase[] = [
      { id: 'card-1', kind: 'draw', title: 'Draw', appearance: { theme: '', fontSize: 'md' } },
      { id: 'card-2', kind: 'select', title: 'Select', appearance: { theme: '', fontSize: 'md' } },
      { id: 'card-3', kind: 'timed', title: 'Timed', appearance: { theme: '', fontSize: 'md' } },
    ];

    it('should build nodes from course with lessons', () => {
      const nodes = buildJourneyNodes(
        baseCourse,
        scenarioMap,
        mockCards,
        () => false,
        () => false,
      );

      expect(nodes).toHaveLength(3);
      expect(nodes[0].title).toBe('Радикалы 1–10');
      expect(nodes[0].description).toBe('10 карточек: радикалы Канси №1–10');
      expect(nodes[0].cardCount).toBe(10);
      expect(nodes[0].scenarioId).toBe('scenario-01');
      expect(nodes[0].status).toBe('available');
    });

    it('should use real scenario title instead of placeholder', () => {
      const nodes = buildJourneyNodes(
        baseCourse,
        scenarioMap,
        mockCards,
        () => false,
        () => false,
      );

      // Раньше было 'Сценарий 1', теперь реальное название
      expect(nodes[0].title).not.toBe('Сценарий 1');
      expect(nodes[0].title).toBe('Радикалы 1–10');
      expect(nodes[1].title).toBe('Радикалы 11–20');
      expect(nodes[2].title).toBe('Радикалы 21–30');
    });

    it('should compute correct order for nodes', () => {
      const nodes = buildJourneyNodes(
        baseCourse,
        scenarioMap,
        mockCards,
        () => false,
        () => false,
      );

      // order = lesson.order * 100 + scenarioIndex
      expect(nodes[0].order).toBe(100); // lesson-1 (order=1) * 100 + 0
      expect(nodes[1].order).toBe(101); // lesson-1 (order=1) * 100 + 1
      expect(nodes[2].order).toBe(200); // lesson-2 (order=2) * 100 + 0
    });

    it('should mark in-progress scenarios when hasScenarioResult returns true', () => {
      const nodes = buildJourneyNodes(
        baseCourse,
        scenarioMap,
        mockCards,

        (scenarioId) => scenarioId === 'scenario-01',
        () => false,
      );

      // scenario-01 has result but lesson not fully completed => in-progress
      expect(nodes[0].status).toBe('in-progress');
      expect(nodes[1].status).toBe('available');
      expect(nodes[2].status).toBe('locked'); // lesson-2 depends on lesson-1
    });

    it('should mark visited scenarios when hasScenarioVisit returns true', () => {
      const nodes = buildJourneyNodes(
        baseCourse,
        scenarioMap,
        mockCards,
        () => false,
        (scenarioId) => scenarioId === 'scenario-02',
      );

      expect(nodes[1].status).toBe('visited');
    });

    it('should mark locked when lesson prerequisites not met', () => {
      const nodes = buildJourneyNodes(
        baseCourse,
        scenarioMap,
        mockCards,
        () => false,
        () => false,
      );

      // lesson-2 depends on lesson-1, which has no completed scenarios
      expect(nodes[2].status).toBe('locked');
      expect(nodes[2].blockReason).toContain('Урок 1');
    });

    it('should unlock all lessons when course practiceSettings disables prerequisites', () => {
      const openCourse: CourseWithPrograms = {
        ...baseCourse,
        practiceSettings: {
          mode: 'open',
          enforceLessonPrerequisites: false,
          requireLessonForScenarios: false,
        },
      };

      const nodes = buildJourneyNodes(
        openCourse,
        scenarioMap,
        mockCards,
        () => false,
        () => false,
      );

      // lesson-2 depends on lesson-1, but prerequisites are disabled in open mode
      expect(nodes[2].status).toBe('available');
      expect(nodes[2].blockReason).toBeNull();
    });

    it('should compute completion percent per lesson', () => {
      const nodes = buildJourneyNodes(
        baseCourse,
        scenarioMap,
        mockCards,
        () => false,
        () => false,
      );

      // lesson-1 has 2 scenarios, 0 completed => 0%
      expect(nodes[0].completionPercent).toBe(0);
      expect(nodes[1].completionPercent).toBe(0);

      // All scenarios completed => 100%
      const nodesAllComplete = buildJourneyNodes(
        baseCourse,
        scenarioMap,
        mockCards,
        () => true,
        () => false,
      );

      expect(nodesAllComplete[0].completionPercent).toBe(100);
      expect(nodesAllComplete[1].completionPercent).toBe(100);
    });

    it('should sort scenarios by scenario_order instead of lesson.scenarioIds position', () => {
      const courseWithUnorderedIds: CourseWithPrograms = {
        ...baseCourse,
        programs: [
          {
            id: 'program-1',
            courseId: 'course-radicals',
            title: 'Урок 1',
            description: 'Описание урока 1',
            lessonIds: ['lesson-1'],
            order: 1,
            updatedAt: '2026-01-01T00:00:00.000Z',
            lessons: [
              {
                id: 'lesson-1',
                programId: 'program-1',
                title: 'Урок 1',
                description: 'Описание урока 1',
                // API вернул ID не по порядку — порядок задаёт scenario_order.
                scenarioIds: ['scenario-02', 'scenario-03', 'scenario-01'],
                prerequisiteLessonIds: [],
                order: 1,
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
            ],
          },
        ],
      };

      const orderedScenarioMap = buildScenarioMap([
        {
          id: 'scenario-01',
          title: 'Первый',
          description: '',
          authorId: 'system',
          cardSource: { mode: 'fixed', cardIds: [] },
          published: true,
          updatedAt: '2026-01-01T00:00:00.000Z',
          order: 1,
        },
        {
          id: 'scenario-02',
          title: 'Второй',
          description: '',
          authorId: 'system',
          cardSource: { mode: 'fixed', cardIds: [] },
          published: true,
          updatedAt: '2026-01-01T00:00:00.000Z',
          order: 2,
        },
        {
          id: 'scenario-03',
          title: 'Третий',
          description: '',
          authorId: 'system',
          cardSource: { mode: 'fixed', cardIds: [] },
          published: true,
          updatedAt: '2026-01-01T00:00:00.000Z',
          order: 3,
        },
      ]);

      const nodes = buildJourneyNodes(
        courseWithUnorderedIds,
        orderedScenarioMap,
        mockCards,
        () => false,
        () => false,
      );

      expect(nodes.map((node) => node.scenarioId)).toEqual([
        'scenario-01',
        'scenario-02',
        'scenario-03',
      ]);
      expect(nodes.map((node) => node.order)).toEqual([100, 101, 102]);
    });

    it('should keep lesson.scenarioIds order for scenarios without scenario_order', () => {
      const unorderedScenarioMap = buildScenarioMap([
        {
          id: 'scenario-01',
          title: 'Без порядка A',
          description: '',
          authorId: 'system',
          cardSource: { mode: 'fixed', cardIds: [] },
          published: true,
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'scenario-02',
          title: 'С порядком',
          description: '',
          authorId: 'system',
          cardSource: { mode: 'fixed', cardIds: [] },
          published: true,
          updatedAt: '2026-01-01T00:00:00.000Z',
          order: 1,
        },
        {
          id: 'scenario-03',
          title: 'Без порядка B',
          description: '',
          authorId: 'system',
          cardSource: { mode: 'fixed', cardIds: [] },
          published: true,
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ]);

      const nodes = buildJourneyNodes(
        baseCourse,
        unorderedScenarioMap,
        mockCards,
        () => false,
        () => false,
      );

      // lesson-1 scenarioIds: ['scenario-01', 'scenario-02'].
      // scenario-02 имеет order=1 и встаёт первым; сценарий без order — после.
      expect(nodes[0].scenarioId).toBe('scenario-02');
      expect(nodes[1].scenarioId).toBe('scenario-01');
    });

    it('should use default contentType when getScenarioContentType not provided', () => {
      const nodes = buildJourneyNodes(
        baseCourse,
        scenarioMap,
        mockCards,
        () => false,
        () => false,
      );

      expect(nodes[0].contentTypes).toContain('theory');
    });

    it('should fallback to placeholder title when scenario not in map', () => {
      const courseWithUnknownScenario: CourseWithPrograms = {
        ...baseCourse,
        programs: [
          {
            id: 'lesson-1',
            courseId: 'course-radicals',
            title: 'Урок 1',
            description: 'Описание',
            lessonIds: ['lesson-placeholder'],
            order: 1,
            updatedAt: '2026-01-01T00:00:00.000Z',
            lessons: [
              {
                id: 'lesson-placeholder',
                programId: 'lesson-1',
                title: 'Урок 1',
                description: 'Описание',
                scenarioIds: ['scenario-missing'],
                prerequisiteLessonIds: [],
                order: 1,
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
            ],
          },
        ],
      };

      const nodes = buildJourneyNodes(
        courseWithUnknownScenario,
        scenarioMap,
        mockCards,
        () => false,
        () => false,
      );

      expect(nodes[0].title).toBe('Сценарий 1');
      expect(nodes[0].description).toBe('');
      expect(nodes[0].cardCount).toBe(0);
    });

    it('should handle empty lesson scenarioIds', () => {
      const courseWithEmptyLesson: CourseWithPrograms = {
        ...baseCourse,
        programs: [
          {
            id: 'lesson-1',
            courseId: 'course-radicals',
            title: 'Урок 1',
            description: 'Описание',
            lessonIds: [],
            order: 1,
            updatedAt: '2026-01-01T00:00:00.000Z',
            lessons: [],
          },
        ],
      };

      const nodes = buildJourneyNodes(
        courseWithEmptyLesson,
        scenarioMap,
        mockCards,
        () => false,
        () => false,
      );

      expect(nodes).toHaveLength(0);
    });
  });
});
