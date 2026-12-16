import { ChangeDetectionStrategy, Component } from '@angular/core';

import { IpaStateBlockComponent } from '../../../entities/ipa';

/**
 * Страница «Инструменты» без роли автора/администратора.
 *
 * @remarks
 * Маршрут намеренно не защищён guard-ом: вместо редиректа на `vowels/pivot`
 * показываем состояние «Нет доступа» и не делаем запросов к API.
 */
@Component({
  selector: 'app-ipa-tools-denied-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IpaStateBlockComponent],
  template: `
    <h1 class="ipa-page-title">Инструменты</h1>
    <app-ipa-state-block status="denied" />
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
export class IpaToolsDeniedPageComponent {}
