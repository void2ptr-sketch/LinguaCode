/**
 * Barrel export для core подсистемы экспорта/импорта.
 */

export type {
  NormalizedEntity,
  ExtractedEntities,
  ExportAncestors,
  ExportContext,
} from './export-context';
export { runExportPipeline } from './export-pipeline';
export { ExportRegistry } from './export-registry';
export { collectAncestorEntities, ExportAncestorMissingError } from './ancestor-collector';

export type { ImportContext } from './import-context';
export { createImportPreview, runImportPipeline } from './import-pipeline';
export { ImportRegistry, type ImportParser, type ImportValidator } from './import-registry';

export type { EntityAdapter } from './entity-adapter';
export type { FormatAdapter } from './format-adapter';

export {
  orderEntitiesByIds,
  sameEntityId,
  toStringIds,
  dedupeEntitiesById,
} from './entity-ordering';
