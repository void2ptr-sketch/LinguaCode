import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import {
  IpaFilterBarComponent,
  IpaStateBlockComponent,
  IpaTermComponent,
  matchesIpaFilter,
  matchesIpaQuery,
  uniqueIpaValues,
  type IpaCheckRow,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';
import { readIpaListParam, readIpaStringParam, toggleIpaValue } from '../../utils/ipa-query.utils';

/** Человеческое название уровня сверки. */
export const describeTier = (tier: string): string => {
  switch (tier) {
    case 'exact':
      return 'точное совпадение';
    case 'composite':
      return 'составной символ';
    case 'orphan':
      return 'символ вне инвентаря';
    default:
      return tier || '—';
  }
};

/** Что сделать по уровню сверки. */
export const tierAdvice = (tier: string): string => {
  switch (tier) {
    case 'exact':
      return 'Ничего делать не нужно — запись совпадает с инвентарём.';
    case 'composite':
      return 'Проверьте, что все части составного символа есть в инвентаре.';
    case 'orphan':
      return 'Добавьте отсутствующий символ в инвентарь или исправьте запись.';
    default:
      return 'Проверьте запись вручную.';
  }
};

/**
 * Диагностика: сверка фонем с инвентарём.
 *
 * @remarks
 * Доступна только автору/администратору (guard на маршруте); store не делает
 * запрос без роли.
 */
@Component({
  selector: 'app-ipa-check-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    IpaFilterBarComponent,
    IpaStateBlockComponent,
    IpaTermComponent,
  ],
  template: `
    <app-ipa-filter-bar
      [query]="query()"
      [chips]="chips()"
      [count]="filtered().length"
      [total]="state().total"
      placeholder="Поиск по языку, символу, анализу"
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
      <div class="ipa-check-layout" [class.ipa-check-layout--panel]="selectedRow()">
        <div class="ipa-check-layout__table">
          <table class="ipa-table">
            <caption>
              Сверка фонем с инвентарём
            </caption>
            <thead>
              <tr>
                <th scope="col">Язык</th>
                <th scope="col">ID фонемы</th>
                <th scope="col">IPA</th>
                <th scope="col"><app-ipa-term label="Уровень" termId="tier" /></th>
                <th scope="col">Анализ</th>
              </tr>
            </thead>
            <tbody>
              @for (row of filtered(); track row.langBcp47 + row.phonemeId + row.ipa) {
                <tr
                  [class.is-selected]="isSelected(row)"
                  tabindex="0"
                  (click)="selectRow(row)"
                  (keydown.enter)="selectRow(row)"
                >
                  <td>{{ row.langBcp47 || '—' }}</td>
                  <td>{{ row.phonemeId ?? '—' }}</td>
                  <td class="ipa-check-layout__ipa">{{ row.ipa || '—' }}</td>
                  <td>{{ mode() === 'simple' ? describeTier(row.tier) : row.tier || '—' }}</td>
                  <td class="ipa-table__notes">{{ row.analysis || '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        @if (selectedRow(); as current) {
          <aside
            class="ipa-check-panel"
            role="dialog"
            aria-modal="false"
            aria-label="Разбор записи"
          >
            <header class="ipa-check-panel__header">
              <strong>{{ current.ipa }}</strong>
              <button
                mat-icon-button
                type="button"
                aria-label="Закрыть разбор"
                (click)="selectRow(null)"
              >
                <mat-icon>close</mat-icon>
              </button>
            </header>
            <p><strong>Что не так:</strong> {{ current.analysis || '—' }}</p>
            <p><strong>Что сделать:</strong> {{ tierAdvice(current.tier) }}</p>
            <div class="ipa-check-panel__actions">
              @if (current.langBcp47) {
                <a
                  mat-stroked-button
                  [routerLink]="'/dictionary/ipa/tools/check/orphans'"
                  [queryParams]="{ lang: current.langBcp47 }"
                >
                  Показать символы вне инвентаря
                </a>
              }
              @if (current.ipa) {
                <a
                  mat-button
                  [routerLink]="'/dictionary/ipa/phonemes'"
                  [queryParams]="{ q: current.ipa }"
                >
                  Найти в каталоге фонем
                </a>
              }
            </div>
            @if (mode() === 'pro') {
              <dl class="ipa-check-panel__details">
                <dt>tier</dt>
                <dd>{{ current.tier || '—' }}</dd>
                <dt>phonemeId</dt>
                <dd>{{ current.phonemeId ?? '—' }}</dd>
              </dl>
            }
          </aside>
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

    .ipa-check-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1rem;
    }

    .ipa-check-layout--panel {
      grid-template-columns: minmax(0, 1fr) 22rem;
    }

    .ipa-check-layout__table {
      overflow-x: auto;
    }

    .ipa-check-layout__ipa {
      font-family: 'Charis SIL', 'Gentium Plus', 'Noto Sans', serif;
      font-size: 1.125rem;
    }

    .ipa-check-layout tbody tr {
      cursor: pointer;
    }

    .ipa-check-layout tbody tr.is-selected {
      background: var(--mat-sys-secondary-container, #e8def8);
    }

    .ipa-check-panel {
      padding: 1rem;
      border: 1px solid var(--mat-sys-outline-variant, #cac4d0);
      border-radius: 0.75rem;
      background: var(--mat-sys-surface-container-low, #f7f2fa);
    }

    .ipa-check-panel__header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 0.5rem;
    }

    .ipa-check-panel__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin: 0.5rem 0;
    }

    .ipa-check-panel__details {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 0.25rem 0.75rem;
      font-size: 0.875rem;
    }

    .ipa-check-panel__details dd {
      margin: 0;
    }

    @media (max-width: 1199px) {
      .ipa-check-layout--panel {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class IpaCheckTableComponent implements OnInit {
  readonly store = inject(IpaDictionaryStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly state = this.store.checks;
  readonly mode = this.store.mode;

  readonly query = signal('');
  readonly lang = signal<readonly string[]>([]);
  readonly tier = signal<readonly string[]>([]);
  readonly selectedRow = signal<IpaCheckRow | null>(null);

  readonly describeTier = describeTier;
  readonly tierAdvice = tierAdvice;

  /** Отфильтрованные строки. */
  readonly filtered = computed(() => {
    const query = this.query();
    return this.state().items.filter(
      (row) =>
        matchesIpaFilter(row.langBcp47, this.lang()) &&
        matchesIpaFilter(row.tier, this.tier()) &&
        matchesIpaQuery([row.langBcp47, row.ipa, row.tier, row.analysis].join(' '), query),
    );
  });

  /** Активные фильтры. */
  readonly chips = computed(() => [...this.lang(), ...this.tier()]);

  /** Группы фильтров. */
  readonly filterGroups = computed(() => {
    const items = this.state().items;
    return [
      {
        key: 'lang' as const,
        label: 'Язык',
        options: uniqueIpaValues(items, (row) => row.langBcp47),
        selected: this.lang,
      },
      {
        key: 'tier' as const,
        label: 'Уровень',
        options: uniqueIpaValues(items, (row) => row.tier),
        selected: this.tier,
      },
    ];
  });

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    this.query.set(readIpaStringParam(params, 'q'));
    this.lang.set(readIpaListParam(params, 'lang'));
    this.tier.set(readIpaListParam(params, 'tier'));

    effect(() => {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {
          q: this.query() || null,
          lang: this.lang().length ? this.lang() : null,
          tier: this.tier().length ? this.tier() : null,
        },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }

  ngOnInit(): void {
    void this.store.loadChecks();
  }

  /** Выбирает строку для панели разбора. */
  selectRow(row: IpaCheckRow | null): void {
    this.selectedRow.set(row);
  }

  /** Проверяет, выбрана ли строка. */
  isSelected(row: IpaCheckRow): boolean {
    const current = this.selectedRow();
    return (
      current !== null &&
      current.langBcp47 === row.langBcp47 &&
      current.phonemeId === row.phonemeId &&
      current.ipa === row.ipa
    );
  }

  /** Переключает значение фильтра. */
  toggle(key: 'lang' | 'tier', value: string): void {
    const target = key === 'lang' ? this.lang : this.tier;
    target.set(toggleIpaValue(target(), value));
  }

  /** Сбрасывает фильтры. */
  reset(): void {
    this.query.set('');
    this.lang.set([]);
    this.tier.set([]);
  }

  /** Перезагрузка ресурса. */
  reload(): void {
    void this.store.loadChecks(true);
  }
}
