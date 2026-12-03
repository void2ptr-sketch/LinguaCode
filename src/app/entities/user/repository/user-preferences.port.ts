import type {
  UserPreferences,
  UserPreferencesUpdateRequest,
} from '../../../shared/api/generated/models';

/**
 * Порт для операций с пользовательскими предпочтениями.
 *
 * @remarks
 * Абстракция над бэкенд-API `/api/v1/users/me/preferences`.
 * Позволяет подменять источник данных (бэкенд, mock, localStorage) без изменения бизнес-логики.
 */
export type UserPreferencesPort = {
  /** Загрузить предпочтения пользователя с бэкенда. */
  load(): Promise<UserPreferences | null>;

  /** Полностью заменить предпочтения пользователя. */
  save(prefs: UserPreferences): Promise<void>;

  /**
   * Частично обновить предпочтения пользователя.
   *
   * @remarks
   * Использует `PATCH /users/me/preferences`, чтобы не затирать остальные
   * предпочтения, не переданные в запросе.
   */
  patch(update: UserPreferencesUpdateRequest): Promise<void>;

  /** Сбросить предпочтения к значениям по умолчанию. */
  reset(): Promise<void>;
};
