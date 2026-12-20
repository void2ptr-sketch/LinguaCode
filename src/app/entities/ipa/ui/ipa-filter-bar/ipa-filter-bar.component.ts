import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

/**
 * Панель поиска и фильтров: запрос, чипы активных фильтров и счётчик.
 */
@Component({
  selector: 'app-ipa-filter-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule],
  template: `
    <div class="ipa-filter-bar">
      <label class="ipa-filter-bar__search">
        <mat-icon aria-hidden="true">search</mat-icon>
        <input
          type="search"
          [placeholder]="placeholder()"
          [value]="query()"
          [attr.aria-label]="placeholder()"
          (input)="queryChange.emit($any($event.target).value)"
        />
      </label>

      @if (chips().length) {
        <ul class="ipa-filter-bar__chips" aria-label="Активные фильтры">
          @for (chip of chips(); track chip) {
            <li class="ipa-filter-bar__chip">{{ chip }}</li>
          }
        </ul>
        <button mat-button type="button" (click)="resetRequested.emit()">Сбросить</button>
      }

      <span class="ipa-filter-bar__count" aria-live="polite">
        Найдено {{ count() }} из {{ total() }}
      </span>
    </div>
  `,
  styles: `
    .ipa-filter-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
      padding: 0.5rem 0;
    }

    .ipa-filter-bar__search {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      padding: 0.25rem 0.75rem;
      border: 1px solid var(--mat-sys-outline, #79747e);
      border-radius: 999px;
      min-width: 14rem;
    }

    .ipa-filter-bar__search input {
      border: 0;
      outline: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      width: 100%;
      min-height: 2rem;
    }

    .ipa-filter-bar__chips {
      display: flex;
      flex-wrap: wrap;
      gap: 0.375rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .ipa-filter-bar__chip {
      padding: 0.125rem 0.625rem;
      border-radius: 999px;
      background: var(--mat-sys-secondary-container, #e8def8);
      color: var(--mat-sys-on-secondary-container, #1d192b);
      font-size: 0.8125rem;
    }

    .ipa-filter-bar__count {
      margin-left: auto;
      color: var(--mat-sys-on-surface-variant, #49454f);
      font-size: 0.8125rem;
    }
  `,
})
export class IpaFilterBarComponent {
  /** Поисковый запрос. */
  readonly query = input('');

  /** Плейсхолдер и доступное имя поля. */
  readonly placeholder = input('Поиск по символу или признаку');

  /** Подписи активных фильтров. */
  readonly chips = input<readonly string[]>([]);

  /** Сколько найдено. */
  readonly count = input(0);

  /** Сколько всего загружено. */
  readonly total = input(0);

  /** Изменение запроса. */
  readonly queryChange = output<string>();

  /** Сброс фильтров. */
  readonly resetRequested = output<void>();
}
