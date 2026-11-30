import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';

import { isApiRequest } from '../../../shared/api/api-url';
import { isHttpApiError } from '../../../shared/api/api-error.utils';
import { AuthStore } from '../../../entities/auth/services/auth.store';
import { extractJwtExpMs } from '../../../entities/auth/lib/jwt-exp';

/**
 * HTTP-интерсептор обновления сессии.
 *
 * @remarks
 * При ответе 401 или 403 на API-запросе (кроме `/auth/*`) выполняет single-flight refresh
 * через `AuthStore` и повторяет исходный запрос с новым токеном.
 * Если refresh невозможен (нет сессии), неудачен или вернул всё ещё истёкший
 * токен — пробрасывает исходную ошибку без повтора. Последнее важно: повтор с
 * просроченным JWT порождал бы лавину запросов, отклоняемых бэкендом.
 *
 * @param req - Исходящий HTTP-запрос.
 * @param next - Следующий интерсептор в цепочке.
 * @returns Observable с ответом (или повторным запросом после refresh).
 */
export const authRefreshInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiRequest(req.url) || req.url.includes('/auth/')) {
    return next(req);
  }

  const authStore = inject(AuthStore);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (!isHttpApiError(error)) {
        return throwError(() => error);
      }

      const status = error.status;
      // Treat 403 as a potential expired-token signal (backend may return 403
      // instead of 401 when the JWT has expired or the token is invalid).
      if (status !== 401 && status !== 403) {
        return throwError(() => error);
      }

      return from(authStore.refreshSession()).pipe(
        switchMap((refreshed) => {
          if (!refreshed) {
            return throwError(() => error);
          }

          const token = authStore.accessToken();
          if (!token) {
            return throwError(() => error);
          }

          // A "refreshed" token that is already expired means the session
          // cannot be recovered. Retrying would only add more rejected
          // requests, so fail fast with the original error.
          const expMs = extractJwtExpMs(token);
          if (expMs !== null && expMs <= Date.now()) {
            return throwError(() => error);
          }

          return next(
            req.clone({
              setHeaders: { Authorization: `Bearer ${token}` },
            }),
          );
        }),
        catchError(() => throwError(() => error)),
      );
    }),
  );
};
