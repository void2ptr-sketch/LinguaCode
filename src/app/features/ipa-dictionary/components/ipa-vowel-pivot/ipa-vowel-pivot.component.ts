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
};

const VOWEL_COLUMNS: readonly VowelColumn[] = [
  { key: 'frontUnr', label: 'Неогубл.' },
  { key: 'frontRnd', label: 'Огубл.' },
  { key: 'nearfrontUnr', label: 'Неогубл.' },
  { key: 'nearfrontRnd', label: 'Огубл.' },
  { key: 'centralUnr', label: 'Неогубл.' },
  { key: 'centralRnd', label: 'Огубл.' },
  { key: 'nearbackUnr', label: 'Неогубл.' },
  { key: 'nearbackRnd', label: 'Огубл.' },
  { key: 'backUnr', label: 'Неогубл.' },
  { key: 'backRnd', label: 'Огубл.' },
];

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
              <th scope="col" colspan="2">Передний</th>
              <th scope="col" colspan="2">Почти передний</th>
              <th scope="col" colspan="2">Средний</th>
              <th scope="col" colspan="2">Почти задний</th>
              <th scope="col" colspan="2">Задний</th>
            </tr>
            <tr>
              @for (column of columns; track $index) {
                <th scope="col">{{ column.label }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.height) {
              <tr>
                <th scope="row">{{ row.height }}</th>
                @for (cell of row.cells; track cell.key) {
                  <td>
                    @if (cell.value) {
                      <app-ipa-symbol
                        [symbol]="cell.value"
                        [selected]="cell.value === selected()"
                        (pressed)="selectSymbol($event)"
                      />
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

  readonly columns = VOWEL_COLUMNS;

  /** Строки таблицы, отсортированные по `rowOrder`. */
  readonly rows = computed(() =>
    [...this.state().items]
      .sort((a, b) => a.rowOrder - b.rowOrder)
      .map((row) => ({
        height: row.height || '—',
        cells: VOWEL_COLUMNS.map((column) => ({
          key: column.key,
          value: row[column.key],
        })),
      })),
  );

  /** Карточки для mobile из ресурса `vowel/grid`. */
  readonly mobileCards = computed<readonly IpaSymbolCard[]>(() =>
    this.store.vowelGrid().items.map((row) => ({
      symbol: row.ipa,
      meta: [row.height, row.backness, row.roundedness].filter(Boolean).join(' · '),
      notes: row.phoneticNotes,
    })),
  );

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
