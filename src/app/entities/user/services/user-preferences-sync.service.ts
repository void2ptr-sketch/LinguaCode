import { Injectable, computed, inject, signal } from '@angular/core';

import type { UserPreferences } from '../../../shared/api/generated/models';
import { AppLoggerService } from '../../../shared/logger/app-logger.service';
import { UserPreferencesApiService } from '../api/user-preferences-api.service';

/** Ключ localStorage для локального сохранения выбранного курса. */
const SELECTED_COURSE_STORAGE_KEY = 'lingua-code.selectedCourseId';

/**
 * Читает выбранный курс из localStorage.
 *
 * @returns ID курса или `null`, если значения нет/оно пустое.
 */
function readPersistedSelectedCourseId(): string | null {
  try {
    const raw = localStorage.getItem(SELECTED_COURSE_STORAGE_KEY);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Сервис синхронизации пользовательских предпочтений с бэкендом.
 *
 * @remarks
 * При инициализации загружает `UserPreferences` из `GET /api/v1/users/me/preferences`
 * и выставляет `selectedCourseId` как derived signal.
 * Выбор курса сохраняется через PUT на тот же эндпоинт.
 *
 * Выбранный курс дополнительно сохраняется в localStorage. Это делает выбор
 * переживающим перезагрузку приложения и доступным синхронно, даже если
 * бэкенд недоступен (или ID курса не числовой).
 */
@Injectable({ providedIn: 'root' })
export class UserPreferencesSyncService {
  private readonly prefsApi = inject(UserPreferencesApiService);
  private readonly logger = inject(AppLoggerService);

  private readonly backendPrefs = signal<UserPreferences | null>(null);

  /** Локально сохранённый выбранный курс (синхронно доступен после перезагрузки). */
  private readonly persistedSelectedCourseIdState = signal<string | null>(
    readPersistedSelectedCourseId(),
  );

  /** Флаг загрузки предпочтений с бэкенда. */
  readonly loading = signal(false);

  /** ID выбранного курса (или `null`, если курс не выбран). */
  readonly selectedCourseId = computed(() => {
    const raw = this.backendPrefs()?.selectedCourseId;
    return raw != null ? String(raw) : null;
  });

  /**
   * Локально сохранённый выбранный курс.
   *
   * @remarks
   * Источник истины для навигации между страницами: не зависит от того,
   * успел ли загрузиться бэкенд, и не сбрасывается fallback-курсом дашборда.
   */
  readonly persistedSelectedCourseId = this.persistedSelectedCourseIdState.asReadonly();

  constructor() {
    this.loadPreferences();
  }

  /**
   * Загружает предпочтения пользователя с бэкенда.
   *
   * @remarks
   * Ошибки логируются — сервис корректно декомпозируется в локальный режим,
   * когда API недоступен.
   */
  async loadPreferences(): Promise<void> {
    this.loading.set(true);
    try {
      const prefs = await this.prefsApi.load();
      this.backendPrefs.set(prefs);

      // Бэкенд — более свежий источник (например, выбор на другом устройстве).
      // Зеркалируем его в localStorage, чтобы значение было доступно синхронно
      // при следующей перезагрузке приложения.
      if (prefs?.selectedCourseId != null) {
        this.persistSelectedCourseLocally(String(prefs.selectedCourseId));
      }
    } catch {
      this.logger.error('[UserPreferencesSync] Failed to load preferences');
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Сохраняет выбранный курс локально и на бэкенд.
   *
   * @param courseId — ID курса (строка). Локально сохраняется всегда;
   * на бэкенд — только если ID числовой.
   */
  async saveSelectedCourse(courseId: string): Promise<void> {
    const normalized = courseId.trim();
    if (!normalized) {
      return;
    }

    // Локальное сохранение не зависит от доступности бэкенда и формата ID.
    this.persistSelectedCourseLocally(normalized);

    const numericId = Number(normalized);
    if (isNaN(numericId)) {
      return;
    }

    try {
      const current = this.backendPrefs() ?? {};
      const updated: UserPreferences = { ...current, selectedCourseId: numericId };
      await this.prefsApi.save(updated);
      this.backendPrefs.set(updated);
    } catch {
      this.logger.error('[UserPreferencesSync] Failed to save selectedCourseId');
    }
  }

  /**
   * Сохраняет выбранный курс в сигнал и localStorage.
   *
   * @param courseId — нормализованный ID курса.
   */
  private persistSelectedCourseLocally(courseId: string): void {
    if (this.persistedSelectedCourseIdState() === courseId) {
      return;
    }

    this.persistedSelectedCourseIdState.set(courseId);
    try {
      localStorage.setItem(SELECTED_COURSE_STORAGE_KEY, courseId);
    } catch {
      // localStorage может быть недоступен (приватный режим/квота) — не критично.
    }
  }
}
