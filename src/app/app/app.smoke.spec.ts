import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { signal, computed } from '@angular/core';
import { AppComponent } from './app.component';
import { routes } from './app.routes';
import { provideApiHttpTesting } from './api/provide-api.http';
import { AuthStore } from '../entities/auth/services/auth.store';
import { LanguageService } from '../entities/language-pair/services/language.service';
import { AvailablePairsService } from '../entities/language-pair/services/available-pairs.service';
import { UserApiService } from '../entities/user/api/user-api.service';
import { UserPreferencesApiService } from '../entities/user/api/user-preferences-api.service';

// Warm the lazily loaded route chunks before the tests run.
//
// Every route in `routes` is declared with `loadComponent`, so the router
// resolves a dynamic `import()` of the page module graph *inside the test
// body*. On a loaded CI worker that cold transform/import can exceed the
// default 5 s test timeout and fail the smoke test even though the page
// renders fine. Importing the same modules here (identical resolved module
// ids) moves that work into the spec's module-loading phase, so the router's
// `import()` hits the module registry cache immediately.
import '../widgets/main-layout/main-layout.component';
import '../pages/home/home-page/home-page.component';
import '../pages/user/user-page/user-page.component';

/** Upper bound for a single `whenStable()` wait (see {@link settle}). */
const STABLE_TIMEOUT_MS = 2000;

/** Upper bound for a single `router.navigate()` wait (see {@link navigate}). */
const NAVIGATION_TIMEOUT_MS = 10_000;

/** Explicit timeout for route-render tests (cold chunk loading on CI is slower than 5 s). */
const ROUTE_TEST_TIMEOUT_MS = 20_000;

/**
 * Flushes pending Angular work without ever hanging.
 *
 * @param fixture - Fixture whose stability should be awaited.
 * @param timeoutMs - Maximum time to wait for the app to become stable.
 *
 * @remarks
 * `fixture.whenStable()` resolves only once Angular has no pending tasks. A
 * pending task leaked by an unrelated test can therefore keep it unresolved
 * forever, which used to surface as `Test timed out in 5000ms`. The smoke
 * assertions below only depend on the already-rendered DOM, so a bounded wait
 * is enough: it gives async work a chance to settle and then moves on.
 */
async function settle(
  fixture: ComponentFixture<unknown>,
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

/**
 * Navigates to `url` with a bounded wait and then lets the app settle.
 *
 * @param fixture - Fixture rendering the router outlet.
 * @param router - Application router.
 * @param url - Target URL passed to `router.navigate`.
 * @param timeoutMs - Maximum time to wait for the navigation to complete.
 *
 * @remarks
 * `router.navigate()` resolves only after the lazily loaded route chunk has
 * been imported and the route has been activated. On a cold CI worker that
 * `import()` can occasionally stall (or a leaked pending task can keep the
 * router busy), which used to surface as `Test timed out in 20000ms` because
 * the await was unbounded. Racing it against a timeout guarantees that the
 * test fails with a descriptive error instead of consuming its whole budget,
 * and the subsequent `settle()` gives the rendered DOM a chance to flush.
 */
async function navigate(
  fixture: ComponentFixture<unknown>,
  router: Router,
  url: string,
  timeoutMs = NAVIGATION_TIMEOUT_MS,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), timeoutMs);
  });

  try {
    const result = await Promise.race([router.navigate([url]), timeout]);
    if (result === 'timeout') {
      throw new Error(`Navigation to "${url}" did not complete within ${timeoutMs}ms`);
    }
  } finally {
    clearTimeout(timer);
  }

  await settle(fixture);
}

/**
 * Answers every still-open HTTP request with an error.
 *
 * @remarks
 * Route pages issue background requests on init (for example the home page
 * pulls `/data/content-manifest.json`). Under `provideHttpClientTesting()`
 * such a request stays open forever unless a test responds to it, and an open
 * request keeps the Angular zone unstable — which is exactly what made
 * `whenStable()` hang. Failing the requests is safe: the callers treat it as
 * best-effort and fall back to empty content.
 */
function flushPendingRequests(): void {
  const httpMock = TestBed.inject(HttpTestingController);

  for (const request of httpMock.match(() => true)) {
    request.flush('{}', { status: 404, statusText: 'Not Found' });
  }
}

/**
 * Navigates to `url`, renders the route and drains leftover HTTP work.
 *
 * @param fixture - Fixture rendering the router outlet.
 * @param router - Application router.
 * @param url - Target URL passed to `router.navigate`.
 */
async function renderRoute(
  fixture: ComponentFixture<unknown>,
  router: Router,
  url: string,
): Promise<void> {
  await navigate(fixture, router, url);
  fixture.detectChanges();
  flushPendingRequests();
  await settle(fixture);
  fixture.detectChanges();
  flushPendingRequests();
}

describe('App smoke', () => {
  beforeEach(async () => {
    // `UserStore` reads persisted state on creation — start from a clean slate.
    localStorage.clear();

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
          provide: MatDialog,
          useValue: {
            open: () => ({
              afterClosed: () => of(true as boolean),
              afterOpened: of(),
              backdropClick: of(),
              close: () => void 0,
            }),
          },
        },
        {
          provide: LanguageService,
          useValue: {
            languages: signal([]),
            loading: signal(false),
            loaded: signal(true),
            load: () => Promise.resolve(),
            getCodes: () => [],
            getLabels: () => ({}),
            findByCode: () => undefined,
            isValid: () => false,
          },
        },
        {
          provide: AvailablePairsService,
          useValue: {
            pairs: signal([]),
            loading: signal(false),
            loaded: signal(true),
            visiblePairs: computed(() => []),
            load: () => Promise.resolve(),
            invalidate: () => void 0,
          },
        },
        // The `/user` page tree (notifications tab + profile drafts) performs
        // real HTTP calls on init. With `provideHttpClientTesting()` those
        // requests never complete unless a test flushes them, which keeps the
        // Angular zone permanently unstable and makes `whenStable()` hang.
        // Stub the API layer so the page resolves immediately.
        {
          provide: UserPreferencesApiService,
          useValue: {
            load: () => Promise.resolve(null),
            save: () => Promise.resolve(),
            patch: () => Promise.resolve(),
            reset: () => Promise.resolve(),
          },
        },
        {
          provide: UserApiService,
          useValue: {
            getMe: () => Promise.resolve(null),
            updateMe: () => Promise.resolve(null),
            patchUserPreferences: () => Promise.resolve(),
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it(
    'should render home route',
    async () => {
      const fixture = TestBed.createComponent(AppComponent);
      const router = TestBed.inject(Router);

      await renderRoute(fixture, router, 'home');

      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain('Привет');
      expect(text).toContain('Обучение');

      fixture.destroy();
    },
    ROUTE_TEST_TIMEOUT_MS,
  );

  it(
    'should render user profile route',
    async () => {
      const fixture = TestBed.createComponent(AppComponent);
      const router = TestBed.inject(Router);

      await renderRoute(fixture, router, 'user');

      expect(fixture.nativeElement.textContent).toContain('Профиль пользователя');

      fixture.destroy();
    },
    ROUTE_TEST_TIMEOUT_MS,
  );

  it(
    'should redirect unknown routes to home',
    async () => {
      const fixture = TestBed.createComponent(AppComponent);
      const router = TestBed.inject(Router);

      await renderRoute(fixture, router, 'unknown-route');

      expect(router.url).toBe('/home');
      expect(fixture.nativeElement.textContent).toContain('Привет');

      fixture.destroy();
    },
    ROUTE_TEST_TIMEOUT_MS,
  );
});
