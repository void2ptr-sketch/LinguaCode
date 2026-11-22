import { TestBed } from '@angular/core/testing';
import { AppLoggerService } from '../../shared/logger/app-logger.service';
import { ErrorToastService } from '../../shared/ui/error-toast/error-toast.service';
import { CHUNK_RELOAD_STORAGE_KEY } from '../../shared/utils';
import { AppErrorHandler } from './app-error-handler';

describe('AppErrorHandler', () => {
  let handler: AppErrorHandler;
  let logger: { error: ReturnType<typeof vi.fn>; warn: ReturnType<typeof vi.fn> };
  let toast: { show: ReturnType<typeof vi.fn>; showMessage: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    sessionStorage.clear();

    logger = { error: vi.fn(), warn: vi.fn() };
    toast = { show: vi.fn(), showMessage: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        AppErrorHandler,
        { provide: AppLoggerService, useValue: logger },
        { provide: ErrorToastService, useValue: toast },
      ],
    });

    handler = TestBed.inject(AppErrorHandler);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  it('should log and toast regular unhandled errors', () => {
    const error = new Error('boom');

    handler.handleError(error);

    expect(logger.error).toHaveBeenCalledWith('Unhandled error', error);
    expect(toast.show).toHaveBeenCalledWith(error);
    expect(toast.showMessage).not.toHaveBeenCalled();
  });

  it('should silently reload the page for a stale chunk', () => {
    const reload = vi.fn();
    vi.stubGlobal('window', { location: { reload } });
    const error = new TypeError(
      'Failed to fetch dynamically imported module: http://localhost:4200/chunk-GZD7A5LK.js',
    );

    handler.handleError(error);

    expect(reload).toHaveBeenCalledOnce();
    expect(logger.warn).toHaveBeenCalledWith(
      'Stale chunk detected — reloading the application',
      error,
    );
    expect(logger.error).not.toHaveBeenCalled();
    expect(toast.show).not.toHaveBeenCalled();
    expect(toast.showMessage).not.toHaveBeenCalled();
  });

  it('should show a friendly message when the reload was already attempted', () => {
    sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(Date.now()));
    const error = new TypeError('Failed to fetch dynamically imported module');

    handler.handleError(error);

    expect(logger.error).toHaveBeenCalledWith('Failed to load a lazy-loaded chunk', error);
    expect(toast.showMessage).toHaveBeenCalledWith(
      'Приложение было обновлено. Перезагрузите страницу, чтобы продолжить.',
    );
    expect(toast.show).not.toHaveBeenCalled();
  });
});
