/**
 * JSON Export — barrel export для всех модулей JSON-экспорта.
 *
 * @remarks
 * Объединяет все экспорты JSON-формата в один модуль.
 */

export * from './coursebundle-v4';
export * from './coursebundle-v3';
export * from './coursebundle-v2';
export * from './coursebundle-v1';
export {
  serializeCourseBundle,
  getExportFileName,
  slugifyFileName,
  getScopedJsonFileName,
  parseCourseBundleRaw,
  parseCourseBundleFile,
  isScormExport,
} from './json-serializers';
export type { JsonSerializationOptions, ScopedFileNameScope } from './json-serializers';
export { extractEntitiesFromBundle, parseCourseBundle } from './json-parsers';
export * from './json-adapter';
export { DEFAULT_CRITERIA_POLICY, buildContentImportRequest } from './content-import-adapter';
export type {
  ContentImportAdapterOptions,
  ContentImportBuildResult,
} from './content-import-adapter';
