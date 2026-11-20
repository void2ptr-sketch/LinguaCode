import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

import { ExportService } from '../../services/export.service';
import type { ExportImportContext, ExportImportRequestedEvent } from './export-import-panel.types';

/**
 * Universal export/import panel component.
 *
 * Replaces all ad-hoc export/import UI across the application with a single
 * configurable component supporting three rendering modes:
 * - `inline` — compact icon buttons (builder dialogs)
 * - `dialog` — single button opening ExportDialogComponent (course catalog)
 * - `tab` — full tab with headers and sections (content explorer)
 *
 * @remarks
 * Delegates actual export to `ExportService` and import to `ImportDialogService`
 * + `ImportService`. Emits `actionRequested` for parent components that need
 * custom handling (e.g. course builder with bundle import).
 * @see ExportImportContext
 * @see ExportImportRequestedEvent
 */
@Component({
  selector: 'app-export-import-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatDividerModule, MatIconModule, MatTooltipModule],
  templateUrl: './export-import-panel.component.html',
  styleUrl: './export-import-panel.component.scss',
})
export class ExportImportPanelComponent {
  private readonly exportService = inject(ExportService);

  /** Entity kind being exported/imported. */
  readonly entityKind = input.required<ExportImportContext['entityKind']>();
  /** Entity ID (may be empty for new entities). */
  readonly entityId = input.required<ExportImportContext['entityId']>();
  /** Rendering mode. Defaults to 'inline'. */
  readonly mode = input<ExportImportContext['mode']>('inline');
  /** Disable all actions. */
  readonly disabled = input<boolean>(false);
  /** Show import action. */
  readonly showImport = input<boolean>(false);

  /** Emits when an export/import action is requested. */
  readonly actionRequested = output<ExportImportRequestedEvent>();

  /** Whether export actions are available (entity must have an ID). */
  readonly canExport = computed(() => {
    const id = this.entityId();
    return !!id && !this.disabled();
  });

  /** Whether import action is available. */
  readonly canImport = computed(() => {
    return this.showImport() && !this.disabled();
  });

  /** Human-readable label for the entity kind (used in tab mode hints). */
  readonly entityKindLabel = computed(() => {
    const labels: Record<ExportImportContext['entityKind'], string> = {
      course: 'курс',
      program: 'программу',
      lesson: 'урок',
      scenario: 'сценарий',
      card: 'карточку',
    };
    return labels[this.entityKind()];
  });

  /** Handles export action selection. */
  async onExportAction(action: 'pdf-without-hints' | 'pdf-with-hints' | 'json' | 'scorm'): Promise<void> {
    if (!this.canExport()) return;

    if (action === 'scorm') {
      this.actionRequested.emit({ action: 'scorm' });
      return;
    }

    this.actionRequested.emit({ action });
  }

  /** Handles file selection for import. */
  async onImportFile(event: Event): Promise<void> {
    if (!this.canImport()) return;

    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    // For inline mode, emit the file directly
    this.actionRequested.emit({ action: 'import', file });

    // Reset input for re-selection
    input.value = '';
  }
}
