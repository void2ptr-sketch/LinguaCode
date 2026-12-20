import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { effectiveCardDirection, resolveKeyboardPrompt } from '../../../utils/card-direction.utils';
import { resolveKeyboardAnswerMode } from '../../../lib/utils/keyboard-answer-mode.utils';
import { KeyboardCard } from '../../../model';
import type { CardDirection } from '../../../../language-pair/model/language-pair.types';
import { LexemeDisplayComponent } from '../../../../chinese/ui/lexeme-display/lexeme-display.component';
import { PinyinKeyboardComponent } from '../../../../chinese/ui/pinyin-keyboard/pinyin-keyboard.component';
import { CardFeedback } from '../../../model/card-interaction.types';
import { getCorrectAnswerLabel } from '../../../lib/utils/card-answer.util';
import { FeedbackWidgetComponent } from '../../../../feedback/components/feedback-widget.component';
import { QuizCardQuestionHeaderComponent } from '../quiz-card-question-header/quiz-card-question-header.component';

/**
 * UI component for keyboard card exercises (typed answer).
 *
 * @remarks
 * Renders a text input for the user to type their answer. Supports multiple
 * input modes: free text, IPA transcription, and Pinyin keyboard.
 *
 * @example
 * ```html
 * <app-keyboard-card
 *   [card]="keyboardCard"
 *   [direction]="'known-to-learning'"
 *   [answerText]="''"
 *   [feedback]="null"
 *   (answerTextChange)="onTextChange($event)"
 *   (checkAnswer)="onCheck()"
 *   (nextCard)="onNext()">
 * </app-keyboard-card>
 * ```
 */
@Component({
  selector: 'app-keyboard-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    LexemeDisplayComponent,
    PinyinKeyboardComponent,
    FeedbackWidgetComponent,
    QuizCardQuestionHeaderComponent,
  ],
  templateUrl: './keyboard-card.component.html',
  styleUrl: './keyboard-card.component.scss',
})
export class KeyboardCardComponent {
  /**
   * The keyboard card to display (typed answer exercise).
   * @remarks
   * Contains a prompt and expected answer for the user to type.
   */
  readonly card = input.required<KeyboardCard>();

  /**
   * Card direction: 'known-to-learning' or 'learning-to-known'.
   * @remarks
   * Overrides the card's default direction for display resolution.
   */
  readonly direction = input<CardDirection>('known-to-learning');

  /**
   * The text entered by the user in the answer field.
   * @remarks
   * Updated via `answerTextChange` output as the user types.
   */
  readonly answerText = input('');

  /**
   * Feedback state: 'correct', 'incorrect', or null.
   * @remarks
   * When set, disables further input and shows visual feedback.
   */
  readonly feedback = input<CardFeedback>(null);

  /**
   * Font size for card content: 'sm', 'md', or 'lg'.
   * @remarks Defaults to 'md'. Affects text and input sizing.
   */
  readonly fontSize = input<'sm' | 'md' | 'lg'>('md');

  /**
   * Emits when the user types in the answer field.
   * @remarks Payload is the current text value.
   */
  readonly answerTextChange = output<string>();

  /**
   * Emits when the user requests answer checking.
   * @remarks
   * Triggered when the user clicks the check answer button.
   */
  readonly checkAnswer = output<void>();

  /**
   * Emits when the user advances to the next card.
   * @remarks
   * Triggered when the user clicks the next card button.
   */
  readonly nextCard = output<void>();

  /**
   * Computed answer mode for the card.
   * @remarks
   * Resolved from the card using `resolveKeyboardAnswerMode`.
   * Determines whether the input accepts free text, IPA, or Pinyin.
   */
  readonly answerMode = computed(() => resolveKeyboardAnswerMode(this.card()));

  /**
   * Whether the answer mode uses IPA transcription input.
   * @remarks
   * True when `answerMode()` is 'ipa'.
   */
  readonly usesIpaInput = computed(() => this.answerMode() === 'ipa');

  /**
   * Whether the answer mode uses the Pinyin keyboard.
   * @remarks
   * True when `answerMode()` is 'pinyin'.
   */
  readonly usesPinyinKeyboard = computed(() => this.answerMode() === 'pinyin');

  /**
   * Computed resolved prompt text for the effective direction.
   * @remarks
   * Uses `effectiveCardDirection` and `resolveKeyboardPrompt` to determine the display text.
   */
  readonly resolvedPrompt = computed(() => {
    const card = this.card();
    const direction = effectiveCardDirection(card.direction, this.direction());
    return resolveKeyboardPrompt(card, direction);
  });

  /**
   * Computed prompt lexeme for the effective direction.
   * @remarks
   * In 'learning-to-known' direction, returns the card's `promptLexeme` as-is.
   * In 'known-to-learning' direction, overrides the primary text with the resolved prompt.
   */
  readonly promptLexeme = computed(() => {
    const card = this.card();
    const direction = effectiveCardDirection(card.direction, this.direction());
    if (direction === 'learning-to-known') {
      return card.promptLexeme;
    }

    return card.promptLexeme?.glossKnown
      ? { ...card.promptLexeme, primary: this.resolvedPrompt() }
      : card.promptLexeme;
  });

  /**
   * Returns the label for the correct answer.
   *
   * @returns The correct answer label, or null if not applicable.
   */
  correctLabel(): string | null {
    return getCorrectAnswerLabel(this.card(), this.direction());
  }
}
