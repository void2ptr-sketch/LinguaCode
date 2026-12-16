import type { Routes } from '@angular/router';

import { authorGuard } from '../entities/auth';

/**
 * Маршруты IPA-словаря.
 *
 * @remarks
 * Вынесены в отдельный файл, чтобы вся конфигурация раздела попадала в
 * лениво загружаемый чанк и не увеличивала initial bundle. Монтируется по
 * пути `dictionary/ipa` в `app.routes.ts`.
 */
export const IPA_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('../pages/dictionary/ipa-shell/ipa-shell.component').then((m) => m.IpaShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'vowels/pivot' },
      {
        path: 'vowels/pivot',
        loadComponent: () =>
          import('../pages/dictionary/ipa-vowel-pivot-page/ipa-vowel-pivot-page.component').then(
            (m) => m.IpaVowelPivotPageComponent,
          ),
      },
      {
        path: 'vowels/grid',
        loadComponent: () =>
          import('../pages/dictionary/ipa-vowel-grid-page/ipa-vowel-grid-page.component').then(
            (m) => m.IpaVowelGridPageComponent,
          ),
      },
      {
        path: 'consonants/pivot',
        loadComponent: () =>
          import('../pages/dictionary/ipa-consonant-pivot-page/ipa-consonant-pivot-page.component').then(
            (m) => m.IpaConsonantPivotPageComponent,
          ),
      },
      {
        path: 'consonants/grid',
        loadComponent: () =>
          import('../pages/dictionary/ipa-consonant-grid-page/ipa-consonant-grid-page.component').then(
            (m) => m.IpaConsonantGridPageComponent,
          ),
      },
      {
        path: 'consonants/other',
        loadComponent: () =>
          import('../pages/dictionary/ipa-other-symbols-page/ipa-other-symbols-page.component').then(
            (m) => m.IpaOtherSymbolsPageComponent,
          ),
      },
      {
        path: 'consonants/nonpulmonic',
        loadComponent: () =>
          import('../pages/dictionary/ipa-nonpulmonic-page/ipa-nonpulmonic-page.component').then(
            (m) => m.IpaNonpulmonicPageComponent,
          ),
      },
      {
        path: 'suprasegmental',
        loadComponent: () =>
          import('../pages/dictionary/ipa-suprasegmental-page/ipa-suprasegmental-page.component').then(
            (m) => m.IpaSuprasegmentalPageComponent,
          ),
      },
      {
        path: 'phonemes',
        loadComponent: () =>
          import('../pages/dictionary/ipa-phonemes-page/ipa-phonemes-page.component').then(
            (m) => m.IpaPhonemesPageComponent,
          ),
      },
      {
        path: 'inventory',
        loadComponent: () =>
          import('../pages/dictionary/ipa-inventory-page/ipa-inventory-page.component').then(
            (m) => m.IpaInventoryPageComponent,
          ),
      },
      {
        path: 'segment',
        loadComponent: () =>
          import('../pages/dictionary/ipa-segment-page/ipa-segment-page.component').then(
            (m) => m.IpaSegmentPageComponent,
          ),
      },
      {
        path: 'tools',
        canMatch: [authorGuard],
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'check' },
          {
            path: 'check',
            loadComponent: () =>
              import('../pages/dictionary/ipa-check-page/ipa-check-page.component').then(
                (m) => m.IpaCheckPageComponent,
              ),
          },
          {
            path: 'check/summary',
            loadComponent: () =>
              import('../pages/dictionary/ipa-check-summary-page/ipa-check-summary-page.component').then(
                (m) => m.IpaCheckSummaryPageComponent,
              ),
          },
          {
            path: 'check/orphans',
            loadComponent: () =>
              import('../pages/dictionary/ipa-orphans-page/ipa-orphans-page.component').then(
                (m) => m.IpaOrphansPageComponent,
              ),
          },
          {
            path: 'check/coverage',
            loadComponent: () =>
              import('../pages/dictionary/ipa-coverage-page/ipa-coverage-page.component').then(
                (m) => m.IpaCoveragePageComponent,
              ),
          },
        ],
      },
      // Без роли автора/администратора защищённый маршрут не матчится, и сюда
      // попадает прямой заход на `/tools/**`: показываем «Нет доступа» без
      // запросов вместо редиректа на `vowels/pivot`.
      {
        path: 'tools',
        children: [
          {
            path: '**',
            loadComponent: () =>
              import('../pages/dictionary/ipa-tools-denied-page/ipa-tools-denied-page.component').then(
                (m) => m.IpaToolsDeniedPageComponent,
              ),
          },
        ],
      },
      { path: '**', redirectTo: 'vowels/pivot' },
    ],
  },
];
