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
import { MatIconModule } from '@angular/material/icon';

import {
  IpaDetailPanelComponent,
  IpaFilterBarComponent,
  IpaStateBlockComponent,
  IpaTableShellComponent,
  IpaTermComponent,
  matchesIpaFilter,
  matchesIpaQuery,
  uniqueIpaValues,
  type IpaOrphanRow,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';

/**
 * Диагностика: символы вне инвентаря.
 *
 * @remarks
 * Внутренний термин «сироты» в UI не используется — только «Символы вне
 * инвентаря». Пустая выдача — это успех, а не ошибка. Клик по строке
 * открывает правую панель с разбором — как на странице «Сверка».
 */
@Component({
  selector: 'app-ipa-orphan-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    IpaDetailPanelComponent,
    IpaFilterBarComponent,
    IpaStateBlockComponent,
    IpaTableShellComponent,
    IpaTermComponent,
  ],
  template: `
    <app-ipa-filter-bar
      [query]="query()"
      [chips]="lang()"
      [count]="filtered().length"
      [total]="state().total"
      placeholder="Поиск по языку, символу, разложению"
      (queryChange)="query.set($event)"
      (resetRequested)="reset()"
    />

    <div class="ipa-filter-group">
      <span class="ipa-filter-group__label">Язык</span>
      @for (option of languages(); track option) {
        <button
          type="button"
          class="ipa-filter-chip"
          [class.is-active]="lang().includes(option)"
          [attr.aria-pressed]="lang().includes(option)"
          (click)="toggleLang(option)"
        >
          {{ option }}
        </button>
      }
    </div>

    @if (state().status === 'error') {
      <app-ipa-state-block status="error" [error]="state().error" (retry)="reload()" />
    } @else if (state().status === 'loading' || state().status === 'idle') {
      <app-ipa-state-block status="loading" />
    } @else if (!filtered().length) {
      <app-ipa-state-block
        status="empty"
        emptyText="Отлично: все символы фонем есть в инвентаре."
        [showReset]="false"
      />
    } @else {
      <div class="ipa-tools-layout" [class.ipa-tools-layout--panel]="selected()">
        <div class="ipa-tools-layout__main">
          <app-ipa-table-shell caption="Символы вне инвентаря">
            <table class="ipa-table">
              <caption>
                Символы вне инвентаря
              </caption>
              <thead>
                <tr>
                  <th scope="col">Язык</th>
                  <th scope="col">ID фонемы</th>
                  <th scope="col">IPA</th>
                  <th scope="col"><app-ipa-term label="Неизвестные символы" termId="orphan" /></th>
                  <th scope="col"><app-ipa-term label="Разложение" termId="decomposition" /></th>
                </tr>
              </thead>
              <tbody>
                @for (row of filtered(); track row.langBcp47 + row.phonemeId + row.ipa) {
                  <tr
                    class="ipa-orphan__row"
                    [class.is-selected]="isSelected(row)"
                    tabindex="0"
                    (click)="selectRow(row)"
                    (keydown.enter)="selectRow(row)"
                    (keydown.space)="$event.preventDefault(); selectRow(row)"
                  >
                    <td>{{ row.langBcp47 || '—' }}</td>
                    <td>{{ row.phonemeId ?? '—' }}</td>
                    <td class="ipa-orphan__ipa">
                      {{ row.ipa || '—' }}
                      @if (row.ipa) {
                        <a
                          class="ipa-orphan__link"
                          [routerLink]="'/dictionary/ipa/phonemes'"
                          [queryParams]="{ q: row.ipa }"
                          (click)="$event.stopPropagation()"
                        >
                          Найти в каталоге фонем
                        </a>
                      }
                    </td>
                    <td>
                      @if (row.unknownSymbols) {
                        <span class="ipa-orphan__unknown">
                          <mat-icon aria-hidden="true">warning</mat-icon>
                          <span class="ipa-orphan__symbols">{{ row.unknownSymbols }}</span>
                        </span>
                      } @else {
                        —
                      }
                    </td>
                    <td>
                      @for (token of decompositionTokens(row); track $index) {
                        <span class="ipa-orphan__token">{{ token }}</span>
                      } @empty {
                        —
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </app-ipa-table-shell>
        </div>

        @if (selected(); as current) {
          <app-ipa-detail-panel
            eyebrow="ФОНЕМА"
            [title]="current.ipa || '—'"
            [subtitle]="current.langBcp47 || 'Язык не указан'"
            ariaLabel="Разбор символа вне инвентаря"
            (closed)="selectRow(null)"
          >
            <dl class="ipa-detail-list">
              <dt>Язык</dt>
              <dd>{{ current.langBcp47 || '—' }}</dd>
              <dt>ID фонемы</dt>
              <dd>{{ current.phonemeId ?? '—' }}</dd>
              <dt>Неизвестные символы</dt>
              <dd>{{ current.unknownSymbols || '—' }}</dd>
              <dt>Разложение</dt>
              <dd>{{ current.decomposition || '—' }}</dd>
            </dl>

            <div class="ipa-detail-actions">
              @if (current.ipa) {
                <a
                  mat-stroked-button
                  [routerLink]="'/dictionary/ipa/phonemes'"
                  [queryParams]="{ q: current.ipa }"
                >
                  Найти в каталоге фонем
                </a>
              }
              @if (coverageQuery(current)) {
                <a
                  mat-button
                  [routerLink]="'/dictionary/ipa/tools/check/coverage'"
                  [queryParams]="{ q: coverageQuery(current) }"
                >
                  Покрытие символа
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
    .ipa-orphan__row {
      cursor: pointer;
    }

    .ipa-orphan__row:hover {
      background: var(--mat-sys-surface-container-high, #ece6f0);
    }

    .ipa-orphan__row.is-selected {
      background: var(--mat-sys-secondary-container, #e8def8);
    }

    .ipa-orphan__row:focus-visible {
      outline: 2px solid var(--mat-sys-primary, #6750a4);
      outline-offset: -2px;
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

    .ipa-orphan__ipa {
      font-family: 'Charis SIL', 'Gentium Plus', 'Noto Sans', serif;
      font-size: 1.125rem;
    }

    /* Действие стоит в одной строке с IPA-символом, а не под ним. */
    .ipa-orphan__link {
      display: inline-block;
      margin-left: 0.375rem;
      font-family: inherit;
      font-size: 0.75rem;
      color: var(--mat-sys-primary, #6750a4);
      text-decoration: none;
      vertical-align: baseline;
    }

    .ipa-orphan__link:hover {
      text-decoration: underline;
    }

    .ipa-orphan__unknown {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      color: var(--mat-sys-error, #b3261e);
    }

    .ipa-orphan__symbols {
      font-family: 'Charis SIL', 'Gentium Plus', 'Noto Sans', serif;
    }

    .ipa-orphan__token {
      display: inline-block;
      margin: 0 0.125rem;
      padding: 0.0625rem 0.375rem;
      border-radius: 0.25rem;
      background: var(--mat-sys-surface-container-high, #ece6f0);
      font-family: 'Charis SIL', 'Gentium Plus', 'Noto Sans', serif;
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
      overflow-wrap: anywhere;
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
export class IpaOrphanListComponent implements OnInit {
  readonly store = inject(IpaDictionaryStore);
  readonly state = this.store.orphans;

  readonly query = signal('');
  readonly lang = signal<readonly string[]>([]);

  /** Выбранная строка для правой панели. */
  readonly selected = signal<IpaOrphanRow | null>(null);

  /** Отфильтрованные строки. */
  readonly filtered = computed(() => {
    const query = this.query();
    return this.state().items.filter(
      (row) =>
        matchesIpaFilter(row.langBcp47, this.lang()) &&
        matchesIpaQuery(
          [row.langBcp47, row.ipa, row.unknownSymbols, row.decomposition].join(' '),
          query,
        ),
    );
  });

  /** Доступные языки. */
  readonly languages = computed(() => uniqueIpaValues(this.state().items, (row) => row.langBcp47));

  ngOnInit(): void {
    // Детали строки показывает локальная панель — глобальная панель символа
    // на этой странице не нужна.
    this.store.clearSymbol();
    void this.store.loadOrphans();
  }

  /** Выбирает строку для панели разбора. */
  selectRow(row: IpaOrphanRow | null): void {
    this.selected.set(row);
  }

  /** Проверяет, выбрана ли строка. */
  isSelected(row: IpaOrphanRow): boolean {
    const current = this.selected();
    return (
      current !== null &&
      current.langBcp47 === row.langBcp47 &&
      current.phonemeId === row.phonemeId &&
      current.ipa === row.ipa
    );
  }

  /** Запрос для перехода к покрытию символа. */
  coverageQuery(row: IpaOrphanRow): string {
    return row.unknownSymbols || row.ipa;
  }

  /** Разбивает `decomposition` на токены. */
  decompositionTokens(row: IpaOrphanRow): readonly string[] {
    return row.decomposition
      .split(/[\s,+]+/)
      .map((token) => token.trim())
      .filter(Boolean);
  }

  /** Переключает язык. */
  toggleLang(value: string): void {
    this.lang.set(
      this.lang().includes(value)
        ? this.lang().filter((item) => item !== value)
        : [...this.lang(), value],
    );
  }

  /** Сбрасывает фильтры. */
  reset(): void {
    this.query.set('');
    this.lang.set([]);
  }

  /** Перезагрузка ресурса. */
  reload(): void {
    void this.store.loadOrphans(true);
  }
}
