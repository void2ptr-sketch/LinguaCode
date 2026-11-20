/**
 * JSON Format Adapter — обогащение и сериализация данных для JSON-экспорта.
 *
 * @remarks
 * Реализует FormatAdapter<T> интерфейс для JSON-формата (CourseBundle v1/v2).
 * Интегрируется с ExportRegistry для использования в pipeline.
 *
 * Pipeline:
 * 1. EXTRACT → EntityAdapter.collectDependencyClosure() → ExtractedEntities
 * 2. NORMALIZE → built into collectDependencyClosure
 * 3. ENRICH → transformToV1/V2 → CourseBundle
 * 4. SERIALIZE → JSON.stringify + Blob
 */

import type { FormatAdapter } from '../../../../shared/export/core/format-adapter';
import type { ExportContext } from '../../../../shared/export/core/export-context';
import type { ExportOptions, ExportResult } from '../../../../shared/export/types';
import type { CourseBundle } from '../../../../entities/course/utils/course-bundle.types';
import { transformToV2 } from './coursebundle-v2';
import { transformToV1 } from './coursebundle-v1';
import { serializeCourseBundle, getExportFileName } from './json-serializers';

/** Обогащённый контекст для JSON экспорта. */
export type JsonEnrichedContext = {
  bundle: Record<string, unknown>;
  version: 'v1' | 'v2';
};

/**
 * Адаптер формата JSON для экспорта курсов.
 *
 * @remarks
 * JsonFormatAdapter обогащает данные курса для JSON-экспорта:
 * - Преобразует ExtractedEntities в CourseBundle v1 или v2
 * - Сериализует в JSON Blob
 */
export const JsonFormatAdapter: FormatAdapter<ExportResult> = {
  format: 'json',

  /**
   * Обогащает данные контекста CourseBundle.
   *
   * @param context — контекст экспорта с данными курса.
   * @param options — опции экспорта (bundleVersion: 'v1' | 'v2').
   * @returns обогащённый контекст с CourseBundle.
   */
  enrich(context: ExportContext, options: ExportOptions = {}): ExportContext {
    const { entities } = context;
    const version = options.bundleVersion ?? 'v2';

    // Преобразуем ExtractedEntities в CourseBundle
    let bundle: Record<string, unknown>;

    if (version === 'v1') {
      bundle = transformToV1(entities as Parameters<typeof transformToV1>[0], {
        sourceAuthorId: options['sourceAuthorId'] as string | undefined,
      });
    } else {
      bundle = transformToV2(entities as Parameters<typeof transformToV2>[0], {
        sourceAuthorId: options['sourceAuthorId'] as string | undefined,
      });
    }

    context.enriched = {
      bundle,
      version,
    } as JsonEnrichedContext;

    return context;
  },

  /**
   * Сериализует обогащённые данные в JSON Blob.
   *
   * @param context — обогащённый контекст экспорта.
   * @returns ExportResult с JSON Blob.
   */
  serialize(context: ExportContext): ExportResult {
    const enriched = context.enriched as JsonEnrichedContext;
    const version = enriched.version as 'v1' | 'v2';
    const bundle = enriched.bundle as Record<string, unknown>;

    const blob = serializeCourseBundle(bundle as CourseBundle);
    const fileName = getExportFileName(version);

    return {
      format: 'json',
      blob,
      fileName,
    };
  },
};

/**
 * Регистрирует JSON формат в ExportRegistry.
 *
 * @param registry — ExportRegistry для регистрации.
 */
export function registerJsonFormat(registry: {
  registerFormat: (adapter: FormatAdapter) => void;
}): void {
  registry.registerFormat(JsonFormatAdapter);
}
