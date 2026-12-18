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
 * инвентаря». Пустая выдача — это успех, а не ошибка.
 */
@Component({
  selector: 'app-ipa-orphan-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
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
              <tr>
                <td>{{ row.langBcp47 || '—' }}</td>
                <td>{{ row.phonemeId ?? '—' }}</td>
                <td class="ipa-orphan__ipa">
                  {{ row.ipa || '—' }}
                  @if (row.ipa) {
                    <a
                      class="ipa-orphan__link"
                      [routerLink]="'/dictionary/ipa/phonemes'"
                      [queryParams]="{ q: row.ipa }"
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
  `,
})
export class IpaOrphanListComponent implements OnInit {
  readonly store = inject(IpaDictionaryStore);
  readonly state = this.store.orphans;

  readonly query = signal('');
  readonly lang = signal<readonly string[]>([]);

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
    void this.store.loadOrphans();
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
