/**
 * Barrel export для core подсистемы экспорта/импорта.
 */

export type { NormalizedEntity, ExtractedEntities, ExportContext } from './export-context';
export { runExportPipeline } from './export-pipeline';
export { ExportRegistry } from './export-registry';

export type { ImportContext } from './import-context';
export { createImportPreview, runImportPipeline } from './import-pipeline';
export { ImportRegistry, type ImportParser, type ImportValidator } from './import-registry';

export type { EntityAdapter } from './entity-adapter';
export type { FormatAdapter } from './format-adapter';
