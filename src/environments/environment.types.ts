export type Environment = {
  production: boolean;
  apiUrl: string;
  /** Версия API, добавляется к базовому URL: `/api/v1/...`. */
  apiVersion: string;
  fixturesUrl: string;
  appName: string;
  useCardsApiMock: boolean;
  useScenariosApiMock: boolean;
  useCoursesApiMock: boolean;
  useProgramsApiMock: boolean;
  /** Включает mock для lessons API. */
  useLessonsApiMock: boolean;
  /** Включает mock для SCORM-экспорта курсов. */
  useScormMock: boolean;
  /** Включает mock для language-pairs API. */
  useLanguagePairsApiMock: boolean;
  /** Включает mock для auth API (login/refresh/logout). */
  useAuthApiMock: boolean;
  /** Включает mock для reference settings API. */
  useReferenceSettingsApiMock: boolean;
  /** Включает mock для feedback API. */
  useFeedbackApiMock: boolean;
  /** Включает реальный auth-поток (токен/refresh). */
  authEnabled: boolean;
  /**
   * Включает загрузку штриховых моделей иероглифов через backend API
   * (`/api/v1/hanzi/glyph/**`) вместо статики `/assets/hanzi/**`.
   *
   * @remarks
   * `false` — статический режим (fallback, поведение по умолчанию);
   * `true` — API-режим с батч-загрузкой и immutable-кэшем по `?v={checksum}`.
   */
  useHanziApi: boolean;
  /**
   * Включает словарную подсистему Hanzi (`/dictionary`).
   *
   * @remarks
   * `true` — маршруты и пункт меню словаря доступны;
   * `false` — словарь скрыт до готовности датасета (по умолчанию в prod).
   */
  useHanziDictionary: boolean;
  /**
   * Включает раздел IPA-словаря (`/dictionary/ipa`).
   *
   * @remarks
   * `true` — маршруты и пункт меню IPA доступны;
   * `false` — раздел не матчится (например, до smoke-проверки backend).
   */
  useIpaDictionary: boolean;
};
