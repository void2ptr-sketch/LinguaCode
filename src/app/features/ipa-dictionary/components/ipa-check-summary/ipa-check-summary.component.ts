import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';

import {
  IpaDetailPanelComponent,
  IpaStateBlockComponent,
  IpaTableShellComponent,
  IpaTermComponent,
  type IpaOrthographyReportRow,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';

/**
 * Диагностика: сводка сверки по языкам.
 *
 * @remarks
 * Агрегаты `total/exact/composite/orphan/wellFormedPct`, таблица языков с
 * сортировкой по доле well-formed и полосами прогресса. Клик по строке
 * открывает правую панель с разбором — как на странице «Сверка».
 */
@Component({
  selector: 'app-ipa-check-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    MatButtonModule,
    IpaDetailPanelComponent,
    IpaStateBlockComponent,
    IpaTableShellComponent,
    IpaTermComponent,
  ],
  template: `
    @if (state().status === 'error') {
      <app-ipa-state-block status="error" [error]="state().error" (retry)="reload()" />
    } @else if (state().status === 'loading' || state().status === 'idle') {
      <app-ipa-state-block status="loading" />
    } @else if (!rows().length) {
      <app-ipa-state-block status="empty" [showReset]="false" />
    } @else {
      <section class="ipa-metrics" aria-label="Агрегаты сверки">
        <article class="ipa-metric">
          <span class="ipa-metric__label">Всего фонем</span>
          <span class="ipa-metric__value">{{ totals().total }}</span>
        </article>
        <article class="ipa-metric">
          <span class="ipa-metric__label">Точных</span>
          <span class="ipa-metric__value">{{ totals().exact }}</span>
        </article>
        <article class="ipa-metric">
          <span class="ipa-metric__label">Составных</span>
          <span class="ipa-metric__value">{{ totals().composite }}</span>
        </article>
        <article class="ipa-metric">
          <span class="ipa-metric__label">Вне инвентаря</span>
          <span class="ipa-metric__value">{{ totals().orphan }}</span>
        </article>
        <article class="ipa-metric ipa-metric--accent">
          <span class="ipa-metric__label">Well-formed</span>
          <span class="ipa-metric__value">{{ totals().wellFormedPct }}%</span>
        </article>
      </section>

      <div class="ipa-tools-layout" [class.ipa-tools-layout--panel]="selected()">
        <div class="ipa-tools-layout__main">
          <app-ipa-table-shell caption="Сводка сверки по языкам">
            <table class="ipa-table">
              <caption>
                Сводка сверки по языкам
              </caption>
              <thead>
                <tr>
                  <th scope="col">Язык</th>
                  <th scope="col" class="ipa-table__num">Всего</th>
                  <th scope="col" class="ipa-table__num">Точных</th>
                  <th scope="col" class="ipa-table__num">Составных</th>
                  <th scope="col" class="ipa-table__num">Вне инвентаря</th>
                  <th scope="col" class="ipa-table__num">
                    <app-ipa-term label="Well-formed" termId="tier" />
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (row of rows(); track row.langBcp47) {
                  <tr
                    class="ipa-table__row"
                    [class.is-selected]="isSelected(row)"
                    tabindex="0"
                    (click)="selectRow(row)"
                    (keydown.enter)="selectRow(row)"
                    (keydown.space)="$event.preventDefault(); selectRow(row)"
                  >
                    <td>
                      @if (row.langBcp47) {
                        <a
                          class="ipa-table__link"
                          [routerLink]="'/dictionary/ipa/tools/check'"
                          [queryParams]="{ lang: row.langBcp47 }"
                          (click)="$event.stopPropagation()"
                        >
                          {{ row.langBcp47 }}
                        </a>
                      } @else {
                        —
                      }
                    </td>
                    <td class="ipa-table__num">{{ row.total }}</td>
                    <td class="ipa-table__num">{{ row.exact }}</td>
                    <td class="ipa-table__num">{{ row.composite }}</td>
                    <td class="ipa-table__num">
                      {{ row.orphan }}
                      @if (row.langBcp47) {
                        <a
                          class="ipa-table__link ipa-table__link--inline"
                          [routerLink]="'/dictionary/ipa/tools/check/orphans'"
                          [queryParams]="{ lang: row.langBcp47 }"
                          (click)="$event.stopPropagation()"
                        >
                          Вне инвентаря
                        </a>
                      }
                    </td>
                    <td class="ipa-table__num">
                      <div class="ipa-progress-cell">
                        <div
                          class="ipa-progress"
                          role="progressbar"
                          [attr.aria-valuemin]="0"
                          [attr.aria-valuemax]="100"
                          [attr.aria-valuenow]="round(row.wellFormedPct)"
                          [attr.aria-label]="'Доля well-formed для ' + row.langBcp47"
                        >
                          <span
                            class="ipa-progress__bar"
                            [style.width.%]="row.wellFormedPct"
                          ></span>
                        </div>
                        <span class="ipa-progress-cell__value"
                          >{{ round(row.wellFormedPct) }}%</span
                        >
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </app-ipa-table-shell>
        </div>

        @if (selected(); as current) {
          <app-ipa-detail-panel
            eyebrow="ЯЗЫК"
            [title]="current.langBcp47 || '—'"
            [subtitle]="'Доля корректных: ' + round(current.wellFormedPct) + '%'"
            ariaLabel="Детали языка"
            (closed)="selectRow(null)"
          >
            <dl class="ipa-detail-list">
              <dt>Всего фонем</dt>
              <dd>{{ current.total }}</dd>
              <dt>Точных</dt>
              <dd>{{ current.exact }}</dd>
              <dt>Составных</dt>
              <dd>{{ current.composite }}</dd>
              <dt>Вне инвентаря</dt>
              <dd>{{ current.orphan }}</dd>
              <dt>Well-formed</dt>
              <dd>{{ round(current.wellFormedPct) }}%</dd>
            </dl>

            <div class="ipa-detail-actions">
              @if (current.langBcp47) {
                <a
                  mat-stroked-button
                  [routerLink]="'/dictionary/ipa/tools/check'"
                  [queryParams]="{ lang: current.langBcp47 }"
                >
                  Открыть сверку
                </a>
                <a
                  mat-button
                  [routerLink]="'/dictionary/ipa/tools/check/orphans'"
                  [queryParams]="{ lang: current.langBcp47 }"
                >
                  Символы вне инвентаря
                </a>
              } @else {
                <p class="ipa-detail-empty">Язык не указан — доступны только агрегаты.</p>
              }
            </div>
          </app-ipa-detail-panel>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .ipa-metrics {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
      gap: 0.5rem;
    }

    .ipa-metric {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding: 0.75rem;
      border: 1px solid var(--mat-sys-outline-variant, #cac4d0);
      border-radius: 0.5rem;
    }

    .ipa-metric--accent {
      background: var(--mat-sys-primary-container, #eaddff);
    }

    .ipa-metric__label {
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-metric__value {
      font-size: 1.5rem;
      font-weight: 600;
    }

    /*
     * Единая сетка таблицы: у th и td одинаковые паддинги и выравнивание,
     * поэтому подписи шапки стоят ровно над своими значениями.
     */
    .ipa-table {
      width: 100%;
      min-width: 40rem;
      border-collapse: collapse;
      font-size: 0.875rem;
    }

    .ipa-table caption {
      padding: 0.75rem;
      text-align: center;
      font-weight: 600;
    }

    .ipa-table th,
    .ipa-table td {
      padding: 0.5rem 0.75rem;
      text-align: left;
      vertical-align: middle;
    }

    .ipa-table thead th {
      background: var(--mat-sys-surface-container, #f3edf7);
      border-bottom: 1px solid var(--mat-sys-outline-variant, #cac4d0);
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--mat-sys-on-surface-variant, #49454f);
      white-space: nowrap;
    }

    .ipa-table tbody tr + tr td {
      border-top: 1px solid var(--mat-sys-outline-variant, #cac4d0);
    }

    /* Клик по строке открывает правую панель с разбором. */
    .ipa-table__row {
      cursor: pointer;
    }

    .ipa-table__row:hover {
      background: var(--mat-sys-surface-container-high, #ece6f0);
    }

    .ipa-table__row.is-selected {
      background: var(--mat-sys-secondary-container, #e8def8);
    }

    .ipa-table__row:focus-visible {
      outline: 2px solid var(--mat-sys-primary, #6750a4);
      outline-offset: -2px;
    }

    /* Числовые столбцы и их заголовки выровнены одинаково — по правому краю. */
    .ipa-table .ipa-table__num {
      text-align: right;
      white-space: nowrap;
    }

    .ipa-table__link {
      color: var(--mat-sys-primary, #6750a4);
      text-decoration: none;
    }

    .ipa-table__link:hover {
      text-decoration: underline;
    }

    /* Действие стоит в одной строке со значением, а не под ним. */
    .ipa-table__link--inline {
      display: inline-block;
      margin-left: 0.375rem;
      font-size: 0.75rem;
      white-space: nowrap;
      vertical-align: baseline;
    }

    .ipa-progress-cell {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .ipa-progress {
      flex: 1;
      min-width: 6rem;
      height: 0.5rem;
      border-radius: 999px;
      background: var(--mat-sys-surface-container-high, #ece6f0);
      overflow: hidden;
    }

    .ipa-progress__bar {
      display: block;
      height: 100%;
      background: var(--mat-sys-primary, #6750a4);
    }

    .ipa-progress-cell__value {
      font-size: 0.8125rem;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-tools-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1rem;
      align-items: start;
    }

    .ipa-tools-layout--panel {
      grid-template-columns: minmax(0, 1fr) 22rem;
    }

    .ipa-tools-layout__main {
      min-width: 0;
    }

    .ipa-detail-list {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 0.25rem 0.75rem;
      margin: 0;
    }

    .ipa-detail-list dt {
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-detail-list dd {
      margin: 0;
    }

    .ipa-detail-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .ipa-detail-empty {
      margin: 0;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    @media (max-width: 1199px) {
      .ipa-tools-layout--panel {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class IpaCheckSummaryComponent implements OnInit {
  readonly store = inject(IpaDictionaryStore);
  readonly state = this.store.checkSummary;

  /** Выбранная строка для правой панели. */
  readonly selected = signal<IpaOrthographyReportRow | null>(null);

  /** Строки, отсортированные по возрастанию well-formed. */
  readonly rows = computed<IpaOrthographyReportRow[]>(() =>
    [...this.state().items].sort((a, b) => a.wellFormedPct - b.wellFormedPct),
  );

  /** Агрегаты по всем языкам. */
  readonly totals = computed(() => {
    const rows = this.state().items;
    const total = rows.reduce((sum, row) => sum + row.total, 0);
    const exact = rows.reduce((sum, row) => sum + row.exact, 0);
    const composite = rows.reduce((sum, row) => sum + row.composite, 0);
    const orphan = rows.reduce((sum, row) => sum + row.orphan, 0);
    const wellFormedPct = total ? Math.round(((exact + composite) / total) * 1000) / 10 : 0;
    return { total, exact, composite, orphan, wellFormedPct };
  });

  ngOnInit(): void {
    // На диагностических страницах детали показывает локальная панель,
    // поэтому глобальная панель символа не должна занимать вторую колонку.
    this.store.clearSymbol();
    void this.store.loadCheckSummary();
  }

  /** Выбирает строку для панели разбора. */
  selectRow(row: IpaOrthographyReportRow | null): void {
    this.selected.set(row);
  }

  /** Проверяет, выбрана ли строка. */
  isSelected(row: IpaOrthographyReportRow): boolean {
    return this.selected()?.langBcp47 === row.langBcp47;
  }

  /** Округляет процент для отображения. */
  round(value: number): number {
    return Math.round(value * 10) / 10;
  }

  /** Перезагрузка ресурса. */
  reload(): void {
    void this.store.loadCheckSummary(true);
  }
}
