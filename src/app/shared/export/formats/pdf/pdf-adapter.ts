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
 * Парсит JSONB-строку `dataJson` карточки и извлекает kind-specific поля.
 *
 * @remarks
 * Бэкенд возвращает карточки в формате BackendCardDto, где kind-specific
 * данные хранятся в `dataJson` как JSON-строка. Эта функция парсит её
 * и объединяет с flat-полями карточки.
 */
function parseCardDataJson(card: Record<string, unknown>): Record<string, unknown> {
  const dataJson = card['dataJson'];
  if (typeof dataJson === 'string' && dataJson.trim()) {
    try {
      return JSON.parse(dataJson);
    } catch {
      // Если не парсится — возвращаем пустой объект
    }
  }
  // dataJson уже объект (mock data)
  if (typeof dataJson === 'object' && dataJson !== null) {
    return dataJson as Record<string, unknown>;
  }
  return {};
}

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
    const lessons = enriched['lessons'] as { id: string | number; title: string }[];
    const scenarios = enriched['scenarios'] as Record<string, unknown>[];
    const rawCards = enriched['cards'] as Record<string, unknown>[];

    // Строим маппинг: lessonId → lessonTitle
    const lessonIdToTitle = new Map<string, string>();
    for (const lesson of lessons) {
      lessonIdToTitle.set(String(lesson.id), String(lesson.title));
    }

    console.log('[PDF Adapter] lessons:', lessons.map((l: any) => ({ id: l.id, type: typeof l.id, title: l.title })));
    console.log('[PDF Adapter] lessonIdToTitle:', Array.from(lessonIdToTitle.entries()));

    // Строим маппинг: scenario.id → scenario.title
    const scenarioById = new Map<string, { title: string }>();
    for (const scenario of scenarios) {
      scenarioById.set(String(scenario['id']), {
        title: String(scenario['title']),
      });
    }

    // Собираем CardEntry в порядке курса
    const cardEntries: CardEntry[] = [];
    for (const rawCard of rawCards) {
      // Пропускаем невалидные карточки
      if (!rawCard || typeof rawCard !== 'object' || !('kind' in rawCard)) {
        continue;
      }

      const cardLessonId = rawCard['lessonId'];
      const cardScenarioId = rawCard['scenarioId'];

      console.log('[PDF Adapter] card:', {
        id: rawCard['id'],
        lessonId: cardLessonId,
        lessonIdType: typeof cardLessonId,
        scenarioId: cardScenarioId,
        lessonFound: cardLessonId ? lessonIdToTitle.has(String(cardLessonId)) : false,
        scenarioFound: cardScenarioId ? scenarioById.has(String(cardScenarioId)) : false,
      });

      // Парсим dataJson для извлечения kind-specific полей
      const parsedData = parseCardDataJson(rawCard);

      // Обновляем rawCard с распаршенными данными
      const enrichedCard = { ...rawCard, ...parsedData };

      // Fallback: если promptKnown пустой, извлекаем из title
      // Формат title: "Вопрос (X/Y)" — убираем суффикс позиции
      const enrichedCardWithPrompt = enrichedCard as Record<string, unknown>;
      if (!enrichedCardWithPrompt['promptKnown'] || String(enrichedCardWithPrompt['promptKnown']).trim() === '') {
        const title = String(enrichedCardWithPrompt['title'] ?? '');
        // Извлекаем вопрос: убираем суффикс "(X/Y)" в конце
        const questionMatch = title.match(/^(.+?)\s*\(\d+\/\d+\)\s*$/);
        if (questionMatch) {
          enrichedCardWithPrompt['promptKnown'] = questionMatch[1].trim();
        } else {
          enrichedCardWithPrompt['promptKnown'] = title;
        }
      }

      let mapping: { scenarioTitle: string; lessonTitle: string } | undefined;

      // 1. card.scenarioId → scenario.title (education_cards.scenario_id)
      if (cardScenarioId) {
        const scenario = scenarioById.get(String(cardScenarioId));
        if (scenario) {
          const lessonTitle = cardLessonId
            ? (lessonIdToTitle.get(String(cardLessonId)) ?? 'Без урока')
            : 'Без урока';
          mapping = {
            scenarioTitle: scenario.title,
            lessonTitle,
          };
        }
      }

      // 2. card.lessonId → lesson.title (education_cards.lesson_id)
      if (!mapping && cardLessonId) {
        mapping = {
          scenarioTitle: cardScenarioId
            ? (scenarioById.get(String(cardScenarioId))?.title ?? 'Без сценария')
            : 'Без сценария',
          lessonTitle: lessonIdToTitle.get(String(cardLessonId)) ?? 'Без урока',
        };
      }

      if (mapping) {
        cardEntries.push({
          card: enrichedCardWithPrompt as CardEntry['card'],
          scenarioTitle: mapping.scenarioTitle,
          lessonTitle: String(mapping.lessonTitle),
        });
      }
    }

    console.log('[PDF Adapter] cardEntries:', cardEntries.length, 'of', rawCards.length);
    if (cardEntries.length > 0) {
      console.log('[PDF Adapter] cardEntries sample:', JSON.stringify(cardEntries.slice(0, 2).map((e: any) => ({
        cardId: e.card.id,
        kind: e.card.kind,
        title: e.card.title,
        promptKnown: String(e.card.promptKnown).slice(0, 120),
        scenarioTitle: e.scenarioTitle,
        lessonTitle: e.lessonTitle,
      })), null, 2));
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
