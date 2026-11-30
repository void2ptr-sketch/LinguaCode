/**
 * V5 Import Adapter — конвертация v5 nested в JsonNode для POST /import.
 *
 * @remarks
 * Backend Educational Sharing API принимает v5-документ как JsonNode.
 * Этот адаптер:
 * 1. Добавляет `formatVersion: 5` если отсутствует.
 * 2. Генерирует warnings для detached-корней.
 * 3. Валидирует структуру перед отправкой.
 */

import type { CourseBundleV5 } from './v5.types';
import type { ImportWarning } from '../../types/import.types';

// ──────────────────────────────────────────────
// Build V5 Import Request
// ──────────────────────────────────────────────

/**
 * Конвертирует v5 nested-документ в JsonNode для POST /import.
 *
 * @param bundle — CourseBundleV5.
 * @returns JsonNode-тело запроса.
 */
export function buildV5ImportRequest(bundle: CourseBundleV5): Record<string, unknown> {
  // Гарантируем formatVersion
  const body: Record<string, unknown> = { ...bundle, formatVersion: 5 };
  return body;
}

/**
 * Генерирует warnings для v5-пакета.
 *
 * @param bundle — CourseBundleV5.
 * @returns Массив предупреждений.
 */
export function generateV5Warnings(bundle: CourseBundleV5): ImportWarning[] {
  const warnings: ImportWarning[] = [];

  // Detached root
  if (bundle.root.detached) {
    warnings.push({
      code: 'DETACHED_ROOT',
      message: `Корневой узел «${bundle.root.title}» (${bundle.root.kind}) помечен detached — импорт будет пропущен.`,
      path: '/root',
      nodeKey: bundle.root.ref,
    });
  }

  // Проверка languagePair
  const lp = bundle.course.languagePair;
  if (!lp.known || !lp.learning || lp.known === lp.learning) {
    warnings.push({
      code: 'LANGUAGE_PAIR_INVALID',
      message: 'Языковая пара курса не задана или known === learning.',
      path: '/course/languagePair',
    });
  }

  // Проверка программ
  const programCount = bundle.course.programs?.length ?? 0;
  if (programCount === 0 && bundle.root.kind === 'course') {
    warnings.push({
      code: 'EMPTY_COURSE',
      message: 'Курс не содержит программ.',
      path: '/course/programs',
    });
  }

  // Проверка вложенных структур
  const nestedWarnings = validateNestedStructure(bundle);
  warnings.push(...nestedWarnings);

  return warnings;
}

/**
 * Валидирует вложенную структуру v5-документа.
 *
 * @param bundle — CourseBundleV5.
 * @returns Массив предупреждений валидации.
 */
function validateNestedStructure(bundle: CourseBundleV5): ImportWarning[] {
  const warnings: ImportWarning[] = [];
  const course = bundle.course;

  for (const program of course.programs ?? []) {
    const pRef = program.ref ?? '?';
    if (!program.title) {
      warnings.push({
        code: 'MISSING_TITLE',
        message: `Программа с ref «${pRef}» не имеет названия.`,
        path: `/course/programs[ref=${pRef}]`,
        nodeKey: pRef,
      });
    }

    for (const lesson of program.lessons ?? []) {
      const lRef = lesson.ref ?? '?';
      if (!lesson.title) {
        warnings.push({
          code: 'MISSING_TITLE',
          message: `Урок с ref «${lRef}» не имеет названия.`,
          path: `/course/programs/lessons[ref=${lRef}]`,
          nodeKey: lRef,
        });
      }

      for (const scenario of lesson.scenarios ?? []) {
        const sRef = scenario.ref ?? '?';
        if (!scenario.title) {
          warnings.push({
            code: 'MISSING_TITLE',
            message: `Сценарий с ref «${sRef}» не имеет названия.`,
            path: `/course/programs/lessons/scenarios[ref=${sRef}]`,
            nodeKey: sRef,
          });
        }

        for (const card of scenario.cards ?? []) {
          const cRef = card.ref ?? '?';
          if (!card.title) {
            warnings.push({
              code: 'MISSING_TITLE',
              message: `Карточка с ref «${cRef}» не имеет названия.`,
              path: `/course/programs/lessons/scenarios/cards[ref=${cRef}]`,
              nodeKey: cRef,
            });
          }
        }
      }
    }
  }

  return warnings;
}

/**
 * Определяет root kind по v5-документу.
 *
 * @param bundle — CourseBundleV5.
 * @returns kind корневого узла.
 */
export function resolveV5RootKind(bundle: CourseBundleV5): string {
  return bundle.root.kind;
}

/**
 * Проверяет, совместим ли v5-пакет с целевым узлом.
 *
 * @param bundle — CourseBundleV5.
 * @param targetKind — kind целевого узла (для attach).
 * @returns true если совместим.
 */
export function isV5CompatibleWithTarget(
  bundle: CourseBundleV5,
  targetKind: string | null,
): boolean {
  if (!targetKind) return true; // create-new-course
  return bundle.root.kind === targetKind;
}
