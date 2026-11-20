import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

import { ExportService } from '../../../shared/export/services/export.service';
import type { ExportAction } from '../../../shared/export/ui/export-dialog/export-dialog.types';

/**
 * Export tab panel for ExplorerDetailComponent.
 *
 * @remarks
 * ExportTabComponent renders export buttons dynamically based on the selected
 * node's kind. It delegates actual export operations to ExportService.
 *
 * Replaces the old export buttons in ExplorerDetailComponent.
 */
@Component({
  selector: 'app-export-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatTooltipModule],
  templateUrl: './export-tab.component.html',
  styleUrl: './export-tab.component.scss',
})
export class ExportTabComponent {
  protected readonly nodeKind = input.required<'course' | 'program' | 'lesson' | 'scenario' | 'card'>();
  protected readonly nodeId = input.required<string>();
  protected readonly acting = input<boolean>(false);

  private readonly exportService = inject(ExportService);

  /** Computed export actions based on node kind. */
  protected readonly exportActions = computed<ExportAction[]>(() => {
    const kind = this.nodeKind();
    const actions: ExportAction[] = [];

    // PDF export is available for all entity kinds
    actions.push({ type: 'pdf', withHints: false });
    actions.push({ type: 'pdf', withHints: true });

    // JSON export for hierarchical entities
    if (kind === 'course' || kind === 'program' || kind === 'lesson' || kind === 'scenario') {
      actions.push({ type: 'json', version: 'v2' });
    }

    return actions;
  });

  /** Handles PDF export without hints. */
  async onExportPdf(withHints: boolean): Promise<void> {
    const kind = this.nodeKind();
    const id = this.nodeId();

    if (kind === 'course') {
      await this.exportService.exportCoursePdf(id, withHints);
    } else {
      await this.exportService.export(kind, id, 'pdf', { includeHints: withHints });
    }
  }

  /** Handles JSON export. */
  async onExportJson(version: 'v1' | 'v2' = 'v2'): Promise<void> {
    const kind = this.nodeKind();
    const id = this.nodeId();

    if (kind === 'course') {
      await this.exportService.exportCourseJson(id, version);
    } else {
      await this.exportService.export(kind, id, 'json', { bundleVersion: version });
    }
  }

  /** Handles SCORM export (placeholder). */
  async onExportScorm(): Promise<void> {
    // TODO: SCORM export implementation
    // For now, show a placeholder message
    alert('SCORM / xAPI — в разработке');
  }
}
