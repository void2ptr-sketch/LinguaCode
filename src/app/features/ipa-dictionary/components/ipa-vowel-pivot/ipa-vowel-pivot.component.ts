import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';

import {
  IpaHelpCardComponent,
  IpaStateBlockComponent,
  IpaSymbolComponent,
  IpaTableShellComponent,
  type IpaVowelPivotRow,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';
import {
  IpaSymbolCardsComponent,
  type IpaSymbolCard,
} from '../ipa-symbol-cards/ipa-symbol-cards.component';

type VowelCellKey = Exclude<keyof IpaVowelPivotRow, 'rowOrder' | 'height'>;

type VowelColumn = {
  readonly key: VowelCellKey;
  readonly label: string;
  readonly roundednessHint: string;
};

type BacknessGroup = {
  readonly label: string;
  readonly hint: string;
};

const VOWEL_COLUMNS: readonly VowelColumn[] = [
  { key: 'frontUnr', label: 'Неогубл.', roundednessHint: 'губы не округлены' },
  { key: 'frontRnd', label: 'Огубл.', roundednessHint: 'губы округлены' },
  { key: 'nearfrontUnr', label: 'Неогубл.', roundednessHint: 'губы не округлены' },
  { key: 'nearfrontRnd', label: 'Огубл.', roundednessHint: 'губы округлены' },
  { key: 'centralUnr', label: 'Неогубл.', roundednessHint: 'губы не округлены' },
  { key: 'centralRnd', label: 'Огубл.', roundednessHint: 'губы округлены' },
  { key: 'nearbackUnr', label: 'Неогубл.', roundednessHint: 'губы не округлены' },
  { key: 'nearbackRnd', label: 'Огубл.', roundednessHint: 'губы округлены' },
  { key: 'backUnr', label: 'Неогубл.', roundednessHint: 'губы не округлены' },
  { key: 'backRnd', label: 'Огубл.', roundednessHint: 'губы округлены' },
];

const BACKNESS_GROUPS: readonly BacknessGroup[] = [
  { label: 'Передний', hint: 'язык у зубов' },
  { label: 'Почти передний', hint: 'язык чуть дальше от зубов' },
  { label: 'Средний', hint: 'язык посередине' },
  { label: 'Почти задний', hint: 'язык ближе к горлу' },
  { label: 'Задний', hint: 'язык оттянут назад' },
];

/** Бытовое пояснение к подписи подъёма для простого режима. */
const heightHint = (height: string): string => {
  const value = height.toLowerCase();
  if (value.includes('нижне')) {
    return 'рот широко открыт';
  }
  if (value.includes('почти ниж')) {
    return 'рот почти максимально открыт';
  }
  if (value.includes('нижн')) {
    return 'рот максимально открыт';
  }
  if (value.includes('верхне')) {
    return 'рот приоткрыт';
  }
  if (value.includes('почти верх')) {
    return 'рот почти закрыт';
  }
  if (value.includes('верхн')) {
    return 'рот почти закрыт';
  }
  if (value.includes('средн')) {
    return 'рот полуоткрыт';
  }
  return '';
};

/**
 * Гласные IPA: настенная таблица (подъём × ряд × огубленность).
 *
 * @remarks
 * На mobile таблица заменяется карточками из ресурса `vowel/grid`.
 */
@Component({
  selector: 'app-ipa-vowel-pivot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IpaHelpCardComponent,
    IpaStateBlockComponent,
    IpaSymbolCardsComponent,
    IpaSymbolComponent,
    IpaTableShellComponent,
  ],
  template: `
    <app-ipa-help-card title="Как читать таблицу гласных">
      Строки — <strong>подъём</strong> (насколько высоко язык), столбцы —
      <strong>ряд</strong> (передний у зубов … задний) и <strong>огубленность</strong>. Пустая
      клетка «—» значит, что такого гласного в эталонной таблице нет — это нормально.
      @if (mode() === 'simple') {
        <span class="ipa-table__hint ipa-help-card__extra">
          Под заголовками — пояснения простыми словами; в профессиональном режиме остаются только
          термины и номера символов.
        </span>
      }
    </app-ipa-help-card>

    @if (state().status === 'error') {
      <app-ipa-state-block status="error" [error]="state().error" (retry)="reload()" />
    } @else if (state().status === 'loading' || state().status === 'idle') {
      <app-ipa-state-block status="loading" />
    } @else {
      <app-ipa-table-shell caption="Настенная таблица гласных IPA">
        <table class="ipa-table ipa-table--vowel">
          <caption>
            Гласные IPA: подъём × ряд
          </caption>
          <thead>
            <tr>
              <th scope="col" rowspan="2">Подъём</th>
              @for (group of backnessGroups; track group.label) {
                <th scope="col" colspan="2">
                  {{ group.label }}
                  @if (mode() === 'simple') {
                    <span class="ipa-table__hint">{{ group.hint }}</span>
                  }
                </th>
              }
            </tr>
            <tr>
              @for (column of columns; track $index) {
                <th scope="col">
                  {{ column.label }}
                  @if (mode() === 'simple') {
                    <span class="ipa-table__hint">{{ column.roundednessHint }}</span>
                  }
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.height) {
              <tr>
                <th scope="row">
                  {{ row.height }}
                  @if (mode() === 'simple' && row.hint) {
                    <span class="ipa-table__hint">{{ row.hint }}</span>
                  }
                </th>
                @for (cell of row.cells; track cell.key) {
                  <td>
                    @if (cell.value) {
                      <app-ipa-symbol
                        [symbol]="cell.value"
                        [selected]="cell.value === selected()"
                        (pressed)="selectSymbol($event)"
                      />
                      @if (mode() === 'pro' && cell.number !== null) {
                        <span class="ipa-table__number">№ {{ cell.number }}</span>
                      }
                    } @else {
                      <span class="ipa-table__empty" aria-hidden="true">—</span>
                    }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </app-ipa-table-shell>

      <section class="ipa-mobile-only">
        <h2 class="ipa-section-title">Гласные · карточки</h2>
        <app-ipa-symbol-cards
          [items]="mobileCards()"
          [selected]="selected()"
          (symbolSelected)="selectSymbol($event)"
        />
      </section>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .ipa-table {
      border-collapse: collapse;
    }

    /* Символы и прочерки выравниваем по центру ячейки. */
    .ipa-table td {
      text-align: center;
      vertical-align: middle;
    }

    /* Шапка и первый столбец чуть темнее фона таблицы. */
    .ipa-table thead th,
    .ipa-table tbody th {
      background: var(--mat-sys-surface-container, #f3edf7);
    }

    .ipa-help-card__extra {
      margin-top: 0.25rem;
    }

    .ipa-table__hint {
      display: block;
      font-weight: 400;
      font-size: 0.6875rem;
      line-height: 1.2;
      letter-spacing: 0;
      text-transform: none;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-table__number {
      display: block;
      font-size: 0.6875rem;
      line-height: 1.2;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-section-title {
      margin: 0 0 0.5rem;
      font-size: 0.875rem;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--mat-sys-on-surface-variant, #49454f);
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
export class IpaVowelPivotComponent implements OnInit {
  readonly store = inject(IpaDictionaryStore);
  readonly state = this.store.vowelPivot;
  readonly selected = this.store.selectedSymbol;
  readonly mode = this.store.mode;

  readonly columns = VOWEL_COLUMNS;
  readonly backnessGroups = BACKNESS_GROUPS;

  /** Строки таблицы, отсортированные по `rowOrder`. */
  readonly rows = computed(() => {
    const pro = this.mode() === 'pro';
    const numbers = new Map(
      this.store.vowelGrid().items.map((row) => [row.ipa, row.ipaNumber] as const),
    );
    return [...this.state().items]
      .sort((a, b) => a.rowOrder - b.rowOrder)
      .map((row) => ({
        height: row.height || '—',
        hint: heightHint(row.height),
        cells: VOWEL_COLUMNS.map((column) => {
          const value = row[column.key];
          return {
            key: column.key,
            value,
            number: pro && value ? (numbers.get(value) ?? null) : null,
          };
        }),
      }));
  });

  /** Карточки для mobile из ресурса `vowel/grid`. */
  readonly mobileCards = computed<readonly IpaSymbolCard[]>(() => {
    const pro = this.mode() === 'pro';
    return this.store.vowelGrid().items.map((row) => ({
      symbol: row.ipa,
      meta: [
        row.height,
        row.backness,
        row.roundedness,
        pro && row.ipaNumber !== null ? `№ ${row.ipaNumber}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
      notes: row.phoneticNotes,
    }));
  });

  ngOnInit(): void {
    void this.store.loadVowelPivot();
    void this.store.loadVowelGrid();
  }

  /** Перезагрузка ресурса. */
  reload(): void {
    void this.store.loadVowelPivot(true);
  }

  /** Открывает панель символа. */
  selectSymbol(symbol: string): void {
    this.store.selectSymbol(symbol);
  }
}
