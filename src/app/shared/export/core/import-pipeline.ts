/**
 * Импорт-пайплайн: Parse → Validate → Normalize → Persist → Conflict-check.
 *
 * @remarks
 * Orchestrator для импорта. Domain-agnostic — не знает о доменных моделях.
 */

import type { ImportPreview, ImportResult } from '../types';
import type { ImportContext } from './import-context';

/**
 * Создаёт превью импорта из распаршенных данных.
 *
 * @param context — контекст импорта.
 * @returns Превью с количеством сущностей и потенциальными конфликтами.
 */
export function createImportPreview(
  context: ImportContext,
): ImportPreview {
  const entityCounts: Record<string, number> = {
    cards: 0,
    scenarios: 0,
    lessons: 0,
    programs: 0,
    courses: 0,
  };

  for (const entity of context.parsed) {
    const kind = (entity['kind'] as string) || 'unknown';
    if (kind in entityCounts) {
      entityCounts[kind]++;
    }
  }

  const total = Object.values(entityCounts).reduce((sum, count) => sum + count, 0);

  return {
    format: context.format,
    entityCounts: entityCounts as unknown as ImportPreview['entityCounts'],
    conflicts: [],
    totalEntities: total,
  };
}

/**
 * Запускает пайплайн импорта.
 *
 * @param context — контекст импорта.
 * @param validators — валидаторы.
 * @param persisters — персистеры.
 * @returns Результат импорта.
 */
export async function runImportPipeline(
  context: ImportContext,
  validators: ((ctx: ImportContext) => string[])[],
  persisters: ((ctx: ImportContext) => Promise<{ successCount: number; skippedCount: number }>)[],
): Promise<ImportResult> {
  const errors: string[] = [];

  // 1. VALIDATE: запускаем все валидаторы
  for (const validator of validators) {
    const validationErrors = validator(context);
    errors.push(...validationErrors);
  }

  if (errors.length > 0) {
    return { successCount: 0, skippedCount: 0, errors };
  }

  // 2. PERSIST: запускаем все персистеры
  let successCount = 0;
  let skippedCount = 0;

  for (const persister of persisters) {
    try {
      const result = await persister(context);
      successCount += result.successCount;
      skippedCount += result.skippedCount;
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }

  return { successCount, skippedCount, errors };
}
