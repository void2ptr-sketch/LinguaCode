import { ChangeDetectionStrategy, Component } from '@angular/core';

import { IpaOtherSymbolsComponent } from '../../../features/ipa-dictionary';

/** Страница «Согласные · прочие знаки». */
@Component({
  selector: 'app-ipa-other-symbols-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IpaOtherSymbolsComponent],
  template: `
    <h1 class="ipa-page-title">Прочие знаки</h1>
    <app-ipa-other-symbols />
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
export class IpaOtherSymbolsPageComponent {}
