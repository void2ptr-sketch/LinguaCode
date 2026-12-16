import { ScrollingModule } from '@angular/cdk/scrolling';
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
  type IpaPhonemeRow,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';
import { readIpaListParam, readIpaStringParam, toggleIpaValue } from '../../utils/ipa-query.utils';

/**
 * Каталог всех фонем IPA.
 *
 * @remarks
 * Большой список рендерится через виртуальный скролл CDK; фильтры по типу и
 * тону синхронизированы с URL.
 */
@Component({
  selector: 'app-ipa-phonemes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ScrollingModule,
    MatButtonModule,
    IpaFilterBarComponent,
    IpaStateBlockComponent,
    IpaSymbolComponent,
  ],
  template: `
    <app-ipa-filter-bar
      [query]="query()"
      [chips]="chips()"
      [count]="filtered().length"
      [total]="state().total"
      placeholder="Поиск: символ, тип, способ, тон"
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
      <cdk-virtual-scroll-viewport itemSize="72" class="ipa-phoneme-viewport">
        <div
          class="ipa-phoneme-row"
          [class.is-simple]="mode() !== 'pro'"
          *cdkVirtualFor="let row of filtered(); trackBy: trackByIpa"
        >
          <app-ipa-symbol
            [symbol]="row.ipa"
            [selected]="row.ipa === selected()"
            (pressed)="selectSymbol($event)"
          />
          @if (mode() === 'pro') {
            <span class="ipa-phoneme-row__number">{{ row.ipaNumber ?? '—' }}</span>
          }
          <span>{{ row.phonemeType || '—' }}</span>
          <span>{{ row.manner || '—' }}</span>
          <span>{{ row.place || '—' }}</span>
          <span>{{ row.voicing || '—' }}</span>
          <span class="ipa-phoneme-row__notes">{{ row.phoneticNotes || '—' }}</span>
          <button mat-button type="button" class="ipa-link" (click)="showInTable(row)">
            Показать в таблице
          </button>
        </div>
      </cdk-virtual-scroll-viewport>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .ipa-phoneme-viewport {
      height: 60vh;
      border: 1px solid var(--mat-sys-outline-variant, #cac4d0);
      border-radius: 0.5rem;
    }

    .ipa-phoneme-row {
      display: grid;
      grid-template-columns: auto 3rem 8rem 9rem 9rem 7rem minmax(0, 1fr) auto;
      align-items: center;
      gap: 0.5rem;
      height: 72px;
      padding: 0 0.75rem;
      border-bottom: 1px solid var(--mat-sys-outline-variant, #cac4d0);
      font-size: 0.8125rem;
    }

    /* В простом режиме колонка номера не выводится — сетка без неё. */
    .ipa-phoneme-row.is-simple {
      grid-template-columns: auto 8rem 9rem 9rem 7rem minmax(0, 1fr) auto;
    }

    .ipa-phoneme-row > span {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .ipa-phoneme-row__number {
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-phoneme-row__notes {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--mat-sys-on-surface-variant, #49454f);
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

    .ipa-link {
      font-size: 0.75rem;
    }

    @media (max-width: 767px) {
      .ipa-phoneme-row,
      .ipa-phoneme-row.is-simple {
        grid-template-columns: auto 1fr auto;
        grid-template-rows: auto auto;
        height: 96px;
        padding: 0.5rem;
      }

      .ipa-phoneme-row__notes {
        display: none;
      }
    }
  `,
})
export class IpaPhonemesComponent implements OnInit {
  readonly store = inject(IpaDictionaryStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly state = this.store.phonemes;
  readonly selected = this.store.selectedSymbol;
  readonly mode = this.store.mode;

  readonly query = signal('');
  readonly type = signal<readonly string[]>([]);
  readonly tone = signal<readonly string[]>([]);

  /** Отфильтрованные фонемы. */
  readonly filtered = computed(() => {
    const query = this.query();
    return this.state().items.filter(
      (row) =>
        matchesIpaFilter(row.phonemeType, this.type()) &&
        matchesIpaFilter(row.tonalValue, this.tone()) &&
        matchesIpaQuery(
          [
            row.ipa,
            row.xsampa,
            row.phonemeType,
            row.manner,
            row.place,
            row.voicing,
            row.tonalValue,
            row.phoneticNotes,
          ].join(' '),
          query,
        ),
    );
  });

  /** Активные фильтры. */
  readonly chips = computed(() => [...this.type(), ...this.tone()]);

  /** Группы фильтров. */
  readonly filterGroups = computed(() => {
    const items = this.state().items;
    return [
      {
        key: 'type' as const,
        label: 'Тип',
        options: uniqueIpaValues(items, (row) => row.phonemeType),
        selected: this.type,
      },
      {
        key: 'tone' as const,
        label: 'Тон',
        options: uniqueIpaValues(items, (row) => row.tonalValue),
        selected: this.tone,
      },
    ];
  });

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    this.query.set(readIpaStringParam(params, 'q'));
    this.type.set(readIpaListParam(params, 'type'));
    this.tone.set(readIpaListParam(params, 'tone'));

    effect(() => {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {
          q: this.query() || null,
          type: this.type().length ? this.type() : null,
          tone: this.tone().length ? this.tone() : null,
        },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }

  ngOnInit(): void {
    void this.store.loadPhonemes();
  }

  /** Стабильный trackBy для виртуального скролла. */
  trackByIpa(_index: number, row: IpaPhonemeRow): string {
    return row.ipa;
  }

  /** Переключает значение фильтра. */
  toggle(key: 'type' | 'tone', value: string): void {
    const target = key === 'type' ? this.type : this.tone;
    target.set(toggleIpaValue(target(), value));
  }

  /** Сбрасывает фильтры. */
  reset(): void {
    this.query.set('');
    this.type.set([]);
    this.tone.set([]);
  }

  /** Перезагрузка ресурса. */
  reload(): void {
    void this.store.loadPhonemes(true);
  }

  /** Открывает панель символа. */
  selectSymbol(symbol: string): void {
    this.store.selectSymbol(symbol);
  }

  /** Переход к соответствующей таблице по типу фонемы. */
  showInTable(row: IpaPhonemeRow): void {
    const type = row.phonemeType.toLowerCase();
    const path =
      type.includes('гласн') || type.includes('vowel')
        ? '/dictionary/ipa/vowels/grid'
        : type.includes('согласн') || type.includes('consonant')
          ? '/dictionary/ipa/consonants/grid'
          : '/dictionary/ipa/suprasegmental';
    void this.router.navigate([path], { queryParams: { symbol: row.ipa } });
  }
}
