import { Routes } from '@angular/router';
import { authGuard, authorGuard, adminGuard, notAuthGuard } from '../entities/auth';
import { environment } from '../../environments/environment';

/** Флаг словаря Hanzi: при выключенном датасете маршруты не матчатся. */
const hanziDictionaryEnabled = (): boolean => environment.useHanziDictionary;

/** Флаг IPA-словаря: при выключенном разделе маршруты не матчатся. */
const ipaDictionaryEnabled = (): boolean => environment.useIpaDictionary;

/**
 * Корневые маршруты приложения.
 * Все фичи загружаются лениво через `loadComponent` — ни один
 * TypeScript-модуль фичи не попадает в начальный чанк.
 */
export const routes: Routes = [
  // ── Auth (outside layout shell) ─────────────────────────────────
  {
    path: 'login',
    canMatch: [notAuthGuard],
    loadComponent: () =>
      import('../pages/auth/login/login-page.component').then((m) => m.LoginPageComponent),
  },
  {
    path: 'auth/forgot-password',
    loadComponent: () =>
      import('../pages/auth/forgot-password/forgot-password-page.component').then(
        (m) => m.ForgotPasswordPageComponent,
      ),
  },
  {
    path: 'auth/verify-code',
    loadComponent: () =>
      import('../pages/auth/verify-code/verify-code-page.component').then(
        (m) => m.VerifyCodePageComponent,
      ),
  },
  {
    path: 'auth/reset-password',
    loadComponent: () =>
      import('../pages/auth/reset-password/reset-password-page.component').then(
        (m) => m.ResetPasswordPageComponent,
      ),
  },

  // ── Main layout shell ───────────────────────────────────────────
  {
    path: '',
    canMatch: [authGuard],
    loadComponent: () =>
      import('../widgets/main-layout/main-layout.component').then((m) => m.MainLayoutComponent),
    children: [
      { path: '', redirectTo: 'journey', pathMatch: 'full' },

      // ── Home ──────────────────────────────────────────────
      {
        path: 'home',
        loadComponent: () =>
          import('../pages/home/home-page/home-page.component').then((m) => m.HomePageComponent),
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () =>
              import('../features/home/components/home-learning-tab/home-learning-tab.component').then(
                (m) => m.HomeLearningTabComponent,
              ),
          },
          {
            path: 'progress',
            loadComponent: () =>
              import('../features/learning-results/components/learning-progress/learning-progress.component').then(
                (m) => m.LearningProgressComponent,
              ),
          },
          {
            path: 'feedback',
            redirectTo: '/help/feedback',
            pathMatch: 'full',
          },
          { path: '**', redirectTo: '', pathMatch: 'full' },
        ],
      },

      // ── Journey Map ───────────────────────────────────────
      {
        path: 'journey',
        loadComponent: () =>
          import('../pages/journey/journey-page/journey-page.component').then(
            (m) => m.JourneyPageComponent,
          ),
      },

      // ── Card Select ───────────────────────────────────────
      {
        path: 'cards/select',
        loadComponent: () =>
          import('../pages/card-select/card-select-page/card-select-page.component').then(
            (m) => m.CardSelectPageComponent,
          ),
      },

      // ── Course Catalog ────────────────────────────────────
      {
        path: 'courses',
        loadComponent: () =>
          import('../pages/course-catalog/course-catalog-page/course-catalog-page.component').then(
            (m) => m.CourseCatalogPageComponent,
          ),
        children: [
          // ── Course Catalog Tabs (lazy-loaded) ───────────────────────────────────
          {
            path: 'tabs/courses',
            loadComponent: () =>
              import('../features/course-catalog/components/course-list/course-list.component').then(
                (m) => m.CourseCatalogCourseListComponent,
              ),
          },
          {
            path: 'tabs/settings',
            loadComponent: () =>
              import('../features/course-catalog/components/course-settings/course-settings.component').then(
                (m) => m.CourseCatalogSettingsComponent,
              ),
          },
          {
            path: 'tabs/programs',
            loadComponent: () =>
              import('../features/course-catalog/components/program-list/program-list.component').then(
                (m) => m.CourseCatalogProgramsComponent,
              ),
          },
          { path: '**', redirectTo: 'tabs/courses', pathMatch: 'full' },
        ],
      },

      // ── Content Explorer (единый проводник контента) ────────
      // Дерево Course → Program → Lesson → Scenario → Card;
      // редактирование — через существующие билдеры.
      {
        path: 'tools/content',
        loadComponent: () =>
          import('../pages/content-explorer/content-explorer-page/content-explorer-page.component').then(
            (m) => m.ContentExplorerPageComponent,
          ),
        canMatch: [authorGuard],
      },

      // ── Course Builder (removed — merged into Content Explorer) ──
      // Редактирование/экспорт/удаление курсов живут в Проводнике контента.
      { path: 'tools/courses', redirectTo: 'tools/content', pathMatch: 'full' },

      // ── Scenario Builder (removed — merged into Content Explorer) ──
      // CRUD сценариев (привязка к уроку, удаление, каталог) живут в Проводнике контента.
      { path: 'tools/scenario-builder', redirectTo: 'tools/content', pathMatch: 'full' },

      // ── Card Editor ────────────────────────────────────────
      {
        path: 'tools/cards',
        loadComponent: () =>
          import('../pages/card-editor/card-editor-page/card-editor-page.component').then(
            (m) => m.CardEditorPageComponent,
          ),
        canMatch: [authorGuard],
      },
      { path: 'tools/card-editor', redirectTo: '/tools/cards', pathMatch: 'full' },
      { path: 'tools/card-catalog', redirectTo: '/tools/cards', pathMatch: 'full' },

      // ── Language Pairs Registry (author zone) ──────────────
      // Единственное место CRUD глобального реестра `/language-pairs`.
      // Профиль `/user` потребляет реестр read-only.
      {
        path: 'tools/language-pairs',
        loadComponent: () =>
          import('../features/language-registry/components/language-pair-registry/language-pair-registry.component').then(
            (m) => m.LanguagePairRegistryComponent,
          ),
        canMatch: [authorGuard],
      },

      // ── Core Pages ────────────────────────────────────────
      // Порядок важен: более специфичные маршруты — раньше,
      // иначе `/help` совпадёт с `/help/feedback` как префикс.
      {
        path: 'help/feedback',
        loadComponent: () =>
          import('../pages/help-feedback-page/help-feedback-page.component').then(
            (m) => m.HelpFeedbackPageComponent,
          ),
      },
      {
        path: 'help/scenarios',
        loadComponent: () =>
          import('../pages/help-usage-scenarios/help-usage-scenarios-page/help-usage-scenarios-page.component').then(
            (m) => m.HelpUsageScenariosPageComponent,
          ),
      },
      {
        path: 'help',
        loadComponent: () =>
          import('../pages/help/help-page/help-page.component').then((m) => m.HelpPageComponent),
      },
      {
        path: 'user',
        loadComponent: () =>
          import('../pages/user/user-page/user-page.component').then((m) => m.UserPageComponent),
      },
      {
        path: 'settings/languages',
        redirectTo: 'user',
      },

      // ── IPA Dictionary ────────────────────────────────────
      // Вся конфигурация раздела вынесена в ленивый чанк (ipa.routes.ts),
      // чтобы не увеличивать initial bundle. Маршрут объявлен раньше
      // `dictionary`, иначе `**` Hanzi-словаря перехватит путь.
      {
        path: 'dictionary/ipa',
        canMatch: [ipaDictionaryEnabled],
        loadChildren: () => import('./ipa.routes').then((m) => m.IPA_ROUTES),
      },

      // ── Hanzi Dictionary ──────────────────────────────────
      {
        path: 'dictionary',
        canMatch: [hanziDictionaryEnabled],
        loadComponent: () =>
          import('../pages/dictionary/dictionary-shell/dictionary-shell.component').then(
            (m) => m.DictionaryShellComponent,
          ),
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () =>
              import('../pages/dictionary/dictionary-page/dictionary-page.component').then(
                (m) => m.DictionaryPageComponent,
              ),
          },
          {
            path: 'entry/:glyph',
            loadComponent: () =>
              import('../pages/dictionary/hanzi-entry-page/hanzi-entry-page.component').then(
                (m) => m.HanziEntryPageComponent,
              ),
          },
          {
            path: 'lexeme/:id',
            loadComponent: () =>
              import('../pages/dictionary/hanzi-lexeme-page/hanzi-lexeme-page.component').then(
                (m) => m.HanziLexemePageComponent,
              ),
          },
          {
            path: 'phrase',
            loadComponent: () =>
              import('../pages/dictionary/hanzi-phrase-page/hanzi-phrase-page.component').then(
                (m) => m.HanziPhrasePageComponent,
              ),
          },
          {
            path: 'radicals',
            loadComponent: () =>
              import('../pages/dictionary/hanzi-radicals-page/hanzi-radicals-page.component').then(
                (m) => m.HanziRadicalsPageComponent,
              ),
          },
          { path: '**', redirectTo: '', pathMatch: 'full' },
        ],
      },

      // ── Legacy redirects ──────────────────────────────────
      { path: 'language-pairs', redirectTo: 'tools/language-pairs', pathMatch: 'full' },

      // ── Feedback (author + admin) → единая ролевая страница ──
      // `/help/feedback` сам определяет scope по роли. `redirectTo` нельзя
      // совмещать с `canMatch`, поэтому guard стоит на component-less
      // родителе, а редирект — на дочернем маршруте.
      {
        path: 'tools/feedback',
        canMatch: [authorGuard],
        children: [{ path: '', redirectTo: '/help/feedback', pathMatch: 'full' }],
      },
      {
        path: 'admin/feedback',
        canMatch: [adminGuard],
        children: [{ path: '', redirectTo: '/help/feedback', pathMatch: 'full' }],
      },

      // ── Admin ─────────────────────────────────────────────
      // Панель администратора: справочник языков (`/languages`) —
      // единственное место его CRUD (learner-профиль читает read-only).
      {
        path: 'admin',
        loadComponent: () =>
          import('../pages/admin/admin-page/admin-page.component').then(
            (m) => m.AdminPageComponent,
          ),
        canMatch: [adminGuard],
      },

      { path: '**', redirectTo: 'home' },
    ],
  },
];
