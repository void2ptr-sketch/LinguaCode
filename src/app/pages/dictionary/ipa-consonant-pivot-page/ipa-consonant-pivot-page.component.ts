import { ChangeDetectionStrategy, Component } from '@angular/core';

import { IpaConsonantPivotComponent } from '../../../features/ipa-dictionary';

/** Страница «Согласные · настенная таблица». */
@Component({
  selector: 'app-ipa-consonant-pivot-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IpaConsonantPivotComponent],
  template: `
    <h1 class="ipa-page-title">Согласные · настенная таблица</h1>
    <app-ipa-consonant-pivot />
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
export class IpaConsonantPivotPageComponent {}
