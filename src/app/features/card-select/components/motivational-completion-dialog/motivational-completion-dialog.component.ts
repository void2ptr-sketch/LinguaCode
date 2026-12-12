import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import type {
  AttentionItem,
  CompletionDialogAction,
  CompletionLevel,
  MotivationalCompletionDialogData,
} from '../../types';

/** Human-readable level labels. */
const LEVEL_LABELS: Record<CompletionLevel, string> = {
  scenario: 'Сценарий',
  lesson: 'Урок',
  program: 'Программа',
  course: 'Курс',
};

/** Material icon names for each completion level. */
const LEVEL_ICONS: Record<CompletionLevel, string> = {
  scenario: 'play_circle',
  lesson: 'menu_book',
  program: 'route',
  course: 'workspace_premium',
};

/** Material icon names for attention severities. */
const SEVERITY_ICONS: Record<AttentionItem['severity'], string> = {
  high: 'error',
  medium: 'warning',
  info: 'lightbulb',
};

/**
 * Motivational dialog shown when a practice session completes.
 *
 * @remarks
 * Renders session metrics, per-level result blocks, "pay attention" hints and
 * a primary call to action. Closes with a typed `CompletionDialogAction`:
 * `next`, `restart`, `journey`, `catalog`, or `close`.
 */
@Component({
  selector: 'app-motivational-completion-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatDialogModule,
    MatIconModule,
    MatProgressBarModule,
  ],
  templateUrl: './motivational-completion-dialog.component.html',
  styleUrl: './motivational-completion-dialog.component.scss',
})
export class MotivationalCompletionDialogComponent {
  readonly data = inject<MotivationalCompletionDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef =
    inject<MatDialogRef<MotivationalCompletionDialogComponent, CompletionDialogAction>>(
      MatDialogRef,
    );

  readonly summary = this.data.summary;
  readonly levelLabels = LEVEL_LABELS;
  readonly levelIcons = LEVEL_ICONS;
  readonly severityIcons = SEVERITY_ICONS;

  /** Maps the summary next action to a dialog result. */
  nextActionKind(): CompletionDialogAction {
    switch (this.summary.nextAction?.kind) {
      case 'journey':
        return 'journey';
      case 'catalog':
        return 'catalog';
      case 'restart':
        return 'restart';
      case 'next-scenario':
      case 'next-lesson':
      case 'next-program':
        return 'next';
      default:
        return 'close';
    }
  }

  /** Closes the dialog with the given action. */
  action(action: CompletionDialogAction): void {
    this.dialogRef.close(action);
  }

  /** Closes the dialog without a follow-up navigation. */
  close(): void {
    this.dialogRef.close('close');
  }
}
