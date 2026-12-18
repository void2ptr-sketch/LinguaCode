import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

/**
 * Правая панель деталей строки таблицы.
 *
 * @remarks
 * Используется диагностическими страницами IPA по тому же паттерну, что и
 * панель разбора на «Сверке»: клик по строке открывает карточку с полным
 * разбором, повторный клик/крестик закрывает. Контент проецируется, чтобы
 * каждая страница показывала свои поля и действия.
 */
@Component({
  selector: 'app-ipa-detail-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule],
  template: `
    <aside
      class="ipa-detail-panel"
      role="dialog"
      aria-modal="false"
      [attr.aria-label]="ariaLabel()"
    >
      <header class="ipa-detail-panel__header">
        <div class="ipa-detail-panel__titles">
          <p class="ipa-detail-panel__eyebrow">{{ eyebrow() }}</p>
          <strong class="ipa-detail-panel__title">{{ title() }}</strong>
          @if (subtitle()) {
            <p class="ipa-detail-panel__subtitle">{{ subtitle() }}</p>
          }
        </div>
        <button mat-icon-button type="button" aria-label="Закрыть панель" (click)="closed.emit()">
          <mat-icon>close</mat-icon>
        </button>
      </header>

      <div class="ipa-detail-panel__body">
        <ng-content />
      </div>
    </aside>
  `,
  styles: `
    .ipa-detail-panel {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding: 1rem;
      border: 1px solid var(--mat-sys-outline-variant, #cac4d0);
      border-radius: 0.75rem;
      background: var(--mat-sys-surface-container-low, #f7f2fa);
    }

    .ipa-detail-panel__header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .ipa-detail-panel__titles {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      min-width: 0;
    }

    .ipa-detail-panel__eyebrow {
      margin: 0;
      font-size: 0.6875rem;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-detail-panel__title {
      font-family: 'Charis SIL', 'Gentium Plus', 'Noto Sans', serif;
      font-size: 1.5rem;
      line-height: 1.2;
      overflow-wrap: anywhere;
    }

    .ipa-detail-panel__subtitle {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-detail-panel__body {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      font-size: 0.875rem;
    }
  `,
})
export class IpaDetailPanelComponent {
  /** Заголовок панели (символ, язык или глиф). */
  readonly title = input.required<string>();

  /** Надзаголовок: тип сущности. */
  readonly eyebrow = input('ДЕТАЛИ');

  /** Дополнительная подпись под заголовком. */
  readonly subtitle = input('');

  /** Доступное имя диалога. */
  readonly ariaLabel = input('Детали строки');

  /** Закрытие панели. */
  readonly closed = output<void>();
}
