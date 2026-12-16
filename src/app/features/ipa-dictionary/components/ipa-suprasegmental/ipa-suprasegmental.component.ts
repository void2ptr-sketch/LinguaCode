import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';

import {
  IpaFilterBarComponent,
  IpaStateBlockComponent,
  IpaSymbolComponent,
  matchesIpaQuery,
  type IpaSuprasegmentalRow,
} from '../../../../entities/ipa';
import { IpaDictionaryStore } from '../../services/ipa-dictionary.store';

/** Соответствие букв Chao цифрам тона. */
const CHAO_TO_DIGIT: Readonly<Record<string, number>> = {
  '˥': 5,
  '˦': 4,
  '˧': 3,
  '˨': 2,
  '˩': 1,
};

/** Извлекает цифры тона из `tonalValue` (поддерживает Chao и числовую запись). */
export const extractToneDigits = (value: string): readonly number[] =>
  [...value]
    .map((char) => CHAO_TO_DIGIT[char] ?? (/[1-5]/.test(char) ? Number(char) : null))
    .filter((digit): digit is number => digit !== null);

/** Словесное описание контура тона. */
export const describeTone = (value: string): string => {
  const digits = extractToneDigits(value);
  if (digits.length < 2) {
    return 'ровный';
  }
  const first = digits[0];
  const last = digits[digits.length - 1];
  if (first === last) {
    return 'ровный';
  }
  return first < last ? 'восходящий' : 'нисходящий';
};

/**
 * Тоны и супрасегменталы: карточки по типу с SVG-контуром Chao.
 */
@Component({
  selector: 'app-ipa-suprasegmental',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IpaFilterBarComponent, IpaStateBlockComponent, IpaSymbolComponent],
  template: `
    <app-ipa-filter-bar
      [query]="query()"
      [count]="filtered().length"
      [total]="state().total"
      placeholder="Поиск: символ, тип, тон"
      (queryChange)="query.set($event)"
      (resetRequested)="query.set('')"
    />

    @if (state().status === 'error') {
      <app-ipa-state-block status="error" [error]="state().error" (retry)="reload()" />
    } @else if (state().status === 'loading' || state().status === 'idle') {
      <app-ipa-state-block status="loading" />
    } @else if (!filtered().length) {
      <app-ipa-state-block status="empty" (resetRequested)="query.set('')" />
    } @else {
      @for (group of groups(); track group.label) {
        <section class="ipa-group">
          <h2 class="ipa-group__title">{{ group.label }}</h2>
          <ul class="ipa-supra-list">
            @for (row of group.items; track row.ipa + row.tonalValue) {
              <li class="ipa-supra-card">
                <app-ipa-symbol
                  [symbol]="row.ipa"
                  [selected]="row.ipa === selected()"
                  (pressed)="selectSymbol($event)"
                />
                @if (contourPoints(row.tonalValue); as points) {
                  <svg
                    class="ipa-supra-card__contour"
                    viewBox="0 0 60 30"
                    role="img"
                    [attr.aria-label]="'Контур тона: ' + describeTone(row.tonalValue)"
                  >
                    <polyline
                      [attr.points]="points"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                    />
                  </svg>
                }
                <div class="ipa-supra-card__meta">
                  <span>{{ row.phonemeType || 'Супрасегментал' }}</span>
                  <span>{{ describeTone(row.tonalValue) }}</span>
                  @if (row.tonalValue) {
                    <span class="ipa-supra-card__tone">{{ row.tonalValue }}</span>
                  }
                </div>
                @if (row.phoneticNotes) {
                  <p class="ipa-supra-card__notes">{{ row.phoneticNotes }}</p>
                }
              </li>
            }
          </ul>
        </section>
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .ipa-group__title {
      margin: 0 0 0.5rem;
      font-size: 0.875rem;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-supra-list {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .ipa-supra-card {
      display: grid;
      grid-template-columns: auto auto;
      align-items: center;
      gap: 0.25rem 0.5rem;
      padding: 0.5rem;
      border: 1px solid var(--mat-sys-outline-variant, #cac4d0);
      border-radius: 0.5rem;
    }

    .ipa-supra-card__contour {
      width: 3.75rem;
      height: 1.875rem;
      color: var(--mat-sys-primary, #6750a4);
    }

    .ipa-supra-card__meta {
      grid-column: 1 / -1;
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 0.5rem;
      font-size: 0.8125rem;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-supra-card__tone {
      font-family: 'Charis SIL', 'Gentium Plus', 'Noto Sans', serif;
    }

    .ipa-supra-card__notes {
      grid-column: 1 / -1;
      margin: 0;
      font-size: 0.75rem;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }
  `,
})
export class IpaSuprasegmentalComponent implements OnInit {
  readonly store = inject(IpaDictionaryStore);
  readonly state = this.store.suprasegmental;
  readonly selected = this.store.selectedSymbol;
  readonly query = signal('');

  readonly describeTone = describeTone;

  readonly filtered = computed(() => {
    const query = this.query();
    return this.state().items.filter((row) =>
      matchesIpaQuery(
        [row.ipa, row.xsampa, row.phonemeType, row.tonalValue, row.phoneticNotes].join(' '),
        query,
      ),
    );
  });

  /** Группы по типу фонемы. */
  readonly groups = computed(() => {
    const map = new Map<string, IpaSuprasegmentalRow[]>();
    for (const row of this.filtered()) {
      const label = row.phonemeType || 'Супрасегменталы';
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

  /** Точки SVG-контура тона (или `null`, если тона нет). */
  contourPoints(value: string): string | null {
    const digits = extractToneDigits(value);
    if (digits.length < 2) {
      return null;
    }
    const step = 60 / (digits.length - 1);
    return digits
      .map((digit, index) => `${Math.round(index * step)},${30 - (digit - 1) * 6}`)
      .join(' ');
  }

  ngOnInit(): void {
    void this.store.loadSuprasegmental();
  }

  /** Перезагрузка ресурса. */
  reload(): void {
    void this.store.loadSuprasegmental(true);
  }

  /** Открывает панель символа. */
  selectSymbol(symbol: string): void {
    this.store.selectSymbol(symbol);
  }
}
