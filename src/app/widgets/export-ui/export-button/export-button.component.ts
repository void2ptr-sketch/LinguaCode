import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { ExportDialogService } from '../../../shared/export/ui/export-dialog/export-dialog.service';
import type {
  ExportDialogContext,
  ExportAction,
} from '../../../shared/export/ui/export-dialog/export-dialog.types';

/**
 * Universal export button component.
 *
 * @remarks
 * ExportButtonComponent opens the ExportDialog when clicked, allowing the user
 * to choose an export format (PDF, JSON, SCORM). Used in builder dialogs
 * and content explorer.
 *
 * @param entityKind — Kind of the exported entity.
 * @param entityId — ID of the exported entity.
 * @param actions — Dynamic list of export actions.
 */
@Component({
  selector: 'app-export-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule],
  templateUrl: './export-button.component.html',
  styleUrl: './export-button.component.scss',
})
export class ExportButtonComponent {
  readonly entityKind = input.required<'course' | 'program' | 'lesson' | 'scenario' | 'card'>();
  readonly entityId = input.required<string>();
  readonly actions = input.required<ExportAction[]>();

  private readonly exportDialog = inject(ExportDialogService);

  /** Opens the export dialog. */
  async onExport(): Promise<void> {
    const context: ExportDialogContext = {
      entityKind: this.entityKind(),
      exportActions: this.actions(),
      importActions: false,
      data: {},
    };

    const action = await this.exportDialog.open(context);
    if (!action) return;

    // Delegate to parent component's export handler
    // (ExportButtonComponent only opens the dialog; actual export is handled by caller)
    this.dispatchEvent(action);
  }

  /** Dispatches a custom event with the selected action. */
  private dispatchEvent(action: ExportAction): void {
    const event = new CustomEvent<ExportAction>('exportAction', {
      detail: action,
      bubbles: true,
      cancelable: true,
    });
    (this as unknown as HTMLElement).dispatchEvent(event);
  }
}
