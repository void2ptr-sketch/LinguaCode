import { ChangeDetectionStrategy, Component } from '@angular/core';

import { IpaVowelPivotComponent } from '../../../features/ipa-dictionary';

/** Страница «Гласные · настенная таблица». */
@Component({
  selector: 'app-ipa-vowel-pivot-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IpaVowelPivotComponent],
  template: `
    <h1 class="ipa-page-title">Гласные · настенная таблица</h1>
    <app-ipa-vowel-pivot />
  `,
  styles: `
    .ipa-page-title {
      margin: 0 0 0.75rem;
      font-size: 0.875rem;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }
  `,
})
export class IpaVowelPivotPageComponent {}
