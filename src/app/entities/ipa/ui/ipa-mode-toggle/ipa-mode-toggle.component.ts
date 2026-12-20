import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import type { IpaDisplayMode } from '../../model';

/**
 * Переключатель «Простой / Профессиональный».
 *
 * @remarks
 * Кнопки имеют `aria-pressed`; выбранный режим сохраняется store в
 * `localStorage`.
 */
@Component({
  selector: 'app-ipa-mode-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ipa-mode-toggle" role="group" aria-label="Режим отображения IPA">
      <button
        type="button"
        [attr.aria-pressed]="mode() === 'simple'"
        [class.is-active]="mode() === 'simple'"
        (click)="modeChange.emit('simple')"
      >
        Простой
      </button>
      <button
        type="button"
        [attr.aria-pressed]="mode() === 'pro'"
        [class.is-active]="mode() === 'pro'"
        (click)="modeChange.emit('pro')"
      >
        Профессиональный
      </button>
    </div>
  `,
  styles: `
    .ipa-mode-toggle {
      display: inline-flex;
      padding: 0.125rem;
      border-radius: 999px;
      background: var(--mat-sys-surface-container-high, #ece6f0);
    }

    .ipa-mode-toggle button {
      min-height: 2rem;
      padding: 0.25rem 0.875rem;
      border: 0;
      border-radius: 999px;
      background: transparent;
      color: inherit;
      font: inherit;
      font-size: 0.8125rem;
      cursor: pointer;
    }

    .ipa-mode-toggle button.is-active {
      background: var(--mat-sys-primary, #6750a4);
      color: var(--mat-sys-on-primary, #fff);
    }

    .ipa-mode-toggle button:focus-visible {
      outline: 2px solid var(--mat-sys-primary, #6750a4);
      outline-offset: 2px;
    }
  `,
})
export class IpaModeToggleComponent {
  /** Текущий режим. */
  readonly mode = input<IpaDisplayMode>('simple');

  /** Смена режима. */
  readonly modeChange = output<IpaDisplayMode>();
}
