import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { signal } from '@angular/core';
import { AppComponent } from './app.component';
import { routes } from './app.routes';
import { IPA_ROUTES } from './ipa.routes';
import { provideApiHttpTesting } from './api/provide-api.http';
import { AuthStore } from '../entities/auth/services/auth.store';
import { LanguageService } from '../entities/language-pair/services/language.service';
import { AvailablePairsService } from '../entities/language-pair/services/available-pairs.service';

/** Upper bound for a single `whenStable()` wait. */
const STABLE_TIMEOUT_MS = 2_000;

/** Upper bound for a single `router.navigate()` wait. */
const NAVIGATION_TIMEOUT_MS = 10_000;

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

function flushPendingRequests(): void {
  const httpMock = TestBed.inject(HttpTestingController);

  for (const request of httpMock.match(() => true)) {
    request.flush('{}', { status: 404, statusText: 'Not Found' });
  }
}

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

describe('IPA routes smoke', () => {
  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([...routes, ...IPA_ROUTES]),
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
            visiblePairs: signal([]),
            load: () => Promise.resolve(),
            invalidate: () => void 0,
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it(
    'should render IPA dictionary shell at /dictionary/ipa',
    async () => {
      const fixture = TestBed.createComponent(AppComponent);
      const router = TestBed.inject(Router);

      await renderRoute(fixture, router, 'dictionary/ipa');

      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain('IPA');

      fixture.destroy();
    },
    NAVIGATION_TIMEOUT_MS,
  );

  it(
    'should redirect unknown IPA child to vowels/pivot',
    async () => {
      const fixture = TestBed.createComponent(AppComponent);
      const router = TestBed.inject(Router);

      await renderRoute(fixture, router, 'dictionary/ipa/unknown-path');

      expect(router.url).toMatch(/^\/dictionary\/ipa\/vowels\/pivot/);

      fixture.destroy();
    },
    NAVIGATION_TIMEOUT_MS,
  );
});
