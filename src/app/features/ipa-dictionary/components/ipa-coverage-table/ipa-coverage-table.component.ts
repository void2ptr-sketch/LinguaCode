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
  IpaDetailPanelComponent,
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
 * оставляет глифы с нулевым покрытием. Клик по строке открывает правую
 * панель с разбором — как на странице «Сверка».
 */
@Component({
  selector: 'app-ipa-coverage-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    MatButtonModule,
    MatCheckboxModule,
    IpaDetailPanelComponent,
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
      <div class="ipa-tools-layout" [class.ipa-tools-layout--panel]="selected()">
        <div class="ipa-tools-layout__main">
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
                <tr
                  class="ipa-coverage__row"
                  [class.is-selected]="isSelected(row)"
                  tabindex="0"
                  (click)="selectRow(row)"
                  (keydown.enter)="selectRow(row)"
                  (keydown.space)="$event.preventDefault(); selectRow(row)"
                >
                  <td class="ipa-coverage__glyph">
                    {{ row.glyph || '—' }}
                    @if (row.glyph) {
                      <a
                        class="ipa-coverage__link"
                        [routerLink]="'/dictionary/ipa/inventory'"
                        [queryParams]="{ q: row.glyph }"
                        (click)="$event.stopPropagation()"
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
        </div>

        @if (selected(); as current) {
          <app-ipa-detail-panel
            eyebrow="ГЛИФ"
            [title]="current.glyph || '—'"
            [subtitle]="current.letterClass || 'Класс не указан'"
            ariaLabel="Детали глифа"
            (closed)="selectRow(null)"
          >
            <dl class="ipa-detail-list">
              <dt>Класс</dt>
              <dd>{{ current.letterClass || '—' }}</dd>
              <dt>Использований</dt>
              <dd>
                @if (current.usedTimes > 0) {
                  {{ current.usedTimes }}
                } @else {
                  0 · не используется
                }
              </dd>
            </dl>

            <div class="ipa-detail-actions">
              @if (current.glyph) {
                <a
                  mat-stroked-button
                  [routerLink]="'/dictionary/ipa/inventory'"
                  [queryParams]="{ q: current.glyph }"
                >
                  Открыть в инвентаре
                </a>
                <a
                  mat-button
                  [routerLink]="'/dictionary/ipa/phonemes'"
                  [queryParams]="{ q: current.glyph }"
                >
                  Найти в каталоге фонем
                </a>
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

    /* Клик по строке открывает правую панель с разбором. */
    .ipa-coverage__row {
      cursor: pointer;
    }

    .ipa-coverage__row:hover {
      background: var(--mat-sys-surface-container-high, #ece6f0);
    }

    .ipa-coverage__row.is-selected {
      background: var(--mat-sys-secondary-container, #e8def8);
    }

    .ipa-coverage__row:focus-visible {
      outline: 2px solid var(--mat-sys-primary, #6750a4);
      outline-offset: -2px;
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
      overflow-x: auto;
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

    @media (max-width: 1199px) {
      .ipa-tools-layout--panel {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class IpaCoverageTableComponent implements OnInit {
  readonly store = inject(IpaDictionaryStore);
  readonly state = this.store.coverage;

  readonly query = signal('');
  readonly onlyUnused = signal(false);

  /** Выбранная строка для правой панели. */
  readonly selected = signal<IpaCoverageRow | null>(null);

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
    // Детали строки показывает локальная панель — глобальная панель символа
    // на этой странице не нужна.
    this.store.clearSymbol();
    void this.store.loadCoverage();
  }

  /** Выбирает строку для панели разбора. */
  selectRow(row: IpaCoverageRow | null): void {
    this.selected.set(row);
  }

  /** Проверяет, выбрана ли строка. */
  isSelected(row: IpaCoverageRow): boolean {
    return this.selected()?.glyph === row.glyph;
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
