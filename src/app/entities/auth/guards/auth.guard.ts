import { CanMatchFn, Router, UrlSegment } from '@angular/router';
import { AuthStore } from '../services/auth.store';
import { LastVisitedUrlService } from '../services/last-visited-url.service';
import { inject } from '@angular/core';

/**
 * Auth guard — redirects unauthenticated users to `/login`.
 *
 * @remarks
 * Перед редиректом запоминает URL, на который шёл пользователь, чтобы
 * после логина вернуть его туда же (deep link или истёкшая сессия).
 */
export const authGuard: CanMatchFn = (_route, segments) => {
  const authStore = inject(AuthStore);
  const router = inject(Router);
  const lastVisitedUrl = inject(LastVisitedUrlService);

  if (authStore.isAuthenticated()) {
    return true;
  }

  const attemptedUrl = router.getCurrentNavigation()?.extractedUrl.toString() ?? buildUrl(segments);
  if (attemptedUrl) {
    lastVisitedUrl.remember(attemptedUrl);
  }

  void router.navigate(['/login']);
  return false;
};

/** Собирает URL из сегментов, если навигация недоступна (например, в тестах). */
function buildUrl(segments: readonly UrlSegment[]): string {
  const path = segments.map((segment) => segment.path).join('/');
  return path ? `/${path}` : '';
}
