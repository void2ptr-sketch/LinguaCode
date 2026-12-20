/**
 * Smoke test for `/tools/feedback` and `/admin/feedback` routes.
 *
 * @remarks
 * Verifies the feedback-panel route resolves, component renders,
 * and key content appears for both author and admin guards.
 */
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { signal, computed } from '@angular/core';
import { AppComponent } from './app.component';
import { routes } from './app.routes';
import { provideApiHttpTesting } from './api/provide-api.http';
import { AuthStore } from '../entities/auth/services/auth.store';
import { LanguageService } from '../entities/language-pair/services/language.service';
import { AvailablePairsService } from '../entities/language-pair/services/available-pairs.service';
import { RoleService } from '../entities/auth/services/role.service';

// Warm the lazily loaded route chunk before the test runs.
import '../widgets/main-layout/main-layout.component';
import '../pages/home/home-page/home-page.component';
import '../widgets/feedback-panel/feedback-panel.component';

/** Upper bound for a single `whenStable()` wait. */
const STABLE_TIMEOUT_MS = 2000;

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

describe('FeedbackPanel smoke', () => {
  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter(routes),
        provideNoopAnimations(),
        provideApiHttpTesting(),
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
        {
          provide: RoleService,
          useValue: {
            roles: signal(['ROLE_AUTHOR', 'ROLE_ADMIN']),
            isAuthor: computed(() => true),
            isAdmin: computed(() => true),
            isUser: computed(() => false),
            canCreateContent: computed(() => true),
            canWriteLanguages: computed(() => true),
            canWritePairs: computed(() => true),
            canManageSystem: computed(() => true),
            hasRole: () => true,
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should redirect tools/feedback to the unified help page (author)', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    const router = TestBed.inject(Router);

    await router.navigate(['tools', 'feedback']);
    fixture.detectChanges();

    await settle(fixture);
    fixture.detectChanges();
    await settle(fixture);
    fixture.detectChanges();

    // ── Assertions ──
    expect(router.url).toBe('/help/feedback');
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Обратная связь');

    fixture.destroy();
  }, 10_000);

  it('should redirect admin/feedback to the unified help page (admin)', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    const router = TestBed.inject(Router);

    await router.navigate(['admin', 'feedback']);
    fixture.detectChanges();

    await settle(fixture);
    fixture.detectChanges();
    await settle(fixture);
    fixture.detectChanges();

    // ── Assertions ──
    expect(router.url).toBe('/help/feedback');
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Обратная связь');

    fixture.destroy();
  }, 10_000);
});
