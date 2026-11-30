import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

import { AuthStore } from './auth.store';

/** Префикс ключей localStorage для последнего посещённого URL. */
export const LAST_VISITED_URL_STORAGE_PREFIX = 'lingua-code.last-visited-url';

/** Ключ для URL, на который пытался попасть анонимный пользователь. */
export const PENDING_RETURN_URL_STORAGE_KEY = `${LAST_VISITED_URL_STORAGE_PREFIX}.pending`;

/** Пути, которые не сохраняются как точка возврата. */
const IGNORED_URL_PATHS: readonly string[] = ['/login', '/auth'];

/**
 * Хранит последний посещённый пользователем внутренний URL.
 *
 * @remarks
 * - Авторизованный пользователь: `lingua-code.last-visited-url.<userId>`.
 * - Анонимный переход (deep link или истёкшая сессия): `...pending`.
 * - При логине `pending` имеет приоритет и поглощается.
 * - Внешние URL и auth-страницы не запоминаются.
 */
@Injectable({ providedIn: 'root' })
export class LastVisitedUrlService {
  private readonly router = inject(Router);
  private readonly authStore = inject(AuthStore);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => this.remember(event.urlAfterRedirects));
  }

  /**
   * Запоминает внутренний URL.
   *
   * @param url — URL для сохранения. Для авторизованного пользователя
   *   пишется в его персональный ключ, для анонимного — в `pending`.
   */
  remember(url: string): void {
    const normalized = normalizeInternalUrl(url);
    if (!normalized) {
      return;
    }

    const userId = this.authStore.user()?.id;
    this.write(userId ? this.userStorageKey(userId) : PENDING_RETURN_URL_STORAGE_KEY, normalized);
  }

  /**
   * Возвращает сохранённый URL без удаления.
   *
   * @param userId — ID текущего пользователя; `null` — только `pending`.
   */
  resolveForUser(userId: string | null): string | null {
    const pending = this.read(PENDING_RETURN_URL_STORAGE_KEY);
    if (pending) {
      return pending;
    }
    return userId ? this.read(this.userStorageKey(userId)) : null;
  }

  /**
   * Возвращает сохранённый URL и очищает его.
   *
   * @param userId — ID текущего пользователя; `null` — только `pending`.
   */
  consumeForUser(userId: string | null): string | null {
    const url = this.resolveForUser(userId);
    if (!url) {
      return null;
    }

    this.remove(PENDING_RETURN_URL_STORAGE_KEY);
    if (userId) {
      this.remove(this.userStorageKey(userId));
    }
    return url;
  }

  /** Удаляет URL, сохранённый для анонимного перехода. */
  clearPending(): void {
    this.remove(PENDING_RETURN_URL_STORAGE_KEY);
  }

  private userStorageKey(userId: string): string {
    return `${LAST_VISITED_URL_STORAGE_PREFIX}.${userId}`;
  }

  private get storage(): Storage | null {
    if (!isPlatformBrowser(this.platformId)) {
      return null;
    }
    try {
      return localStorage;
    } catch {
      return null;
    }
  }

  private read(key: string): string | null {
    const storage = this.storage;
    if (!storage) {
      return null;
    }

    let raw: string | null;
    try {
      raw = storage.getItem(key);
    } catch {
      return null;
    }

    const normalized = normalizeInternalUrl(raw);
    if (raw && !normalized) {
      this.remove(key);
    }
    return normalized;
  }

  private write(key: string, url: string): void {
    const storage = this.storage;
    if (!storage) {
      return;
    }
    try {
      storage.setItem(key, url);
    } catch {
      // localStorage может быть недоступен (quota, private mode) — молча пропускаем.
    }
  }

  private remove(key: string): void {
    const storage = this.storage;
    if (!storage) {
      return;
    }
    try {
      storage.removeItem(key);
    } catch {
      // ignore
    }
  }
}

/**
 * Проверяет, что URL является внутренним и не ведёт на auth-страницу.
 *
 * @param url — значение из localStorage или Router.
 * @returns Нормализованный URL либо `null`, если сохранять его нельзя.
 */
function normalizeInternalUrl(url: string | null | undefined): string | null {
  if (!url || !url.startsWith('/') || url.startsWith('//')) {
    return null;
  }

  const path = url.split(/[?#]/)[0];
  if (IGNORED_URL_PATHS.some((ignored) => path === ignored || path.startsWith(`${ignored}/`))) {
    return null;
  }

  return url;
}
