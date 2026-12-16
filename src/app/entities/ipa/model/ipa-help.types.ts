import { InjectionToken } from '@angular/core';

/**
 * Контроллер поясняющего слоя.
 *
 * @remarks
 * `entities/ipa/ui` не может импортировать `features/ipa-dictionary`, поэтому
 * инлайн-термин открывает пояснение через этот токен. Реализацию
 * предоставляет shell раздела (`IpaHelpStore`).
 */
export type IpaHelpController = {
  /** Открыть пояснение термина по id. */
  open(termId: string): void;
};

/** Токен контроллера пояснений; `null` — пояснения не подключены. */
export const IPA_HELP_CONTROLLER = new InjectionToken<IpaHelpController | null>(
  'IPA_HELP_CONTROLLER',
  { factory: () => null },
);
