/**
 * JSON serializers — сериализация CourseBundle в Blob.
 *
 * @remarks
 * Преобразует CourseBundle v1/v2 в JSON Blob для скачивания.
 * Используется JsonFormatAdapter.serialize().
 */

import type {
  CourseBundle,
  CourseBundleTyped,
  CourseBundleV1,
} from '../../../../entities/course/utils/course-bundle.types';

/** Опции сериализации JSON. */
export type JsonSerializationOptions = {
  /** Индентация JSON (по умолчанию 2 пробела). */
  indentation?: number;
};

/**
 * Сериализует CourseBundle в JSON Blob.
 *
 * @param bundle — CourseBundle v1 или v2.
 * @param options — опции сериализации.
 * @returns Blob с JSON данными.
 */
export function serializeCourseBundle(
  bundle: CourseBundle | CourseBundleV1,
  options: JsonSerializationOptions = {},
): Blob {
  const { indentation = 2 } = options;
  const json = JSON.stringify(bundle, null, indentation);
  return new Blob([json], { type: 'application/json' });
}

/**
 * Определяет имя файла по версии формата.
 *
 * @param version — версия формата (v1 или v2).
 * @param baseName — базовое имя файла (по умолчанию 'export').
 * @returns Имя файла для скачивания.
 */
export function getExportFileName(version: 'v1' | 'v2' = 'v2', baseName = 'export'): string {
  const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const versionSuffix = version === 'v1' ? '-v1' : '';
  return `${baseName}${versionSuffix}-${timestamp}.json`;
}

/**
 * Парсит сырые данные в CourseBundleTyped.
 *
 * @param raw — сырые данные (объект или строка).
 * @returns Распаршенный CourseBundle или null если формат неизвестен.
 */
export function parseCourseBundleRaw(raw: unknown): CourseBundleTyped | null {
  let bundle: Record<string, unknown>;

  if (typeof raw === 'string') {
    try {
      bundle = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return null;
    }
  } else if (typeof raw === 'object' && raw !== null) {
    bundle = raw as Record<string, unknown>;
  } else {
    return null;
  }

  const formatVersion = (bundle as Record<string, unknown>)['formatVersion'] as number | undefined;

  if (formatVersion === 2) {
    return bundle as CourseBundle;
  }

  if (formatVersion === 1) {
    return bundle as CourseBundleV1;
  }

  return null;
}

/**
 * Парсит File/Blob в CourseBundleTyped.
 *
 * @param file — File или Blob объект.
 * @returns Promise<CourseBundleTyped | null>.
 */
export async function parseCourseBundleFile(file: File | Blob): Promise<CourseBundleTyped | null> {
  try {
    const text = await file.text();
    return parseCourseBundleRaw(text);
  } catch {
    return null;
  }
}

/**
 * Проверяет, является ли пакет SCORM-экспортом (не CourseBundle).
 *
 * @remarks
 * SCORM-экспорт может иметь другую структуру — проверяем по наличию специфичных полей.
 *
 * @param bundle — распаршенный пакет.
 * @returns true если это SCORM-экспорт.
 */
export function isScormExport(bundle: CourseBundleTyped): boolean {
  // SCORM-экспорт обычно содержит 'imsmanifest.xml' или 'sco' поля
  // Для CourseBundle таких полей нет
  if ('formatVersion' in bundle) {
    return false;
  }
  return true;
}
