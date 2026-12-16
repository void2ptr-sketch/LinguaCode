import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import type { IpaLoadStatus } from '../../model';

/**
 * Единый блок состояний ресурса: загрузка, ошибка, пусто, нет доступа.
 */
@Component({
  selector: 'app-ipa-state-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule],
  template: `
    @switch (status()) {
      @case ('loading') {
        <div class="ipa-state ipa-state--loading" role="status">
          <mat-icon>hourglass_top</mat-icon>
          <p>Загружаем данные…</p>
        </div>
      }
      @case ('error') {
        <div class="ipa-state ipa-state--error" role="alert">
          <mat-icon>error_outline</mat-icon>
          <p>{{ error() || 'Не удалось загрузить данные.' }}</p>
          <button mat-stroked-button type="button" (click)="retry.emit()">Повторить</button>
        </div>
      }
      @case ('empty') {
        <div class="ipa-state ipa-state--empty" role="status">
          <mat-icon>inbox</mat-icon>
          <p>{{ emptyText() }}</p>
          @if (showReset()) {
            <button mat-stroked-button type="button" (click)="resetRequested.emit()">
              Сбросить фильтры
            </button>
          }
        </div>
      }
      @case ('denied') {
        <div class="ipa-state ipa-state--denied" role="status">
          <mat-icon>lock</mat-icon>
          <p>{{ deniedText() }}</p>
        </div>
      }
    }
  `,
  styles: `
    .ipa-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.75rem;
      padding: 2rem 1rem;
      text-align: center;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-state p {
      margin: 0;
      max-width: 32rem;
    }

    .ipa-state--error mat-icon {
      color: var(--mat-sys-error, #b3261e);
    }
  `,
})
export class IpaStateBlockComponent {
  /** Состояние: `loading` / `error` / `empty` / `denied`. */
  readonly status = input<IpaLoadStatus | 'empty' | 'denied'>('loading');

  /** Текст ошибки. */
  readonly error = input<string | null>(null);

  /** Текст пустой выдачи. */
  readonly emptyText = input('Нет данных для выбранных фильтров.');

  /** Текст состояния «нет доступа». */
  readonly deniedText = input('Нет доступа: раздел доступен только авторам и администраторам.');

  /** Показывать ли кнопку сброса фильтров. */
  readonly showReset = input(true);

  /** Запрос повтора загрузки. */
  readonly retry = output<void>();

  /** Сброс фильтров. */
  readonly resetRequested = output<void>();
}
