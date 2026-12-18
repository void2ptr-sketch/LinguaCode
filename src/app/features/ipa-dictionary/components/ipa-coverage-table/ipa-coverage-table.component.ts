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
import { MatCheckboxModule } from '@angular/material/checkbox';

import {
  IpaFilterBarComponent,
  IpaStateBlockComponent,
  matchesIpaQuery,
  type IpaCoverageRow,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';

/**
 * Диагностика: покрытие глифов инвентаря.
 *
 * @remarks
 * Сортировка по возрастанию `usedTimes`; фильтр «Только неиспользуемые»
 * оставляет глифы с нулевым покрытием.
 */
@Component({
  selector: 'app-ipa-coverage-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    MatButtonModule,
    MatCheckboxModule,
    IpaFilterBarComponent,
    IpaStateBlockComponent,
  ],
  template: `
    <app-ipa-filter-bar
      [query]="query()"
      [count]="filtered().length"
      [total]="state().total"
      placeholder="Поиск по глифу или классу"
      (queryChange)="query.set($event)"
      (resetRequested)="reset()"
    />

    <div class="ipa-toolbar">
      <mat-checkbox [checked]="onlyUnused()" (change)="onlyUnused.set($event.checked)">
        Только неиспользуемые
      </mat-checkbox>
      <span class="ipa-toolbar__summary">
        Используется {{ usedCount() }} из {{ state().items.length }} глифов
      </span>
    </div>

    @if (state().status === 'error') {
      <app-ipa-state-block status="error" [error]="state().error" (retry)="reload()" />
    } @else if (state().status === 'loading' || state().status === 'idle') {
      <app-ipa-state-block status="loading" />
    } @else if (!filtered().length) {
      <app-ipa-state-block status="empty" (resetRequested)="reset()" />
    } @else {
      <table class="ipa-table">
        <caption>
          Покрытие глифов инвентаря
        </caption>
        <thead>
          <tr>
            <th scope="col">Глиф</th>
            <th scope="col">Класс</th>
            <th scope="col">Использований</th>
          </tr>
        </thead>
        <tbody>
          @for (row of filtered(); track row.glyph) {
            <tr>
              <td class="ipa-coverage__glyph">
                {{ row.glyph || '—' }}
                @if (row.glyph) {
                  <a
                    class="ipa-coverage__link"
                    [routerLink]="'/dictionary/ipa/inventory'"
                    [queryParams]="{ q: row.glyph }"
                  >
                    Открыть в инвентаре
                  </a>
                }
              </td>
              <td>{{ row.letterClass || '—' }}</td>
              <td>
                @if (row.usedTimes > 0) {
                  {{ row.usedTimes }}
                } @else {
                  <span class="ipa-coverage__unused">0 · не используется</span>
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    /*
     * Единая сетка таблицы: у th и td одинаковые паддинги и выравнивание.
     * Без этих правил браузер центрирует th и прижимает td влево — шапка
     * визуально «разъезжается» с данными колонок.
     */
    .ipa-table {
      width: 100%;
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

    .ipa-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1rem;
    }

    .ipa-toolbar__summary {
      font-size: 0.8125rem;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-coverage__glyph {
      font-family: 'Charis SIL', 'Gentium Plus', 'Noto Sans', serif;
      font-size: 1.25rem;
    }

    /* Действие стоит в одной строке с глифом, а не под ним. */
    .ipa-coverage__link {
      display: inline-block;
      margin-left: 0.375rem;
      font-family: inherit;
      font-size: 0.75rem;
      color: var(--mat-sys-primary, #6750a4);
      text-decoration: none;
      vertical-align: baseline;
    }

    .ipa-coverage__link:hover {
      text-decoration: underline;
    }

    .ipa-coverage__unused {
      color: var(--mat-sys-error, #b3261e);
    }
  `,
})
export class IpaCoverageTableComponent implements OnInit {
  readonly store = inject(IpaDictionaryStore);
  readonly state = this.store.coverage;

  readonly query = signal('');
  readonly onlyUnused = signal(false);

  /** Отфильтрованные и отсортированные строки. */
  readonly filtered = computed<IpaCoverageRow[]>(() => {
    const query = this.query();
    return this.state()
      .items.filter(
        (row) =>
          (!this.onlyUnused() || row.usedTimes === 0) &&
          matchesIpaQuery([row.glyph, row.letterClass].join(' '), query),
      )
      .sort((a, b) => a.usedTimes - b.usedTimes || a.glyph.localeCompare(b.glyph));
  });

  /** Сколько глифов реально используется. */
  readonly usedCount = computed(() => this.state().items.filter((row) => row.usedTimes > 0).length);

  ngOnInit(): void {
    void this.store.loadCoverage();
  }

  /** Сбрасывает фильтры. */
  reset(): void {
    this.query.set('');
    this.onlyUnused.set(false);
  }

  /** Перезагрузка ресурса. */
  reload(): void {
    void this.store.loadCoverage(true);
  }
}
