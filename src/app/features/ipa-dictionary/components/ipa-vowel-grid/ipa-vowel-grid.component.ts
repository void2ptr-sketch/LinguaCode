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
import {
  IpaSymbolCardsComponent,
  type IpaSymbolCard,
} from '../ipa-symbol-cards/ipa-symbol-cards.component';

/**
 * Гласные IPA: сетка с поиском и фильтрами подъёма/ряда/огубленности.
 *
 * @remarks
 * Фильтры синхронизированы с query params (`q`, `height`, `backness`,
 * `roundedness`). На mobile таблица заменяется карточками.
 */
@Component({
  selector: 'app-ipa-vowel-grid',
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
      placeholder="Поиск: символ, подъём, ряд"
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
      <app-ipa-table-shell caption="Сетка гласных IPA">
        <table class="ipa-table">
          <caption>
            Гласные IPA: сетка
          </caption>
          <thead>
            <tr>
              <th scope="col">Символ</th>
              @if (mode() === 'pro') {
                <th scope="col">Номер</th>
                <th scope="col">X-SAMPA</th>
              }
              <th scope="col">Подъём</th>
              <th scope="col">Ряд</th>
              <th scope="col">Огубленность</th>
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
                <td>{{ row.height || '—' }}</td>
                <td>{{ row.backness || '—' }}</td>
                <td>{{ row.roundedness || '—' }}</td>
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
     * Длинные «Заметки» раньше растягивали одну колонку и сжимали остальные.
     * Держим остальные колонки по содержимому (nowrap), а заметки переносим
     * внутри ограниченной по ширине ячейки. Если места всё равно не хватает,
     * таблица уходит в горизонтальный скролл внутри app-ipa-table-shell.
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
export class IpaVowelGridComponent implements OnInit {
  readonly store = inject(IpaDictionaryStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly state = this.store.vowelGrid;
  readonly selected = this.store.selectedSymbol;
  readonly mode = this.store.mode;

  readonly query = signal('');
  readonly height = signal<readonly string[]>([]);
  readonly backness = signal<readonly string[]>([]);
  readonly roundedness = signal<readonly string[]>([]);

  /** Отфильтрованные строки. */
  readonly filtered = computed(() => {
    const query = this.query();
    return this.state().items.filter(
      (row) =>
        matchesIpaFilter(row.height, this.height()) &&
        matchesIpaFilter(row.backness, this.backness()) &&
        matchesIpaFilter(row.roundedness, this.roundedness()) &&
        matchesIpaQuery(
          [row.ipa, row.xsampa, row.height, row.backness, row.roundedness, row.phoneticNotes].join(
            ' ',
          ),
          query,
        ),
    );
  });

  /** Активные фильтры-чипы. */
  readonly chips = computed(() => [...this.height(), ...this.backness(), ...this.roundedness()]);

  /** Группы фильтров с доступными значениями. */
  readonly filterGroups = computed(() => {
    const items = this.state().items;
    return [
      {
        key: 'height' as const,
        label: 'Подъём',
        options: uniqueIpaValues(items, (row) => row.height),
        selected: this.height,
      },
      {
        key: 'backness' as const,
        label: 'Ряд',
        options: uniqueIpaValues(items, (row) => row.backness),
        selected: this.backness,
      },
      {
        key: 'roundedness' as const,
        label: 'Огубленность',
        options: uniqueIpaValues(items, (row) => row.roundedness),
        selected: this.roundedness,
      },
    ];
  });

  /** Карточки для mobile. */
  readonly mobileCards = computed<readonly IpaSymbolCard[]>(() =>
    this.filtered().map((row) => ({
      symbol: row.ipa,
      meta: [row.height, row.backness, row.roundedness].filter(Boolean).join(' · '),
      notes: row.phoneticNotes,
    })),
  );

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    this.query.set(readIpaStringParam(params, 'q'));
    this.height.set(readIpaListParam(params, 'height'));
    this.backness.set(readIpaListParam(params, 'backness'));
    this.roundedness.set(readIpaListParam(params, 'roundedness'));

    effect(() => {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {
          q: this.query() || null,
          height: this.height().length ? this.height() : null,
          backness: this.backness().length ? this.backness() : null,
          roundedness: this.roundedness().length ? this.roundedness() : null,
        },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }

  ngOnInit(): void {
    void this.store.loadVowelGrid();
  }

  /** Переключает значение фильтра. */
  toggle(key: 'height' | 'backness' | 'roundedness', value: string): void {
    const target =
      key === 'height' ? this.height : key === 'backness' ? this.backness : this.roundedness;
    target.set(toggleIpaValue(target(), value));
  }

  /** Сбрасывает поиск и фильтры. */
  reset(): void {
    this.query.set('');
    this.height.set([]);
    this.backness.set([]);
    this.roundedness.set([]);
  }

  /** Перезагружает ресурс. */
  reload(): void {
    void this.store.loadVowelGrid(true);
  }

  /** Открывает панель символа. */
  selectSymbol(symbol: string): void {
    this.store.selectSymbol(symbol);
  }

  /** Переход к настенной таблице с выбранным символом. */
  showInPivot(symbol: string): void {
    void this.router.navigate(['/dictionary/ipa/vowels/pivot'], {
      queryParams: { symbol },
    });
  }
}
