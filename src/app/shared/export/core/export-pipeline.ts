/**
 * Экспорт-пайплайн: Extract → Normalize → Enrich → Serialize.
 *
 * @remarks
 * Orchestrator, который координирует работу EntityAdapters и FormatAdapters.
 * Domain-agnostic — не знает о доменных моделях.
 */

import type { ExportEntityKind, ExportFormat, ExportOptions, ExportResult } from '../types';
import type { ExportContext } from './export-context';
import { ExportRegistry } from './export-registry';
import { collectAncestorEntities } from './ancestor-collector';

/** Путь к шрифту относительно корня проекта (public/). */
const FONT_PATH = 'assets/fonts/DejaVuSansCondensed.ttf';

/**
 * Создаёт контекст экспорта.
 */
function createExportContext(
  entityKind: ExportEntityKind,
  entityId: string,
  format: ExportFormat,
  options: ExportOptions,
): ExportContext {
  return {
    entityKind,
    entityId,
    format,
    options,
    scope: options.scope,
    ancestors: {},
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
 * @param registry — реестр адаптеров (ExportRegistry instance).
 * @param entityKind — kind корневой сущности.
 * @param entityId — ID корневой сущности.
 * @param format — формат экспорта.
 * @param options — опции экспорта.
 * @param allEntities — все сущности для dependency closure.
 * @returns Результат сериализации.
 */
export async function runExportPipeline(
  registry: ExportRegistry,
  entityKind: ExportEntityKind,
  entityId: string,
  format: ExportFormat,
  options: ExportOptions,
  allEntities: Record<string, readonly unknown[]>,
): Promise<ExportResult> {
  // 1. Создаём контекст
  const context = createExportContext(entityKind, entityId, format, options);

  // 2. EXTRACT: EntityAdapter.collectDependencyClosure
  const entityAdapter = registry.getEntity(entityKind);
  if (!entityAdapter) {
    throw new Error(`Entity adapter not found for kind: ${entityKind}`);
  }

  context.progress = { percent: 10, status: 'extracting', entityKind };
  const extracted = entityAdapter.collectDependencyClosure(entityId, allEntities);
  context.entities = extracted;

  // 3. ANCESTORS: для node-scoped JSON v3 и v4. PDF и v1/v2 не читают
  //    `context.ancestors`, поэтому их поведение не меняется.
  const bundleVersion = options.bundleVersion ?? 'v4';
  if (format === 'json' && (bundleVersion === 'v3' || bundleVersion === 'v4')) {
    context.ancestors = collectAncestorEntities(entityKind, entityId, allEntities, context.scope);
  }

  // 4. NORMALIZE: EntityAdapter.normalize (встроено в collectDependencyClosure)
  context.progress = { percent: 30, status: 'normalizing', entityKind };

  // 5. ENRICH: FormatAdapter.enrich
  const formatAdapter = registry.getFormat(format);
  if (!formatAdapter) {
    throw new Error(`Format adapter not found for format: ${format}`);
  }

  context.progress = { percent: 50, status: 'enriching', entityKind };
  const enrichedContext = formatAdapter.enrich(context, options);

  // 6. SERIALIZE: FormatAdapter.serialize
  context.progress = { percent: 80, status: 'serializing', entityKind };

  // Для PDF загружаем шрифт и передаём generationOptions
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let generationOptions: any | undefined;
  if (format === 'pdf') {
    try {
      const fontUrl = `${FONT_PATH}`;
      const fontResponse = await fetch(fontUrl);
      const fontArrayBuffer = await fontResponse.arrayBuffer();
      const fontBase64 = arrayBufferToBase64(fontArrayBuffer);
      generationOptions = { fontData: fontBase64 };
    } catch {
      throw new Error('Не удалось загрузить шрифт для PDF-экспорта');
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const result = await formatAdapter.serialize(enrichedContext as any, generationOptions);

  context.progress = { percent: 100, status: 'completed', entityKind };

  return result;
}

/**
 * Конвертирует ArrayBuffer в base64-строку.
 */
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}
