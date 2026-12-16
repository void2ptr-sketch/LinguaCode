import { Injectable, computed, signal } from '@angular/core';

import { searchIpaTerms, type IpaHelpController, type IpaTerm } from '../../../entities/ipa';

/**
 * Состояние поясняющего слоя: открытый термин и поиск по глоссарию.
 *
 * @remarks
 * Реализует {@link IpaHelpController}; shell предоставляет store по токену
 * `IPA_HELP_CONTROLLER`, чтобы `IpaTermComponent` не зависел от features.
 */
@Injectable({ providedIn: 'root' })
export class IpaHelpStore implements IpaHelpController {
  private readonly glossaryQuery = signal('');

  /** Id открытого термина. */
  readonly activeTermId = signal<string | null>(null);

  /** Поисковый запрос глоссария. */
  readonly query = this.glossaryQuery.asReadonly();

  /** Результаты поиска по глоссарию. */
  readonly results = computed<readonly IpaTerm[]>(() => searchIpaTerms(this.glossaryQuery()));

  /** Открывает пояснение термина. */
  open(termId: string): void {
    this.activeTermId.set(termId);
  }

  /** Закрывает пояснение. */
  close(): void {
    this.activeTermId.set(null);
  }

  /** Меняет поисковый запрос глоссария. */
  setQuery(value: string): void {
    this.glossaryQuery.set(value);
  }
}
