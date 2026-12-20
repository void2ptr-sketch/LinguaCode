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
  type IpaNonpulmonicRow,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';
import {
  IpaSymbolCardsComponent,
  type IpaSymbolCard,
} from '../ipa-symbol-cards/ipa-symbol-cards.component';

/** Категории непульмонических согласных по способу. */
const categoryOf = (row: IpaNonpulmonicRow): string => {
  const manner = row.manner.toLowerCase();
  if (manner.includes('имплоз') || manner.includes('implosive')) {
    return 'Имплозивы';
  }
  if (manner.includes('кликс') || manner.includes('click')) {
    return 'Кликсы';
  }
  if (manner.includes('эект') || manner.includes('ejective')) {
    return 'Эективы';
  }
  return 'Прочее';
};

/**
 * Непульмонические согласные: имплозивы, кликсы, эективы и прочее.
 */
@Component({
  selector: 'app-ipa-nonpulmonic',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IpaFilterBarComponent, IpaStateBlockComponent, IpaSymbolCardsComponent],
  template: `
    <p class="ipa-hint">
      Эти звуки образуются без потока воздуха из лёгких: имплозивы — втягиванием, кликсы — щелчком,
      эективы — толчком гортани.
    </p>

    <app-ipa-filter-bar
      [query]="query()"
      [count]="filtered().length"
      [total]="state().total"
      placeholder="Поиск среди непульмонических"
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

    .ipa-hint {
      margin: 0;
      font-size: 0.875rem;
      color: var(--mat-sys-on-surface-variant, #49454f);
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
export class IpaNonpulmonicComponent implements OnInit {
  readonly store = inject(IpaDictionaryStore);
  readonly state = this.store.nonpulmonic;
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

  /** Группы карточек по категориям. */
  readonly groups = computed(() => {
    const order = ['Имплозивы', 'Кликсы', 'Эективы', 'Прочее'];
    const map = new Map<string, IpaSymbolCard[]>();
    for (const row of this.filtered()) {
      const label = categoryOf(row);
      const card: IpaSymbolCard = {
        symbol: row.ipa,
        meta: [row.manner, row.place, row.voicing].filter(Boolean).join(' · '),
        notes: row.phoneticNotes,
      };
      const list = map.get(label);
      if (list) {
        list.push(card);
      } else {
        map.set(label, [card]);
      }
    }
    return order
      .filter((label) => map.has(label))
      .map((label) => ({ label, items: map.get(label) ?? [] }));
  });

  ngOnInit(): void {
    void this.store.loadNonpulmonic();
  }

  /** Перезагрузка ресурса. */
  reload(): void {
    void this.store.loadNonpulmonic(true);
  }

  /** Открывает панель символа. */
  selectSymbol(symbol: string): void {
    this.store.selectSymbol(symbol);
  }
}
