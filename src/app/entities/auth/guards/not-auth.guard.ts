import { CanMatchFn, Router } from '@angular/router';
import { AuthStore } from '../services/auth.store';
import { LastVisitedUrlService } from '../services/last-visited-url.service';
import { inject } from '@angular/core';

/**
 * Redirects authenticated users away from `/login` to their last visited URL.
 *
 * @remarks
 * Если сохранённого URL нет, используется `/journey`.
 */
export const notAuthGuard: CanMatchFn = () => {
  const authStore = inject(AuthStore);
  const router = inject(Router);
  const lastVisitedUrl = inject(LastVisitedUrlService);

  if (authStore.isAuthenticated()) {
    const target = lastVisitedUrl.resolveForUser(authStore.user()?.id ?? null) ?? '/journey';
    void router.navigateByUrl(target);
    return false;
  }

  return true;
};
