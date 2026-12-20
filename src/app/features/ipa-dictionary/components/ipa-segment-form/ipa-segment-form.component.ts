import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

/**
 * Снимает обрамляющие скобки транскрипции `[ ]` и `/ /`.
 *
 * @param value - Введённая строка.
 * @returns Строка без краевых скобок и пробелов.
 */
export const normalizeIpaSegmentInput = (value: string): string => {
  const trimmed = value.trim();
  const match = trimmed.match(/^[[/]\s*([\s\S]*?)\s*[/\]]$/);
  return (match ? match[1] : trimmed).trim();
};

/**
 * Форма сегментации IPA-строки.
 *
 * @remarks
 * Пустая строка не отправляется; скобки `[ ]` и `/ /` снимаются перед
 * запросом.
 */
@Component({
  selector: 'app-ipa-segment-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule],
  template: `
    <form class="ipa-segment-form" (submit)="onSubmit($event)">
      <label class="ipa-segment-form__field">
        <span>IPA-строка</span>
        <input
          type="text"
          name="ipa"
          autocomplete="off"
          spellcheck="false"
          placeholder="например: [ˈʃiːp]"
          [value]="value()"
          (input)="valueChange.emit($any($event.target).value)"
        />
      </label>
      <p class="ipa-segment-form__hint">
        Можно ввести символы со скобками <code>[ ]</code> или <code>/ /</code> — они снимаются
        автоматически. Пустая строка не отправляется.
      </p>
      <button mat-flat-button type="submit" [disabled]="!normalizeIpaSegmentInput(value())">
        Разобрать
      </button>
    </form>
  `,
  styles: `
    .ipa-segment-form {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.5rem;
    }

    .ipa-segment-form__field {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      width: 100%;
      max-width: 32rem;
    }

    .ipa-segment-form__field span {
      font-size: 0.8125rem;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }

    .ipa-segment-form__field input {
      min-height: 2.75rem;
      padding: 0.25rem 0.75rem;
      border: 1px solid var(--mat-sys-outline, #79747e);
      border-radius: 0.5rem;
      background: transparent;
      color: inherit;
      font-family: 'Charis SIL', 'Gentium Plus', 'Noto Sans', serif;
      font-size: 1.25rem;
    }

    .ipa-segment-form__hint {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--mat-sys-on-surface-variant, #49454f);
    }
  `,
})
export class IpaSegmentFormComponent {
  /** Текущая строка ввода. */
  readonly value = input('');

  /** Изменение ввода. */
  readonly valueChange = output<string>();

  /** Отправка на сегментацию. */
  readonly submitted = output<string>();

  /** Снимает скобки и отправляет непустую строку. */
  onSubmit(event: Event): void {
    event.preventDefault();
    const normalized = normalizeIpaSegmentInput(this.value());
    if (normalized) {
      this.submitted.emit(normalized);
    }
  }

  /** Нормализатор доступен шаблону. */
  readonly normalizeIpaSegmentInput = normalizeIpaSegmentInput;
}
