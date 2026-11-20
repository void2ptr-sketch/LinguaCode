/**
 * ExportImportPanel — universal export/import panel component.
 *
 * @remarks
 * Заменяет все разрозненные UI экспорта/импорта единым компонентом
 * с тремя режимами рендеринга: inline, dialog, tab.
 */

export { ExportImportPanelComponent } from './export-import-panel.component';
export type {
  ExportImportMode,
  ExportImportEntityKind,
  ExportImportAction,
  ExportImportContext,
  ExportImportRequestedEvent,
} from './export-import-panel.types';
