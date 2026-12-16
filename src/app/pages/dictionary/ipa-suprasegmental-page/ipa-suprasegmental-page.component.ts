import { ChangeDetectionStrategy, Component } from '@angular/core';

import { IpaSuprasegmentalComponent } from '../../../features/ipa-dictionary';

/** Страница «Супрасегменталы». */
@Component({
  selector: 'app-ipa-suprasegmental-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IpaSuprasegmentalComponent],
  template: `
    <h1 class="ipa-page-title">Тоны и супрасегменталы</h1>
    <app-ipa-suprasegmental />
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
export class IpaSuprasegmentalPageComponent {}
