/**
 * PDF Format Adapter — обогащение и сериализация данных для PDF-экспорта.
 *
 * @remarks
 * Реализует FormatAdapter<T> интерфейс для PDF-формата.
 * Интегрируется с ExportRegistry для использования в pipeline.
 */

import type { ExportContext } from '../../../../shared/export/core/export-context';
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
   * @returns PDF Blob.
   */
  async serialize(
    enriched: Record<string, unknown>,
    generationOptions?: PdfGenerationOptions,
  ): Promise<Blob> {
    if (!generationOptions || !generationOptions.fontData) {
      throw new Error('fontData is required for PDF generation');
    }

    const course = enriched['course'] as Course;
    const stages = enriched['stages'] as IdeaStage[];
    const lessons = enriched['lessons'] as { id: string; title: string }[];
    const cards = enriched['cards'] as CardEntry[];

    // TODO: Реальная логика сборки cardEntries из lessons/scenarios/cards
    // Для пока используем упрощённую версию
    const cardEntries: CardEntry[] = (cards as CardEntry[]) ?? [];

    return generatePdf(
      course.title,
      stages,
      cardEntries,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      lessons as any,
      generationOptions,
    );
  },
};
