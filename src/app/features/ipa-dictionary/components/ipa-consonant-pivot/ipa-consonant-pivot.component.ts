import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';

import {
  IpaHelpCardComponent,
  IpaStateBlockComponent,
  IpaSymbolComponent,
  IpaTableShellComponent,
  type IpaConsonantPivotRow,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';

type PlaceKey =
  | 'bilabial'
  | 'labiodental'
  | 'dental'
  | 'alveolar'
  | 'postalveolar'
  | 'retroflex'
  | 'palatal'
  | 'velar'
  | 'uvular'
  | 'pharyngeal'
  | 'glottal';

type Voicing = 'Vl' | 'Vd';

type PlaceColumn = {
  readonly key: PlaceKey;
  readonly label: string;
};

const PLACES: readonly PlaceColumn[] = [
  { key: 'bilabial', label: 'Губно-губные' },
  { key: 'labiodental', label: 'Губно-зубные' },
  { key: 'dental', label: 'Зубные' },
  { key: 'alveolar', label: 'Альвеолярные' },
  { key: 'postalveolar', label: 'Постальвеолярные' },
  { key: 'retroflex', label: 'Ретрофлексные' },
  { key: 'palatal', label: 'Палатальные' },
  { key: 'velar', label: 'Велярные' },
  { key: 'uvular', label: 'Увулярные' },
  { key: 'pharyngeal', label: 'Фарингальные' },
  { key: 'glottal', label: 'Глоттальные' },
];

const cellKey = (place: PlaceKey, voicing: Voicing): keyof IpaConsonantPivotRow =>
  `${place}${voicing}` as keyof IpaConsonantPivotRow;

const rowValues = (row: IpaConsonantPivotRow): readonly string[] =>
  PLACES.flatMap((place) => [
    row[cellKey(place.key, 'Vl')] as string,
    row[cellKey(place.key, 'Vd')] as string,
  ]);

/**
 * Согласные IPA: настенная таблица (способ × место × глухой/звонкий).
 */
@Component({
  selector: 'app-ipa-consonant-pivot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatCheckboxModule,
    IpaHelpCardComponent,
    IpaStateBlockComponent,
    IpaSymbolComponent,
    IpaTableShellComponent,
  ],
  template: `
    <app-ipa-help-card title="Как читать таблицу согласных">
      Строки — <strong>способ образования</strong> (как воздух встречает преграду), столбцы —
      <strong>место</strong> во рту. В каждой паре слева <strong>глухой</strong> звук, справа
      <strong>звонкий</strong>. «—» — такого звука в эталонной таблице нет.
    </app-ipa-help-card>

    <div class="ipa-toolbar">
      <mat-checkbox [checked]="onlyFilled()" (change)="onlyFilled.set($event.checked)">
        Только заполненные
      </mat-checkbox>
    </div>

    @if (state().status === 'error') {
      <app-ipa-state-block status="error" [error]="state().error" (retry)="reload()" />
    } @else if (state().status === 'loading' || state().status === 'idle') {
      <app-ipa-state-block status="loading" />
    } @else if (!rows().length) {
      <app-ipa-state-block status="empty" [showReset]="false" />
    } @else {
      <app-ipa-table-shell caption="Настенная таблица согласных IPA">
        <table class="ipa-table ipa-table--consonant">
          <caption>
            Согласные IPA: способ × место
          </caption>
          <thead>
            <tr>
              <th scope="col" rowspan="2" class="ipa-table__sticky-col">Способ</th>
              @for (place of places(); track place.key) {
                <th scope="col" colspan="2">{{ place.label }}</th>
              }
            </tr>
            <tr>
              @for (place of places(); track place.key) {
                <th scope="col">Глух.</th>
                <th scope="col">Звон.</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.manner) {
              <tr>
                <th scope="row" class="ipa-table__sticky-col">{{ row.manner }}</th>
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
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .ipa-toolbar {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
  `,
})
export class IpaConsonantPivotComponent implements OnInit {
  readonly store = inject(IpaDictionaryStore);
  readonly state = this.store.consonantPivot;
  readonly selected = this.store.selectedSymbol;

  /** Показывать только строки с заполненными клетками. */
  readonly onlyFilled = signal(false);

  /** Места, в которых есть хотя бы один символ. */
  readonly places = computed<readonly PlaceColumn[]>(() => {
    const items = this.state().items;
    return PLACES.filter((place) =>
      items.some(
        (row) => Boolean(row[cellKey(place.key, 'Vl')]) || Boolean(row[cellKey(place.key, 'Vd')]),
      ),
    );
  });

  /** Строки таблицы. */
  readonly rows = computed(() => {
    const places = this.places();
    return [...this.state().items]
      .sort((a, b) => a.rowOrder - b.rowOrder)
      .filter((row) => !this.onlyFilled() || rowValues(row).some(Boolean))
      .map((row) => ({
        manner: row.manner || '—',
        cells: places.flatMap((place) =>
          (['Vl', 'Vd'] as const).map((voicing) => ({
            key: `${place.key}${voicing}`,
            value: row[cellKey(place.key, voicing)] as string,
          })),
        ),
      }));
  });

  ngOnInit(): void {
    void this.store.loadConsonantPivot();
  }

  /** Перезагрузка ресурса. */
  reload(): void {
    void this.store.loadConsonantPivot(true);
  }

  /** Открывает панель символа. */
  selectSymbol(symbol: string): void {
    this.store.selectSymbol(symbol);
  }
}
