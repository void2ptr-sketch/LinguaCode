import { ChangeDetectionStrategy, Component } from '@angular/core';

import { IpaInventoryComponent } from '../../../features/ipa-dictionary';

/** Страница «Каталог · инвентарь глифов». */
@Component({
  selector: 'app-ipa-inventory-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IpaInventoryComponent],
  template: `
    <h1 class="ipa-page-title">Инвентарь глифов</h1>
    <app-ipa-inventory />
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
export class IpaInventoryPageComponent {}
