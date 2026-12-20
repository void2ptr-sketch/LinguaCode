import {
  ApplicationConfig,
  ErrorHandler,
  Injector,
  inject,
  provideAppInitializer,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideServiceWorker } from '@angular/service-worker';
import { provideApiHttp } from './api/provide-api.http';
import { SyncQueueBootstrap } from './sync/sync-queue.bootstrap';
import { ContentSeedRepository } from '../entities/content-seed/content-seed.repository';
import { AuthStore } from '../entities/auth/services/auth.store';
import { LastVisitedUrlService } from '../entities/auth/services/last-visited-url.service';
import { FeedbackStore } from '../entities/feedback/models/feedback.store';
import { CatalogService } from '../entities/card/api/catalog.service';
import { AppSettingsService } from '../shared/api/app-settings.service';
import { LanguageService } from '../entities/language-pair/lib';
import { migrateUserContentOverlayIfNeeded } from '../entities/user/overlay/user-content-overlay.migration';
import { migrateLegacySeedIdsIfNeeded } from '../entities/content-seed/legacy-seed-id-migration';
import { repairUserContentOverlayIfNeeded } from '../entities/user/overlay/user-content-overlay.repair';
import { AppErrorHandler } from './errors/app-error-handler';
import { environment } from '../../environments/environment';

import { routes } from './app.routes';
import { ExportRegistry } from '../shared/export/core/export-registry';
import { registerPdfFormat } from '../shared/export/formats/pdf/pdf-registration';
import { registerJsonFormat } from '../shared/export/formats/json/json-adapter';
import { initExportRegistry } from '../shared/export/services/export.service';
import { CourseAdapter } from '../entities/course/export/export.adapter';
import { ProgramAdapter } from '../entities/program/export/export.adapter';
import { LessonAdapter } from '../entities/lesson/export/export.adapter';
import { ScenarioAdapter } from '../entities/scenario/export/export.adapter';
import { CardAdapter } from '../entities/card/export/export.adapter';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    { provide: ErrorHandler, useClass: AppErrorHandler },
    provideRouter(routes),
    provideAnimationsAsync(),
    provideApiHttp(),
    provideServiceWorker('ngsw-worker.js', { enabled: environment.production }),
    provideAppInitializer(async () => {
      // `inject()` работает только синхронно в контексте инъекции.
      // Захватываем Injector до первого `await`, иначе последующие
      // вызовы `inject()` после асинхронной операции падают с NG0203.
      const injector = inject(Injector);

      // Content seed loading — awaited so buildNodes() sees populated cache
      // Failure doesn't prevent app startup (best-effort content)
      await injector
        .get(ContentSeedRepository)
        .preload()
        .catch(() => {
          // Silently ignore — content seed is best-effort, not required for app functionality
        });
      migrateUserContentOverlayIfNeeded();
      migrateLegacySeedIdsIfNeeded();
      repairUserContentOverlayIfNeeded();
      injector.get(SyncQueueBootstrap);

      // Инициализация реестра экспорта (entity + format адаптеры)
      const exportRegistry = new ExportRegistry();
      // Entity adapters
      exportRegistry.registerEntity(CourseAdapter);
      exportRegistry.registerEntity(ProgramAdapter);
      exportRegistry.registerEntity(LessonAdapter);
      exportRegistry.registerEntity(ScenarioAdapter);
      exportRegistry.registerEntity(CardAdapter);
      // Format adapters
      registerPdfFormat(exportRegistry);
      registerJsonFormat(exportRegistry);
      initExportRegistry(exportRegistry);
      if (environment.authEnabled) {
        await injector.get(AuthStore).restoreSession();
      }
      // Трекинг навигации: запоминает последний посещённый URL для возврата после login.
      injector.get(LastVisitedUrlService);
      // Load languages (non-blocking — UI handles loading state).
      // Only for authenticated users (or when auth is disabled): the backend
      // returns 403 for unauthenticated /languages requests, and `LanguageService`
      // swallows errors while marking the cache as loaded — leaving it empty.
      if (!environment.authEnabled || injector.get(AuthStore).isAuthenticated()) {
        injector.get(LanguageService).load();
        // Catalog metadata (card kinds, difficulty levels, content languages)
        // powers editor and catalog selects. Load it in the background once the
        // user is authenticated; repeated `ensureLoaded()` calls are no-ops.
        void injector.get(CatalogService).ensureLoaded();
        // App settings (validation rules, pagination, sync, Chinese display)
        // loaded in the background; repeated `ensureLoaded()` calls are no-ops.
        void injector.get(AppSettingsService).ensureLoaded();
      }
      // Feedback reference data (types, statuses, severities) — needed by
      // the feedback widget on every learning page.
      injector.get(FeedbackStore).loadReferences();
    }),
  ],
};
