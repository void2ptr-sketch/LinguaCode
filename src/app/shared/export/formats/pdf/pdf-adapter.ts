/**
 * PDF Format Adapter — обогащение и сериализация данных для PDF-экспорта.
 *
 * @remarks
 * Реализует FormatAdapter<T> интерфейс для PDF-формата.
 * Интегрируется с ExportRegistry для использования в pipeline.
 */

import type { ExportContext } from '../../../../shared/export/core/export-context';
import type { ExportResult } from '../../../../shared/export/types/export.types';
import type { CardEntry } from './pdf-serializers';
import {
  parseIdeaStages,
  generateDefaultStages,
  type IdeaStage,
} from './pdf-enricher';
import { generatePdf, type PdfGenerationOptions } from './pdf-serializers';
import type { Course } from '../../../../entities/course/model';

/**
 * Адаптер формата PDF для экспорта курсов.
 *
 * @remarks
 * PdfFormatAdapter обогащает данные курса для PDF-экспорта:
 * - Парсит authoring.idea для оглавления
 * - Собирает карточки в порядке курса
 * - Генерирует PDF Blob
 */
export const PdfFormatAdapter = {
  format: 'pdf',

  /**
   * Обогащает данные курса для PDF-экспорта.
   *
   * @param context — контекст экспорта с данными курса.
   * @param options — опции экспорта.
   * @returns обогащённые данные для сериализации.
   */
  enrich(
    context: ExportContext,
    options?: Record<string, unknown>,
  ): Record<string, unknown> {
    // ExtractedEntities использует множественное число: courses, lessons, scenarios, cards
    // Каждый элемент — NormalizedEntity { id, kind, data }
    const courses = context.entities.courses;
    if (!courses || courses.length === 0) {
      throw new Error('Course is required for PDF export');
    }
    const course = courses[0].data as Course;

    // Парсим этапы из authoring.idea
    const idea = course.authoring?.idea ?? '';
    let stages: IdeaStage[] = parseIdeaStages(idea);

    // Если stages пустые — генерируем из структуры курса
    if (stages.length === 0) {
      const lessons = context.entities.lessons.map((l) => l.data as { id: string; title: string; scenarioIds?: readonly string[]; order: number });
      const scenarios = context.entities.scenarios.map((s) => s.data as { id: string; title: string });
      stages = generateDefaultStages(lessons, scenarios);
    }

    return {
      course,
      stages,
      lessons: context.entities.lessons.map((l) => l.data),
      scenarios: context.entities.scenarios.map((s) => s.data),
      cards: context.entities.cards.map((c) => c.data),
      options,
    };
  },

  /**
   * Сериализует обогащённые данные в PDF Blob.
   *
   * @param enriched — обогащённые данные из enrich().
   * @param generationOptions — опции генерации PDF (шрифт и др.).
   * @returns ExportResult с PDF Blob.
   */
  async serialize(
    enriched: Record<string, unknown>,
    generationOptions?: PdfGenerationOptions,
  ): Promise<ExportResult> {
    if (!generationOptions || !generationOptions.fontData) {
      throw new Error('fontData is required for PDF generation');
    }

    const course = enriched['course'] as Course;
    const stages = enriched['stages'] as IdeaStage[];
    const lessons = enriched['lessons'] as { id: string; title: string; scenarioIds?: readonly string[] }[];
    const scenarios = enriched['scenarios'] as { id: string; title: string; cardSource?: { mode: string; cardIds?: readonly string[] } }[];
    const rawCards = enriched['cards'] as Record<string, unknown>[];

    // Строим маппинг: lessonId → lessonTitle
    const lessonMap = new Map<string, string>();
    for (const lesson of lessons) {
      lessonMap.set(lesson.id, lesson.title);
    }

    // Строим маппинг: scenarioId → { title, lessonTitle }
    const scenarioInfo = new Map<string, { title: string; lessonTitle: string }>();
    for (const lesson of lessons) {
      const lessonTitle = lesson.title;
      for (const scenarioId of lesson.scenarioIds ?? []) {
        const scenario = scenarios.find((s) => String(s.id) === String(scenarioId));
        if (scenario) {
          scenarioInfo.set(String(scenarioId), {
            title: scenario.title,
            lessonTitle,
          });
        }
      }
    }

    // Строим маппинг: cardId → { scenarioTitle, lessonTitle }
    const cardToScenario = new Map<string, { scenarioTitle: string; lessonTitle: string }>();
    for (const [scenarioId, info] of scenarioInfo) {
      const scenario = scenarios.find((s) => String(s.id) === scenarioId);
      const cardIds = scenario?.cardSource?.mode === 'fixed' || scenario?.cardSource?.mode === 'snapshot'
        ? (scenario.cardSource?.cardIds ?? [])
        : [];
      // cardIds может быть undefined — пропускаем если нет
      if (!cardIds) continue;
      for (const cardId of cardIds) {
        cardToScenario.set(String(cardId), {
          scenarioTitle: info.title,
          lessonTitle: info.lessonTitle,
        });
      }
    }

    // Собираем CardEntry в порядке курса
    const cardEntries: CardEntry[] = [];
    for (const rawCard of rawCards) {
      // Пропускаем невалидные карточки (undefined, null, без kind)
      if (!rawCard || typeof rawCard !== 'object' || !('kind' in rawCard)) {
        continue;
      }

      const cardId = (rawCard as { id?: string }).id;
      let mapping = cardId ? cardToScenario.get(String(cardId)) : undefined;

      // Fallback: если карточка не найдена в cardToScenario (cardIds отсутствует
      // в сценарии или cardSource.mode !== fixed/snapshot), ищем сценарий по card.scenarioId
      if (!mapping && cardId) {
        const card = rawCard as { scenarioId?: string };
        if (card.scenarioId) {
          const fallbackScenario = scenarios.find((s) => String(s.id) === String(card.scenarioId));
          if (fallbackScenario) {
            const fallbackLesson = lessons.find((l) =>
              (l.scenarioIds ?? []).includes(String(fallbackScenario.id)),
            );
            mapping = {
              scenarioTitle: fallbackScenario.title ?? 'Без названия',
              lessonTitle: fallbackLesson?.title ?? 'Без урока',
            };
          }
        }
      }

      if (mapping) {
        cardEntries.push({
          card: rawCard as CardEntry['card'],
          scenarioTitle: mapping.scenarioTitle,
          lessonTitle: mapping.lessonTitle,
        });
      }
    }

    const blob = await generatePdf(
      course.title,
      stages,
      cardEntries,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      lessons as any,
      generationOptions,
    );

    return {
      format: 'pdf',
      blob,
      fileName: `${course.title ?? 'export'}.pdf`,
    };
  },
};
