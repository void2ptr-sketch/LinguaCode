import { HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, switchMap } from 'rxjs';

import { isApiRequest } from '../../../shared/api/api-url';
import { AuthTokenStorage } from '../../../entities/auth/services/auth-token.storage';
import { AuthStore } from '../../../entities/auth/services/auth.store';
import { isAccessTokenExpired } from '../../../entities/auth/model/auth-state';
import type { AuthTokens } from '../../../entities/auth/model/auth.types';

export { AUTH_TOKEN_STORAGE_KEY } from '../../../entities/auth/services/auth-token.storage';

/** Clones the request with a Bearer token attached. */
const withBearer = (req: HttpRequest<unknown>, token: string) =>
  req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });

/**
 * HTTP-интерсептор, добавляющий Bearer-токен к API-запросам.
 *
 * @remarks
 * Читает access-токен через `AuthTokenStorage` (sessionStorage) и добавляет его
 * как заголовок `Authorization`. Не-API запросы проходят без изменений.
 *
 * Если access-токен уже истёк, запрос **не** отправляется с просроченным JWT:
 * вместо этого выполняется single-flight refresh через `AuthStore`, после чего
 * запрос повторяется с новым токеном. Это устраняет поток запросов, которые
 * бэкенд отклоняет с `JWT expired`.
 *
 * Auth-эндпоинты (`/auth/*`) обрабатываются отдельно: к ним токен не
 * прикрепляется и refresh не запускается (иначе `POST /auth/refresh`
 * рекурсивно вызвал бы сам себя).
 *
 * @param req - Исходящий HTTP-запрос.
 * @param next - Следующий интерсептор в цепочке.
 * @returns Клонированный запрос с заголовком Authorization (если токен есть).
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiRequest(req.url)) {
    return next(req);
  }

  // Auth endpoints must never carry the access token and must never trigger a
  // refresh — `POST /auth/refresh` would otherwise recurse into itself.
  if (req.url.includes('/auth/')) {
    return next(req);
  }

  const tokenStorage = inject(AuthTokenStorage);
  const tokens = tokenStorage.read();

  // TEMP DEBUG
  console.warn('[authInterceptor]', req.method, req.url, {
    hasTokens: !!tokens,
    hasAccess: !!tokens?.accessToken,
    hasRefresh: !!tokens?.refreshToken,
    expired: tokens ? isAccessTokenExpired(tokens) : null,
  });

  if (!tokens?.accessToken) {
    return next(req);
  }

  if (!isAccessTokenExpired(tokens)) {
    return next(withBearer(req, tokens.accessToken));
  }

  // The access token is already expired — never let the backend see it.
  if (!tokens.refreshToken) {
    tokenStorage.clear();
    return next(req);
  }

  const authStore = inject(AuthStore);
  return from(authStore.refreshSession()).pipe(
    switchMap(() => {
      const fresh: AuthTokens | null = tokenStorage.read();
      // Refresh may legitimately fail (or return an already-expired token):
      // send the request without Authorization instead of a stale JWT.
      if (!fresh?.accessToken || isAccessTokenExpired(fresh)) {
        return next(req);
      }
      return next(withBearer(req, fresh.accessToken));
    }),
  );
};
