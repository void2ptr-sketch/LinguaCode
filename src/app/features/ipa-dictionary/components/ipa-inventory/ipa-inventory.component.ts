import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';

import {
  IpaFilterBarComponent,
  IpaStateBlockComponent,
  IpaSymbolComponent,
  matchesIpaFilter,
  matchesIpaQuery,
  uniqueIpaValues,
  type IpaGlyphRow,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';
import { readIpaListParam, readIpaStringParam, toggleIpaValue } from '../../utils/ipa-query.utils';

/**
 * Инвентарь глифов эталонной орфографии, сгруппированный по классу буквы.
 */
@Component({
  selector: 'app-ipa-inventory',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, IpaFilterBarComponent, IpaStateBlockComponent, IpaSymbolComponent],
  template: `
    <app-ipa-filter-bar
      [query]="query()"
      [chips]="letterClass()"
      [count]="filtered().length"
      [total]="state().total"
      placeholder="Поиск по глифу или классу"
      (queryChange)="query.set($event)"
      (resetRequested)="reset()"
    />

    <div class="ipa-filter-group">
      <span class="ipa-filter-group__label">Класс</span>
      @for (option of classes(); track option) {
        <button
          type="button"
          class="ipa-filter-chip"
          [class.is-active]="letterClass().includes(option)"
          [attr.aria-pressed]="letterClass().includes(option)"
          (click)="toggleClass(option)"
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
      <app-ipa-state-block status="empty" (resetRequested)="reset()" />
    } @else {
      @for (group of groups(); track group.label) {
        <section class="ipa-group">
          <h2 class="ipa-group__title">{{ group.label }}</h2>
          <div class="ipa-glyph-grid">
            @for (row of group.items; track row.glyph) {
              <div class="ipa-glyph-grid__cell" [class.is-selected]="row.glyph === selected()">
                <app-ipa-symbol
                  [symbol]="row.glyph"
                  [selected]="row.glyph === selected()"
                  [label]="row.glyph + ' — ' + (row.letterClass || 'без класса')"
                  (pressed)="selectSymbol($event)"
                />
                <span class="ipa-glyph-grid__class">{{ row.letterClass || '—' }}</span>
              </div>
            }
          </div>
        </section>
      }

      <button mat-stroked-button type="button" (click)="openPhonemes()">
        Перейти в каталог фонем
      </button>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 1rem;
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

    .ipa-group__title {
      margin: 0 0 0.5rem;
      font-size: 0.875rem;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-glyph-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(4.5rem, 1fr));
      gap: 0.375rem;
    }

    .ipa-glyph-grid__cell {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.125rem;
      padding: 0.25rem;
      border: 1px solid var(--mat-sys-outline-variant, #cac4d0);
      border-radius: 0.5rem;
      background: transparent;
      color: inherit;
      cursor: pointer;
    }

    .ipa-glyph-grid__cell.is-selected {
      border-color: var(--mat-sys-primary, #6750a4);
      background: var(--mat-sys-primary-container, #eaddff);
    }

    .ipa-glyph-grid__class {
      font-size: 0.6875rem;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }
  `,
})
export class IpaInventoryComponent implements OnInit {
  readonly store = inject(IpaDictionaryStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly state = this.store.inventory;
  readonly selected = this.store.selectedSymbol;

  readonly query = signal('');
  readonly letterClass = signal<readonly string[]>([]);

  /** Отфильтрованные глифы. */
  readonly filtered = computed(() => {
    const query = this.query();
    return this.state().items.filter(
      (row) =>
        matchesIpaFilter(row.letterClass, this.letterClass()) &&
        matchesIpaQuery([row.glyph, row.letterClass].join(' '), query),
    );
  });

  /** Доступные классы. */
  readonly classes = computed(() => uniqueIpaValues(this.state().items, (row) => row.letterClass));

  /** Группы по классу. */
  readonly groups = computed(() => {
    const map = new Map<string, IpaGlyphRow[]>();
    for (const row of this.filtered()) {
      const label = row.letterClass || 'Без класса';
      const list = map.get(label);
      if (list) {
        list.push(row);
      } else {
        map.set(label, [row]);
      }
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, items]) => ({ label, items }));
  });

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    this.query.set(readIpaStringParam(params, 'q'));
    this.letterClass.set(readIpaListParam(params, 'class'));

    effect(() => {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {
          q: this.query() || null,
          class: this.letterClass().length ? this.letterClass() : null,
        },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }

  ngOnInit(): void {
    void this.store.loadInventory();
  }

  /** Переключает класс. */
  toggleClass(value: string): void {
    this.letterClass.set(toggleIpaValue(this.letterClass(), value));
  }

  /** Сбрасывает фильтры. */
  reset(): void {
    this.query.set('');
    this.letterClass.set([]);
  }

  /** Перезагрузка ресурса. */
  reload(): void {
    void this.store.loadInventory(true);
  }

  /** Открывает панель символа. */
  selectSymbol(symbol: string): void {
    this.store.selectSymbol(symbol);
  }

  /** Переход в каталог фонем. */
  openPhonemes(): void {
    void this.router.navigate(['/dictionary/ipa/phonemes']);
  }
}
