import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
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
 * сортировкой по доле well-formed и полосами прогресса.
 */
@Component({
  selector: 'app-ipa-check-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IpaStateBlockComponent, IpaTableShellComponent, IpaTermComponent],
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
              <tr>
                <td>
                  @if (row.langBcp47) {
                    <a
                      class="ipa-table__link"
                      [routerLink]="'/dictionary/ipa/tools/check'"
                      [queryParams]="{ lang: row.langBcp47 }"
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
                      <span class="ipa-progress__bar" [style.width.%]="row.wellFormedPct"></span>
                    </div>
                    <span class="ipa-progress-cell__value">{{ round(row.wellFormedPct) }}%</span>
                  </div>
                </td>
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
  `,
})
export class IpaCheckSummaryComponent implements OnInit {
  readonly store = inject(IpaDictionaryStore);
  readonly state = this.store.checkSummary;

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
    void this.store.loadCheckSummary();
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
