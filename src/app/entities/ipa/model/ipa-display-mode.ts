/**
 * Режим отображения IPA-словаря.
 *
 * @remarks
 * `simple` — пояснения простыми словами, скрыты технические поля;
 * `pro` — полные термины IPA, номера, X-SAMPA и диагностика.
 */
export type IpaDisplayMode = 'simple' | 'pro';

/** Ключ хранения выбранного режима. */
export const IPA_MODE_STORAGE_KEY = 'lingua-code.ipa.mode';

/** Ключ флага пройденного onboarding. */
export const IPA_ONBOARDING_STORAGE_KEY = 'lingua-code.ipa.onboarding-seen';

/** Режим по умолчанию для нового пользователя — простой. */
export const DEFAULT_IPA_DISPLAY_MODE: IpaDisplayMode = 'simple';

/** Читает режим из `localStorage` с безопасным fallback. */
export const readIpaDisplayMode = (): IpaDisplayMode => {
  try {
    const stored = localStorage.getItem(IPA_MODE_STORAGE_KEY);
    return stored === 'pro' || stored === 'simple' ? stored : DEFAULT_IPA_DISPLAY_MODE;
  } catch {
    return DEFAULT_IPA_DISPLAY_MODE;
  }
};

/** Сохраняет режим в `localStorage` (ошибки приватного режима игнорируются). */
export const writeIpaDisplayMode = (mode: IpaDisplayMode): void => {
  try {
    localStorage.setItem(IPA_MODE_STORAGE_KEY, mode);
  } catch {
    // Приватный режим/квота — режим просто не сохраняется.
  }
};
