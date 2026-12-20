import { ChangeDetectionStrategy, Component } from '@angular/core';

import { IpaVowelGridComponent } from '../../../features/ipa-dictionary';

/** Страница «Гласные · сетка». */
@Component({
  selector: 'app-ipa-vowel-grid-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IpaVowelGridComponent],
  template: `
    <h1 class="ipa-page-title">Гласные · сетка</h1>
    <app-ipa-vowel-grid />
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
export class IpaVowelGridPageComponent {}
