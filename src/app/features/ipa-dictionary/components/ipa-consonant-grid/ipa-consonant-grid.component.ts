import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';

import {
  IpaFilterBarComponent,
  IpaStateBlockComponent,
  IpaSymbolComponent,
  IpaTableShellComponent,
  matchesIpaFilter,
  matchesIpaQuery,
  uniqueIpaValues,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';
import { readIpaListParam, readIpaStringParam, toggleIpaValue } from '../../utils/ipa-query.utils';
import { IpaSymbolCardsComponent } from '../ipa-symbol-cards/ipa-symbol-cards.component';

/**
 * Согласные IPA: сетка с фильтрами способа, места и звонкости.
 */
@Component({
  selector: 'app-ipa-consonant-grid',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    IpaFilterBarComponent,
    IpaStateBlockComponent,
    IpaSymbolCardsComponent,
    IpaSymbolComponent,
    IpaTableShellComponent,
  ],
  template: `
    <app-ipa-filter-bar
      [query]="query()"
      [chips]="chips()"
      [count]="filtered().length"
      [total]="state().total"
      placeholder="Поиск: символ, способ, место"
      (queryChange)="query.set($event)"
      (resetRequested)="reset()"
    />

    <div class="ipa-filter-groups">
      @for (group of filterGroups(); track group.key) {
        <div class="ipa-filter-group">
          <span class="ipa-filter-group__label">{{ group.label }}</span>
          @for (option of group.options; track option) {
            <button
              type="button"
              class="ipa-filter-chip"
              [class.is-active]="group.selected().includes(option)"
              [attr.aria-pressed]="group.selected().includes(option)"
              (click)="toggle(group.key, option)"
            >
              {{ option }}
            </button>
          }
        </div>
      }
    </div>

    @if (state().status === 'error') {
      <app-ipa-state-block status="error" [error]="state().error" (retry)="reload()" />
    } @else if (state().status === 'loading' || state().status === 'idle') {
      <app-ipa-state-block status="loading" />
    } @else if (!filtered().length) {
      <app-ipa-state-block status="empty" (resetRequested)="reset()" />
    } @else {
      <app-ipa-table-shell caption="Сетка согласных IPA">
        <table class="ipa-table">
          <caption>
            Согласные IPA: сетка
          </caption>
          <thead>
            <tr>
              <th scope="col">Символ</th>
              @if (mode() === 'pro') {
                <th scope="col">Номер</th>
                <th scope="col">X-SAMPA</th>
              }
              <th scope="col">Способ</th>
              <th scope="col">Место</th>
              <th scope="col">Звонкость</th>
              <th scope="col">Заметки</th>
            </tr>
          </thead>
          <tbody>
            @for (row of filtered(); track row.ipa) {
              <tr>
                <td>
                  <app-ipa-symbol
                    [symbol]="row.ipa"
                    [selected]="row.ipa === selected()"
                    (pressed)="selectSymbol($event)"
                  />
                  <button mat-button type="button" class="ipa-link" (click)="showInPivot(row.ipa)">
                    В таблицу
                  </button>
                </td>
                @if (mode() === 'pro') {
                  <td>{{ row.ipaNumber ?? '—' }}</td>
                  <td>{{ row.xsampa || '—' }}</td>
                }
                <td>{{ row.manner || '—' }}</td>
                <td>{{ row.place || '—' }}</td>
                <td>{{ row.voicing || '—' }}</td>
                <td class="ipa-table__notes">{{ row.phoneticNotes || '—' }}</td>
              </tr>
            }
          </tbody>
        </table>
      </app-ipa-table-shell>

      <div class="ipa-mobile-only">
        <app-ipa-symbol-cards
          [items]="mobileCards()"
          [selected]="selected()"
          (symbolSelected)="selectSymbol($event)"
        />
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    /*
     * См. ipa-vowel-grid: длинные заметки не должны сжимать остальные колонки.
     * Остальные ячейки идут по содержимому, заметки переносятся в пределах
     * max-width, а при нехватке места включается горизонтальный скролл обёртки.
     */
    .ipa-table {
      width: 100%;
      min-width: 44rem;
      border-collapse: collapse;
      font-size: 0.9375rem;
    }

    .ipa-table th,
    .ipa-table td {
      padding: 0.5rem 0.75rem;
      border-bottom: 1px solid var(--mat-sys-outline-variant, #cac4d0);
      text-align: left;
      vertical-align: top;
    }

    .ipa-table thead th {
      background: var(--mat-sys-surface-container, #f3edf7);
      font-weight: 500;
      white-space: nowrap;
    }

    .ipa-table tbody td {
      white-space: nowrap;
    }

    .ipa-table__notes {
      min-width: 12rem;
      max-width: 24rem;
      white-space: normal;
      overflow-wrap: anywhere;
      word-break: break-word;
      hyphens: auto;
    }

    .ipa-filter-groups {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem 1.5rem;
    }

    .ipa-filter-group {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.25rem;
    }

    .ipa-filter-group__label {
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-filter-chip {
      padding: 0.125rem 0.625rem;
      border: 1px solid var(--mat-sys-outline-variant, #cac4d0);
      border-radius: 999px;
      background: transparent;
      color: inherit;
      font: inherit;
      font-size: 0.8125rem;
      cursor: pointer;
    }

    .ipa-filter-chip.is-active {
      background: var(--mat-sys-secondary-container, #e8def8);
      border-color: var(--mat-sys-secondary, #625b71);
    }

    .ipa-link {
      font-size: 0.75rem;
    }

    .ipa-mobile-only {
      display: none;
    }

    @media (max-width: 767px) {
      app-ipa-table-shell {
        display: none;
      }

      .ipa-mobile-only {
        display: block;
      }
    }
  `,
})
export class IpaConsonantGridComponent implements OnInit {
  readonly store = inject(IpaDictionaryStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly state = this.store.consonantGrid;
  readonly selected = this.store.selectedSymbol;
  readonly mode = this.store.mode;

  readonly query = signal('');
  readonly manner = signal<readonly string[]>([]);
  readonly place = signal<readonly string[]>([]);
  readonly voicing = signal<readonly string[]>([]);

  /** Отфильтрованные строки. */
  readonly filtered = computed(() => {
    const query = this.query();
    return this.state().items.filter(
      (row) =>
        matchesIpaFilter(row.manner, this.manner()) &&
        matchesIpaFilter(row.place, this.place()) &&
        matchesIpaFilter(row.voicing, this.voicing()) &&
        matchesIpaQuery(
          [row.ipa, row.xsampa, row.manner, row.place, row.voicing, row.phoneticNotes].join(' '),
          query,
        ),
    );
  });

  /** Активные фильтры-чипы. */
  readonly chips = computed(() => [...this.manner(), ...this.place(), ...this.voicing()]);

  /** Группы фильтров. */
  readonly filterGroups = computed(() => {
    const items = this.state().items;
    return [
      {
        key: 'manner' as const,
        label: 'Способ',
        options: uniqueIpaValues(items, (row) => row.manner),
        selected: this.manner,
      },
      {
        key: 'place' as const,
        label: 'Место',
        options: uniqueIpaValues(items, (row) => row.place),
        selected: this.place,
      },
      {
        key: 'voicing' as const,
        label: 'Звонкость',
        options: uniqueIpaValues(items, (row) => row.voicing),
        selected: this.voicing,
      },
    ];
  });

  /** Карточки для mobile. */
  readonly mobileCards = computed(() =>
    this.filtered().map((row) => ({
      symbol: row.ipa,
      meta: [row.manner, row.place, row.voicing].filter(Boolean).join(' · '),
      notes: row.phoneticNotes,
    })),
  );

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    this.query.set(readIpaStringParam(params, 'q'));
    this.manner.set(readIpaListParam(params, 'manner'));
    this.place.set(readIpaListParam(params, 'place'));
    this.voicing.set(readIpaListParam(params, 'voicing'));

    effect(() => {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {
          q: this.query() || null,
          manner: this.manner().length ? this.manner() : null,
          place: this.place().length ? this.place() : null,
          voicing: this.voicing().length ? this.voicing() : null,
        },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }

  ngOnInit(): void {
    void this.store.loadConsonantGrid();
  }

  /** Переключает значение фильтра. */
  toggle(key: 'manner' | 'place' | 'voicing', value: string): void {
    const target = key === 'manner' ? this.manner : key === 'place' ? this.place : this.voicing;
    target.set(toggleIpaValue(target(), value));
  }

  /** Сбрасывает поиск и фильтры. */
  reset(): void {
    this.query.set('');
    this.manner.set([]);
    this.place.set([]);
    this.voicing.set([]);
  }

  /** Перезагрузка ресурса. */
  reload(): void {
    void this.store.loadConsonantGrid(true);
  }

  /** Открывает панель символа. */
  selectSymbol(symbol: string): void {
    this.store.selectSymbol(symbol);
  }

  /** Переход к настенной таблице. */
  showInPivot(symbol: string): void {
    void this.router.navigate(['/dictionary/ipa/consonants/pivot'], {
      queryParams: { symbol },
    });
  }
}
