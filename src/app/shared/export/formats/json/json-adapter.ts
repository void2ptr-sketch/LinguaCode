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
import type {
  ExportBundleVersion,
  ExportOptions,
  ExportResult,
  ExportWarning,
} from '../../../../shared/export/types';
import type {
  CourseBundle,
  CourseBundleV1,
  CourseBundleV3,
  CourseBundleV4,
} from '../../../../entities/course/utils/course-bundle.types';
import { transformToV2 } from './coursebundle-v2';
import { transformToV1 } from './coursebundle-v1';
import { transformToV3 } from './coursebundle-v3';
import { transformToV4 } from './coursebundle-v4';
import {
  serializeCourseBundle,
  getExportFileName,
  getScopedJsonFileName,
} from './json-serializers';

/** Обогащённый контекст для JSON экспорта. */
export type JsonEnrichedContext = {
  bundle: Record<string, unknown>;
  version: ExportBundleVersion;
  /** Корневая сущность v3 (для имени файла). */
  rootEntity?: Record<string, unknown>;
  /** Нефатальные предупреждения трансформации (v4). */
  warnings?: ExportWarning[];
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
    const version = options.bundleVersion ?? 'v4';
    const sourceAuthorId = options.sourceAuthorId;
    const warnings: ExportWarning[] = [];

    // Преобразуем ExtractedEntities в CourseBundle
    let bundle: Record<string, unknown>;
    let rootEntity: Record<string, unknown> | undefined;

    if (version === 'v1') {
      bundle = transformToV1(entities as Parameters<typeof transformToV1>[0], {
        sourceAuthorId,
      });
    } else if (version === 'v2') {
      bundle = transformToV2(entities as Parameters<typeof transformToV2>[0], {
        sourceAuthorId,
      });
    } else if (version === 'v3') {
      const v3Bundle = transformToV3(
        entities,
        context.ancestors,
        context.scope,
        context.entityKind,
        context.entityId,
        { sourceAuthorId },
      );
      bundle = v3Bundle as unknown as Record<string, unknown>;
      rootEntity = pickV3RootEntity(v3Bundle);
    } else {
      const v4Bundle = transformToV4(
        entities,
        context.ancestors,
        context.scope,
        context.entityKind,
        context.entityId,
        { sourceAuthorId, warnings },
      );
      bundle = v4Bundle as unknown as Record<string, unknown>;
      rootEntity = pickV4RootEntity(v4Bundle);
    }

    context.enriched = {
      bundle,
      version,
      rootEntity,
      ...(warnings.length > 0 ? { warnings } : {}),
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
    const version = enriched.version;
    const bundle = enriched.bundle as
      CourseBundle | CourseBundleV1 | CourseBundleV3 | CourseBundleV4;

    const blob = serializeCourseBundle(bundle);
    const fileName =
      version === 'v3'
        ? getScopedJsonFileName(
            (bundle as CourseBundleV3).scope,
            enriched.rootEntity ?? pickV3RootEntity(bundle as CourseBundleV3),
          )
        : version === 'v4'
          ? getScopedJsonFileName(
              (bundle as CourseBundleV4).scope,
              enriched.rootEntity ?? pickV4RootEntity(bundle as CourseBundleV4),
            )
          : getExportFileName(version);

    return {
      format: 'json',
      blob,
      fileName,
      ...(enriched.warnings && enriched.warnings.length > 0 ? { warnings: enriched.warnings } : {}),
    };
  },
};

/** Извлекает корневую сущность v4 для имени файла. */
function pickV4RootEntity(bundle: CourseBundleV4): Record<string, unknown> | undefined {
  const program = bundle.course.programs[0];
  const lesson = program?.lessons[0];
  const scenario = lesson?.scenarios[0];
  const card = scenario?.cards[0] ?? bundle.detachedCards?.[0];

  switch (bundle.root.kind) {
    case 'course':
      return bundle.course as unknown as Record<string, unknown>;
    case 'program':
      return program as unknown as Record<string, unknown> | undefined;
    case 'lesson':
      return lesson as unknown as Record<string, unknown> | undefined;
    case 'scenario':
      return scenario as unknown as Record<string, unknown> | undefined;
    case 'card':
      return card as unknown as Record<string, unknown> | undefined;
    default:
      return undefined;
  }
}

/** Извлекает корневую сущность v3 для имени файла. */
function pickV3RootEntity(bundle: CourseBundleV3): Record<string, unknown> | undefined {
  const program = bundle.programs[0];
  const lesson = program?.lessons[0];
  const scenario = lesson?.scenarios[0];
  const card = scenario?.cards[0] ?? bundle.detachedCards?.[0];

  switch (bundle.root.kind) {
    case 'course':
      return bundle.course as unknown as Record<string, unknown>;
    case 'program':
      return program?.program as unknown as Record<string, unknown> | undefined;
    case 'lesson':
      return lesson?.lesson as unknown as Record<string, unknown> | undefined;
    case 'scenario':
      return scenario?.scenario as unknown as Record<string, unknown> | undefined;
    case 'card':
      return card?.card as unknown as Record<string, unknown> | undefined;
    default:
      return undefined;
  }
}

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
