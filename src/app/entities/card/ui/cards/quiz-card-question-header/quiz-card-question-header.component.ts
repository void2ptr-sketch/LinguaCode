import { Component, ChangeDetectionStrategy, computed, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import type { PhoneticLexeme } from '../../../../phonetic/model';
import { LexemeDisplayComponent } from '../../../../chinese/ui/lexeme-display/lexeme-display.component';
import { FeedbackWidgetComponent } from '../../../../feedback/components/feedback-widget.component';
import { resolveQuizQuestionHeaderDisplay } from '../../../lib/utils/quiz-card-question.util';

/**
 * Quiz card question header component. Displays the question title and prompt
 * with optional lexeme display for CJK content.
 * @remarks Supports both rich (lexeme) and plain text display modes.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-quiz-card-question-header',
  imports: [
    MatCardModule,
    MatIconModule,
    MatButtonModule,
    LexemeDisplayComponent,
    FeedbackWidgetComponent,
  ],
  templateUrl: './quiz-card-question-header.component.html',
  styleUrl: './quiz-card-question-header.component.scss',
})
export class QuizCardQuestionHeaderComponent {
  /**
   * Required question title displayed in the header.
   * @remarks
   * Always rendered regardless of display mode.
   */
  readonly title = input.required<string>();

  /**
   * Required question prompt text.
   * @remarks
   * Displayed below the title. Used with `promptLexeme` for CJK phonetic rendering.
   */
  readonly prompt = input.required<string>();

  /**
   * Optional lexeme data for CJK phonetic display.
   * @remarks
   * When provided and `plainText` is false, renders the prompt with tone coloring and romanizations.
   */
  readonly promptLexeme = input<PhoneticLexeme | undefined>();

  /**
   * Whether to render in plain text mode.
   * @remarks
   * When true, skips lexeme display and renders the prompt as plain text.
   */
  readonly plainText = input(false);

  /**
   * Computed display mode based on title and prompt content.
   * @remarks
   * Determines whether to show title-only, prompt-only, or both.
   */
  readonly mode = computed(() => resolveQuizQuestionHeaderDisplay(this.title(), this.prompt()));

  /**
   * Whether to show the bug_report trigger button in the header.
   * @remarks
   * Visible after answer check (correct/incorrect). Emits feedback action.
   */
  readonly feedbackVisible = input(false);

  /**
   * Entity type for the feedback widget (e.g., 'CARD').
   * @remarks
   * Defaults to 'CARD'. Required when feedbackVisible is true.
   */
  readonly entityType = input<string>('CARD');

  /**
   * Entity ID for the feedback widget.
   * @remarks
   * Optional — only needed when feedbackVisible is true and the widget is rendered in the header.
   */
  readonly entityId = input<string | undefined>();

  /**
   * Typed entityType for the feedback widget.
   * @remarks
   * Casts string entityType to the union type expected by FeedbackWidgetComponent.
   */
  readonly entityTypeTyped = computed(
    () => this.entityType() as 'CARD' | 'SCENARIO' | 'LESSON' | 'COURSE' | 'PROGRAM',
  );
}
