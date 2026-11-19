/**
 * Экспорт-пайплайн: Extract → Normalize → Enrich → Serialize.
 *
 * @remarks
 * Orchestrator, который координирует работу EntityAdapters и FormatAdapters.
 * Domain-agnostic — не знает о доменных моделях.
 */

import type { ExportFormat, ExportOptions, ExportResult } from '../types';
import type { ExportContext } from './export-context';
import type { EntityAdapter } from './entity-adapter';
import type { FormatAdapter } from './format-adapter';

/** Регистрируемые адаптеры. */
type AdapterRegistry = {
  entities: Map<string, EntityAdapter<unknown>>;
  formats: Map<ExportFormat, FormatAdapter<ExportResult>>;
};

/**
 * Создаёт контекст экспорта.
 */
function createExportContext(
  entityKind: string,
  entityId: string,
  format: ExportFormat,
  options: ExportOptions,
): ExportContext {
  return {
    entityKind: entityKind as ExportContext['entityKind'],
    entityId,
    format,
    options,
    entities: {
      cards: [],
      scenarios: [],
      lessons: [],
      programs: [],
      courses: [],
    },
    enriched: {},
    progress: { percent: 0, status: 'initializing' },
  };
}

/**
 * Запускает пайплайн экспорта.
 *
 * @param registry — реестр адаптеров.
 * @param entityKind — kind корневой сущности.
 * @param entityId — ID корневой сущности.
 * @param format — формат экспорта.
 * @param options — опции экспорта.
 * @param allEntities — все сущности для dependency closure.
 * @returns Результат сериализации.
 */
export async function runExportPipeline(
  registry: AdapterRegistry,
  entityKind: string,
  entityId: string,
  format: ExportFormat,
  options: ExportOptions,
  allEntities: Record<string, unknown[]>,
): Promise<ExportResult> {
  // 1. Создаём контекст
  const context = createExportContext(entityKind, entityId, format, options);

  // 2. EXTRACT: EntityAdapter.collectDependencyClosure
  const entityAdapter = registry.entities.get(entityKind);
  if (!entityAdapter) {
    throw new Error(`Entity adapter not found for kind: ${entityKind}`);
  }

  context.progress = { percent: 10, status: 'extracting', entityKind: entityKind as ExportContext['entityKind'] };
  const extracted = entityAdapter.collectDependencyClosure(entityId, allEntities);
  context.entities = extracted;

  // 3. NORMALIZE: EntityAdapter.normalize (встроено в collectDependencyClosure)
  context.progress = { percent: 30, status: 'normalizing', entityKind: entityKind as ExportContext['entityKind'] };

  // 4. ENRICH: FormatAdapter.enrich
  const formatAdapter = registry.formats.get(format);
  if (!formatAdapter) {
    throw new Error(`Format adapter not found for format: ${format}`);
  }

  context.progress = { percent: 50, status: 'enriching', entityKind: entityKind as ExportContext['entityKind'] };
  const enrichedContext = formatAdapter.enrich(context, options);

  // 5. SERIALIZE: FormatAdapter.serialize
  context.progress = { percent: 80, status: 'serializing', entityKind: entityKind as ExportContext['entityKind'] };
  const result = formatAdapter.serialize(enrichedContext);

  context.progress = { percent: 100, status: 'completed', entityKind: entityKind as ExportContext['entityKind'] };

  return result;
}
