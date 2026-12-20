import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';

import {
  IpaFilterBarComponent,
  IpaStateBlockComponent,
  matchesIpaQuery,
  type IpaOtherSymbolRow,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';
import {
  IpaSymbolCardsComponent,
  type IpaSymbolCard,
} from '../ipa-symbol-cards/ipa-symbol-cards.component';

/** Группирует прочие знаки по способу, затем по месту, затем «Без признака». */
const groupOf = (row: IpaOtherSymbolRow): string => row.manner || row.place || 'Без признака';

/**
 * Прочие знаки IPA: карточки с группировкой по способу/месту.
 */
@Component({
  selector: 'app-ipa-other-symbols',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IpaFilterBarComponent, IpaStateBlockComponent, IpaSymbolCardsComponent],
  template: `
    <app-ipa-filter-bar
      [query]="query()"
      [count]="filtered().length"
      [total]="state().total"
      placeholder="Поиск среди прочих знаков"
      (queryChange)="query.set($event)"
      (resetRequested)="query.set('')"
    />

    @if (state().status === 'error') {
      <app-ipa-state-block status="error" [error]="state().error" (retry)="reload()" />
    } @else if (state().status === 'loading' || state().status === 'idle') {
      <app-ipa-state-block status="loading" />
    } @else if (!filtered().length) {
      <app-ipa-state-block status="empty" (resetRequested)="query.set('')" />
    } @else {
      @for (group of groups(); track group.label) {
        <section class="ipa-group">
          <h2 class="ipa-group__title">{{ group.label }}</h2>
          <app-ipa-symbol-cards
            [items]="group.items"
            [selected]="selected()"
            (symbolSelected)="selectSymbol($event)"
          />
        </section>
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .ipa-group__title {
      margin: 0 0 0.5rem;
      font-size: 0.875rem;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }
  `,
})
export class IpaOtherSymbolsComponent implements OnInit {
  readonly store = inject(IpaDictionaryStore);
  readonly state = this.store.otherSymbols;
  readonly selected = this.store.selectedSymbol;
  readonly query = signal('');

  readonly filtered = computed(() => {
    const query = this.query();
    return this.state().items.filter((row) =>
      matchesIpaQuery(
        [row.ipa, row.xsampa, row.manner, row.place, row.voicing, row.phoneticNotes].join(' '),
        query,
      ),
    );
  });

  /** Группы карточек. */
  readonly groups = computed(() => {
    const map = new Map<string, IpaSymbolCard[]>();
    for (const row of this.filtered()) {
      const label = groupOf(row);
      const card: IpaSymbolCard = {
        symbol: row.ipa,
        meta: [row.manner, row.place, row.voicing].filter(Boolean).join(' · ') || 'Без признака',
        notes: row.phoneticNotes,
      };
      const list = map.get(label);
      if (list) {
        list.push(card);
      } else {
        map.set(label, [card]);
      }
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, items]) => ({ label, items }));
  });

  ngOnInit(): void {
    void this.store.loadOtherSymbols();
  }

  /** Перезагрузка ресурса. */
  reload(): void {
    void this.store.loadOtherSymbols(true);
  }

  /** Открывает панель символа. */
  selectSymbol(symbol: string): void {
    this.store.selectSymbol(symbol);
  }
}
