import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { AppComponent } from './app.component';
import { routes } from './app.routes';
import { provideApiHttpTesting } from './api/provide-api.http';
import { ContentSeedRepository } from '../entities/content-seed/content-seed.repository';
import { CourseSearchService } from '../entities/course/search/course-search.service';
import { ScenarioSearchService } from '../entities/scenario/search/scenario-search.service';
import { CardSelectService } from '../features/card-select/services/card-select.service';
import { AuthStore } from '../entities/auth/services/auth.store';
import { UserPreferencesSyncService } from '../entities/user/services/user-preferences-sync.service';
import {
  seedTestContentCache,
  getTestDemoCourseWithLessons,
} from '../entities/content-seed/content-seed.test-utils';

// Warm the lazily loaded route chunk before the test runs.
import '../pages/card-select/card-select-page/card-select-page.component';
import '../features/card-select/services/card-select.store';
import '../features/card-select/services/card-select-flow.service';
import '../features/card-select/services/card-select.service';
import '../features/card-select/components/learning-zone/learning-zone.component';
import '../features/card-select/components/course-picker-section/course-picker-section.component';
import '../features/card-select/components/lesson-picker-section/lesson-picker-section.component';
import '../features/card-select/components/scenario-picker-section/scenario-picker-section.component';
import '../features/card-select/components/practice-stepper/practice-stepper.component';
import '../features/card-select/components/practice-session-bar/practice-session-bar.component';

/** Upper bound for a single `whenStable()` wait (see {@link settle}). */
const STABLE_TIMEOUT_MS = 3000;

/** Explicit timeout for route-render tests (complex async flow with seed loading). */
const ROUTE_TEST_TIMEOUT_MS = 20_000;

/**
 * Flushes pending Angular work without ever hanging.
 */
async function settle(
  fixture: import('@angular/core/testing').ComponentFixture<unknown>,
  timeoutMs = STABLE_TIMEOUT_MS,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs);
  });

  try {
    await Promise.race([fixture.whenStable(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

describe('Card select smoke', () => {
  beforeEach(async () => {
    localStorage.clear();
    seedTestContentCache();

    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter(routes),
        provideNoopAnimations(),
        provideApiHttpTesting(),
        provideHttpClientTesting(),
        {
          provide: AuthStore,
          useValue: {
            isAuthenticated: () => true,
            user: () => ({ id: 'mock', displayName: 'Test User', email: '', roles: [] }),
            logout: () => Promise.resolve(),
          },
        },
        {
          provide: UserPreferencesSyncService,
          useValue: {
            selectedCourseId: () => null,
            loadPreferences: () => Promise.resolve(),
            saveSelectedCourse: () => Promise.resolve(),
          },
        },
      ],
    }).compileComponents();

    // Clear IndexedDB snapshot so seed loads cleanly
    const seedRepo = TestBed.inject(ContentSeedRepository);
    await seedRepo.resetForTests();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it(
    'should load scenario cards and render the first question',
    async () => {
      const fixture = TestBed.createComponent(AppComponent);
      const router = TestBed.inject(Router);
      const httpMock = TestBed.inject(HttpTestingController);
      const courseSearchService = TestBed.inject(CourseSearchService);
      const scenarioSearchService = TestBed.inject(ScenarioSearchService);
      const cardSelectService = TestBed.inject(CardSelectService);

      // Derive the real lesson id from the seeded demo course so the deep link
      // selects an existing lesson (the course is mocked below regardless of id).
      const demoCourse = getTestDemoCourseWithLessons();
      const lessonId = demoCourse.programs[0]?.lessons?.[0]?.id ?? '';

      // Mock resolveCourseId to return numeric ID for demo-course
      vi.spyOn(courseSearchService, 'resolveCourseId').mockResolvedValue('1');
      // Mock getById to return demo course
      vi.spyOn(courseSearchService, 'getById').mockResolvedValue(demoCourse as never);
      // Mock getByIdOrNull to return demo course
      vi.spyOn(courseSearchService, 'getByIdOrNull').mockResolvedValue(demoCourse as never);

      // Mock scenario search — return a scenario with cards
      vi.spyOn(scenarioSearchService, 'getById').mockResolvedValue({
        id: 'demo-scenario',
        title: 'Демо-сценарий',
        description: '3 карточки для начала обучения (ru→en): выбор ответа.',
        authorId: 'system',
        cardSource: { mode: 'fixed' as const, cardIds: ['select-1', 'select-2', 'select-3'] },
        published: true,
        updatedAt: '2026-01-01T00:00:00.000Z',
        languagePair: { known: 'ru' as const, learning: 'en' as const },
      } as never);

      // Mock CardSelectService.loadScenario to return demo cards
      vi.spyOn(cardSelectService, 'loadScenario').mockResolvedValue({
        scenarioId: 'demo-scenario',
        scenarioTitle: 'Демо-сценарий',
        scenarioSourceLabel: 'demo',
        cardIds: ['select-1', 'select-2', 'select-3'],
        missingCardIds: [],
      } as never);

      // Mock loadPageByIds — the store calls this internally via loadPage(0).
      // Cards are fetched from the API in production, so provide fixtures here
      // instead of relying on the seed cache.
      const demoSelectCard = (id: string) => ({
        id,
        kind: 'select' as const,
        title: 'Приветствие',
        appearance: { theme: 'azure-blue' as const, fontSize: 'md' as const },
        direction: 'known-to-learning' as const,
        promptKnown: 'Как сказать «Привет» по-английски?',
        optionsLearning: ['Hello', 'Goodbye', 'Thanks', 'Please'],
        optionsKnown: ['Привет', 'Пока', 'Спасибо', 'Пожалуйста'],
        correctIndex: 0,
      });
      vi.spyOn(cardSelectService, 'loadPageByIds').mockImplementation(async (ids) =>
        ids.map((id) => demoSelectCard(id) as never),
      );

      await router.navigate(['cards', 'select'], {
        queryParams: {
          courseId: 'demo-course',
          lessonId,
          scenarioId: 'demo-scenario',
          tab: 'learning',
        },
      });
      fixture.detectChanges();

      // Flush any pending HTTP requests (seed loading, etc.)
      for (const request of httpMock.match(() => true)) {
        request.flush({});
      }

      await settle(fixture);
      fixture.detectChanges();
      await settle(fixture);
      fixture.detectChanges();

      // ── Assertions ──
      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain('Практика');
      expect(text).toContain('Демо-сценарий');
      // Текст карточки может отличаться, проверяем наличие ключевых слов
      expect(text).toMatch(/Как сказать.*по-английски/i);
      expect(text).toContain('Hello');

      httpMock.verify();
      fixture.destroy();
    },
    ROUTE_TEST_TIMEOUT_MS,
  );
});
