import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import type { HanziRadicalDto } from '../../../../entities/chinese/model';

/** Сетка 214 радикалов Канси. */
@Component({
  selector: 'app-dictionary-radical-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="radical-picker" role="list">
      @for (radical of radicals(); track radical.number) {
        <button
          type="button"
          class="radical-picker__item"
          role="listitem"
          [class.radical-picker__item--active]="radical.glyph === selected()"
          [attr.aria-label]="'Радикал ' + (radical.number ?? '') + ' ' + (radical.glyph ?? '')"
          (click)="radicalSelected.emit(radical)"
        >
          <span class="radical-picker__glyph">{{ radical.glyph }}</span>
          <span class="radical-picker__number">{{ radical.number }}</span>
          <span class="radical-picker__strokes">{{ radical.strokeCount }} ч.</span>
        </button>
      }
    </div>
  `,
  styles: `
    .radical-picker {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(4.5rem, 1fr));
      gap: 0.5rem;
    }

    .radical-picker__item {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.125rem;
      min-height: 48px;
      padding: 0.5rem 0.25rem;
      border-radius: 0.75rem;
      border: 1px solid var(--mat-sys-outline-variant, #d0d0d0);
      background: transparent;
      color: inherit;
      cursor: pointer;
    }

    .radical-picker__item:hover,
    .radical-picker__item:focus-visible {
      background: var(--mat-sys-surface-container-high, #f2f2f2);
      outline: none;
    }

    .radical-picker__item--active {
      border-color: var(--mat-sys-primary, #005cbb);
      background: var(--mat-sys-primary-container, #d7e3ff);
    }

    .radical-picker__glyph {
      font-size: 1.5rem;
      line-height: 1.2;
    }

    .radical-picker__number,
    .radical-picker__strokes {
      font-size: 0.65rem;
      opacity: 0.7;
    }
  `,
})
export class RadicalPickerComponent {
  readonly radicals = input<readonly HanziRadicalDto[]>([]);
  readonly selected = input<string | null>(null);
  readonly radicalSelected = output<HanziRadicalDto>();
}
