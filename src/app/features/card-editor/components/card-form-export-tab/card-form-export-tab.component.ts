import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';

/**
 * Export tab for card editing.
 *
 * @remarks
 * Provides export actions stubs for the card form. Buttons display a
 * confirmation snackbar to signal the action has been registered.
 */
@Component({
  selector: 'app-card-form-export-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule],
  templateUrl: './card-form-export-tab.component.html',
  styleUrl: './card-form-export-tab.component.scss',
})
export class CardFormExportTabComponent {
  private readonly snackBar = inject(MatSnackBar);

  /**
   * Stub handler for PDF export without hints.
   *
   * @remarks
   * Shows a confirmation snackbar. Replace with real PDF generation.
   */
  onExportPdfWithoutHints(): void {
    this.snackBar.open('Экспорт PDF без подсказок — в разработке', 'Закрыть', {
      duration: 3000,
    });
  }

  /**
   * Stub handler for PDF export with answers.
   *
   * @remarks
   * Shows a confirmation snackbar. Replace with real PDF generation.
   */
  onExportPdfWithAnswers(): void {
    this.snackBar.open('Экспорт PDF с ответами — в разработке', 'Закрыть', {
      duration: 3000,
    });
  }
}
