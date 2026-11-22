import { ErrorHandler, Injectable, inject } from '@angular/core';
import { AppLoggerService } from '../../shared/logger/app-logger.service';
import { ErrorToastService } from '../../shared/ui/error-toast/error-toast.service';
import { isChunkLoadError, recoverFromChunkLoadError } from '../../shared/utils';

/** Shown when an automatic reload could not fix a stale chunk. */
const CHUNK_LOAD_MESSAGE = 'Приложение было обновлено. Перезагрузите страницу, чтобы продолжить.';

/**
 * Global Angular error handler.
 *
 * @remarks
 * Catches unhandled errors: logs them via `AppLoggerService` and surfaces a
 * user-facing toast via `ErrorToastService`. Kept minimal so that background
 * failures do not crash the UI silently.
 *
 * Failed lazy chunk downloads (stale hashed files after a rebuild/deploy) are
 * handled specially: the page is reloaded once so the browser picks up the
 * fresh entry point, without showing a scary error toast.
 */
@Injectable()
export class AppErrorHandler implements ErrorHandler {
  private readonly logger = inject(AppLoggerService);
  private readonly toast = inject(ErrorToastService);

  handleError(error: unknown): void {
    if (isChunkLoadError(error)) {
      this.handleChunkLoadError(error);
      return;
    }

    this.logger.error('Unhandled error', error);
    this.toast.show(error);
  }

  private handleChunkLoadError(error: unknown): void {
    if (recoverFromChunkLoadError()) {
      this.logger.warn('Stale chunk detected — reloading the application', error);
      return;
    }

    this.logger.error('Failed to load a lazy-loaded chunk', error);
    this.toast.showMessage(CHUNK_LOAD_MESSAGE);
  }
}
