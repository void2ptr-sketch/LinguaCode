/**
 * Smoke test for `/help/feedback` page.
 *
 * @remarks
 * Verifies the route resolves, component renders, and key content appears.
 * Uses `provideApiHttpTesting` for mock HTTP.
 */
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { MatDialogModule } from '@angular/material/dialog';
import { signal } from '@angular/core';
import { AppComponent } from './app.component';
import { routes } from './app.routes';
import { provideApiHttpTesting } from './api/provide-api.http';
import { AuthStore } from '../entities/auth/services/auth.store';
import { LanguageService } from '../entities/language-pair/services/language.service';
import { AvailablePairsService } from '../entities/language-pair/services/available-pairs.service';

// Warm the lazily loaded route chunk before the test runs.
import '../widgets/main-layout/main-layout.component';
import '../pages/help-feedback-page/help-feedback-page.component';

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

describe('HelpFeedbackPage smoke', () => {
  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [AppComponent, MatDialogModule],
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
      ],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should render the help/feedback page', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    const router = TestBed.inject(Router);

    await router.navigate(['help', 'feedback']);
    fixture.detectChanges();

    await settle(fixture);
    fixture.detectChanges();
    await settle(fixture);
    fixture.detectChanges();

    // ── Assertions: page header and history ──
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Обратная связь');
    expect(text).toContain('Расскажите о проблеме или предложите улучшение');
    expect(text).toContain('Оставить обращение');

    // The form must not be rendered inline — it lives in the dialog.
    expect(text).not.toContain('Тип проблемы');

    expect(text).toContain('Мои обращения');
    expect(text).toContain('Всего:');
    expect(text).toContain('Новый');
    expect(text).toContain('На рассмотрении');
    expect(text).toContain('Разрешён');

    // ── Assertions: the form opens by button in a dialog ──
    const actionButton = [...fixture.nativeElement.querySelectorAll('button')].find(
      (button: HTMLButtonElement) => button.textContent?.includes('Оставить обращение'),
    ) as HTMLButtonElement | undefined;

    expect(actionButton).toBeDefined();
    actionButton?.click();
    fixture.detectChanges();
    await settle(fixture);
    fixture.detectChanges();

    const dialogText = document.querySelector('.cdk-overlay-container')?.textContent ?? '';
    expect(dialogText).toContain('Тип проблемы');
    expect(dialogText).toContain('Серьёзность');
    expect(dialogText).toContain('Экран');
    expect(dialogText).toContain('Описание');

    fixture.destroy();
  }, 10_000);
});
