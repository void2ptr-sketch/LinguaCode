/**
 * JSON serializers — сериализация CourseBundle в Blob.
 *
 * @remarks
 * Преобразует CourseBundle v1/v2/v3 в JSON Blob для скачивания.
 * Используется JsonFormatAdapter.serialize().
 */

import type {
  CourseBundle,
  CourseBundleTyped,
  CourseBundleV1,
  CourseBundleV3,
  CourseBundleV4,
} from '../../../../entities/course/utils/course-bundle.types';

/** Опции сериализации JSON. */
export type JsonSerializationOptions = {
  /** Индентация JSON (по умолчанию 2 пробела). */
  indentation?: number;
};

/**
 * Сериализует CourseBundle в JSON Blob.
 *
 * @param bundle — CourseBundle v1, v2 или v3.
 * @param options — опции сериализации.
 * @returns Blob с JSON данными.
 */
export function serializeCourseBundle(
  bundle: CourseBundle | CourseBundleV1 | CourseBundleV3 | CourseBundleV4,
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
export function getExportFileName(
  version: 'v1' | 'v2' | 'v3' | 'v4' | 'v5' = 'v2',
  baseName = 'export',
): string {
  const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const versionSuffix = version === 'v1' ? '-v1' : '';
  return `${baseName}${versionSuffix}-${timestamp}.json`;
}

/**
 * Санитизирует значение для использования в имени файла.
 *
 * @remarks
 * Lowercase, только `[a-z0-9-]`, схлопывает повторы дефисов, максимум 48
 * символов. Не-ASCII символы (например, кириллица) удаляются — для таких
 * значений срабатывает следующий fallback.
 *
 * @param value — исходное значение (slug, title или id).
 * @returns безопасный slug или пустая строка.
 */
export function slugifyFileName(value: string): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/** Минимальная форма scope для имени файла (совместима с ExportScope/CourseBundleScope). */
export type ScopedFileNameScope = {
  /** Kind корневого узла. */
  kind: string;
  /** ID корневого узла (v1/v2/v3). */
  id?: string;
  /** File-local ref корневого узла (v4). */
  ref?: string;
  /** Отображаемое название корневого узла. */
  title: string;
};

/**
 * Строит node-scoped имя JSON-файла: `<kind>-<slug|id>-<YYYYMMDD>.json`.
 *
 * @remarks
 * Приоритет slug: `rootEntity.slug` → ASCII-slug из `root.title` →
 * санитизированный `root.id` → `export`.
 *
 * @param scope — область экспорта (kind/id/title).
 * @param rootEntity — корневая сущность (для `slug`).
 * @param date — дата для суффикса (по умолчанию — текущая, UTC).
 * @returns имя файла для скачивания.
 */
export function getScopedJsonFileName(
  scope: ScopedFileNameScope,
  rootEntity?: Record<string, unknown> | null,
  date: Date = new Date(),
): string {
  const candidates = [
    slugifyFileName(String(rootEntity?.['slug'] ?? '')),
    slugifyFileName(String(scope.title ?? rootEntity?.['title'] ?? '')),
    slugifyFileName(String(rootEntity?.['id'] ?? scope.id ?? scope.ref ?? '')),
  ];
  const slug = candidates.find((candidate) => candidate.length > 0) ?? 'export';
  const timestamp = date.toISOString().slice(0, 10).replace(/-/g, '');
  return `${scope.kind}-${slug}-${timestamp}.json`;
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

  if (formatVersion === 5) {
    return bundle as unknown as CourseBundleV4;
  }

  if (formatVersion === 4) {
    return bundle as unknown as CourseBundleV4;
  }

  if (formatVersion === 3) {
    return bundle as unknown as CourseBundleV3;
  }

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
