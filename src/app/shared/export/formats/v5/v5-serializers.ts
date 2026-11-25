/**
 * V5 Serializers — парсинг и сериализация CourseBundle v5.
 *
 * @remarks
 * V5-формат — nested-документ с `ref` вместо numeric ID.
 * Формат определяется по nested-структуре: `root`, `course` с `programs`,
 * `languagePair`. Поле `formatVersion` не обязательно — бэкенд может не
 * добавлять его в ответ.
 */

import type { CourseBundleV5 } from './v5.types';

// ──────────────────────────────────────────────
// Parsing
// ──────────────────────────────────────────────

/**
 * Проверяет, является ли объект v5-пакетом.
 *
 * @param raw — проверяемый объект.
 * @returns true если formatVersion === 5.
 */
export function isV5Bundle(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const bundle = raw as Record<string, unknown>;
  return bundle['formatVersion'] === 5;
}

/**
 * Парсит ответ EducationalSharingService в CourseBundleV5.
 *
 * @param response — ответ API (ObjectResponse { data }).
 * @returns CourseBundleV5 или null если формат неизвестен.
 */
export function parseV5Bundle(response: { data?: unknown }): CourseBundleV5 | null {
  if (!response || typeof response !== 'object') return null;

  const data = (response as Record<string, unknown>)['data'];
  if (data === undefined || data === null) return null;

  if (typeof data === 'string') {
    try {
      const parsed = JSON.parse(data) as Record<string, unknown>;
      return validateV5Bundle(parsed);
    } catch {
      return null;
    }
  }

  if (typeof data === 'object') {
    return validateV5Bundle(data as Record<string, unknown>);
  }

  return null;
}

/**
 * Парсит сырые данные в CourseBundleV5.
 *
 * @param raw — сырые данные (объект или строка).
 * @returns CourseBundleV5 или null.
 */
export function parseV5Raw(raw: unknown): CourseBundleV5 | null {
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      return validateV5Bundle(parsed);
    } catch {
      return null;
    }
  }

  if (typeof raw === 'object' && raw !== null) {
    return validateV5Bundle(raw as Record<string, unknown>);
  }

  return null;
}

/**
 * Валидирует структуру v5-документа.
 *
 * @remarks
 * v5-документ определяется по наличию nested-структуры: `root`, `course`
 * с `programs`, `languagePair`. Поле `formatVersion` не обязательно —
 * бэкенд может не добавлять его в ответ.
 *
 * @param raw — распаршенный объект.
 * @returns CourseBundleV5 или null если валидация не прошла.
 */
function validateV5Bundle(raw: Record<string, unknown>): CourseBundleV5 | null {
  // Бэкенд может не добавлять formatVersion — определяем по структуре
  // v5: nested course → programs → lessons → scenarios → cards
  // v4: flat массивы courses[], programs[], lessons[]
  const course = raw['course'] as Record<string, unknown> | undefined;
  if (!course || typeof course !== 'object') return null;

  // programs внутри course (не на верхнем уровне)
  if (!Array.isArray(course['programs'])) return null;
  if (!course['ref'] || !course['title']) return null;
  if (!course['languagePair'] || typeof course['languagePair'] !== 'object') return null;

  // Проверка nested-структуры: первый program должен иметь lessons
  const programs = course['programs'] as unknown[];
  if (programs.length > 0) {
    const firstProgram = programs[0] as Record<string, unknown>;
    if (!Array.isArray(firstProgram['lessons'])) return null;
  }

  // root/scope могут отсутствовать или быть строкой (бэкенд: scope: "course")
  // root может содержать только ref (без title)
  const root = raw['root'] as Record<string, unknown> | undefined;
  if (root) {
    if (!root['ref']) return null;
  }

  return raw as unknown as CourseBundleV5;
}

/**
 * Проверяет, является ли объект v4-пакетом (flat format).
 *
 * @param raw — проверяемый объект.
 * @returns true если это v4-формат.
 */
export function isV4Bundle(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const bundle = raw as Record<string, unknown>;
  return Array.isArray(bundle['courses']) || Array.isArray(bundle['programs']);
}

// ──────────────────────────────────────────────
// Serialization
// ──────────────────────────────────────────────

/**
 * Сериализует CourseBundleV5 в JSON Blob.
 *
 * @param bundle — CourseBundleV5.
 * @param options — опции сериализации.
 * @returns Blob с JSON данными.
 */
export function serializeV5Bundle(
  bundle: CourseBundleV5,
  options: { indentation?: number } = {},
): Blob {
  const { indentation = 2 } = options;
  const json = JSON.stringify(bundle, null, indentation);
  return new Blob([json], { type: 'application/json' });
}

/**
 * Определяет root kind по структуре v5-документа.
 *
 * @param bundle — CourseBundleV5.
 * @returns kind корневого узла.
 */
export function getV5RootKind(bundle: CourseBundleV5): string {
  return bundle.root.kind;
}

/**
 * Строит имя файла для v5-экспорта.
 *
 * @param scope — область экспорта.
 * @param date — дата для суффикса.
 * @returns имя файла.
 */
export function getV5ExportFileName(
  scope: { kind: string; title: string },
  date: Date = new Date(),
): string {
  const timestamp = date.toISOString().slice(0, 10).replace(/-/g, '');
  const slug = slugifyFileName(scope.title);
  return `${scope.kind}-${slug || 'export'}-v5-${timestamp}.json`;
}

/**
 * Санитизирует значение для использования в имени файла.
 *
 * @param value — исходное значение.
 * @returns безопасный slug.
 */
function slugifyFileName(value: string): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}
