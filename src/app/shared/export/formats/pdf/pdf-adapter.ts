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
import { parseIdeaStages, generateDefaultStages, type IdeaStage } from './pdf-enricher';
import { generatePdf, type PdfGenerationOptions } from './pdf-serializers';
import type { Course, Lesson } from '../../../../entities/course/model';
import type { Scenario } from '../../../../entities/scenario/model/scenario.types';

/**
 * Аргументы вызова {@link generatePdf}, собранные из обогащённых данных.
 */
export type PdfGenerationRequest = {
  /** Название курса. */
  courseTitle: string;
  /** Этапы из authoring.idea. */
  stages: IdeaStage[];
  /** Карточки в порядке курса. */
  cardEntries: CardEntry[];
  /** Уроки курса. */
  lessons: readonly Lesson[];
  /** Сценарии курса. */
  scenarios: readonly Scenario[];
  /** Опции генерации (шрифт + подсказки). */
  options: PdfGenerationOptions;
};

/**
 * Собирает аргументы генерации PDF из обогащённых данных.
 *
 * @remarks
 * Выделено из {@link PdfFormatAdapter.serialize} как чистая функция, чтобы
 * контракт (`cardId` в `CardEntry`, `showHints` из `includeHints`) можно было
 * проверить unit-тестом без мока jsPDF. `serialize()` передаёт поля результата
 * в `generatePdf()` без изменений.
 *
 * @param enriched — обогащённые данные из enrich().
 * @param generationOptions — опции генерации PDF (шрифт).
 * @returns аргументы для generatePdf().
 */
export function buildPdfGenerationRequest(
  enriched: Record<string, unknown>,
  generationOptions: PdfGenerationOptions,
): PdfGenerationRequest {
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

  // Строим маппинг: scenario.id → scenario.title
  const scenarioById = new Map<string, { title: string }>();
  for (const scenario of scenarios) {
    scenarioById.set(String(scenario['id']), {
      title: String(scenario['title']),
    });
  }

  // Собираем CardEntry в порядке курса
  const cardEntries: CardEntry[] = [];
  for (let i = 0; i < rawCards.length; i++) {
    // Пропускаем невалидные карточки
    if (!rawCards[i] || typeof rawCards[i] !== 'object' || !('kind' in rawCards[i])) {
      continue;
    }

    const rawCard = rawCards[i];
    const cardLessonId = rawCard['lessonId'];
    const cardScenarioId = rawCard['scenarioId'];

    // Карты уже распаршены CardBackendAdapter — поля promptKnown, optionsLearning и т.д. уже на месте.
    const enrichedCard = rawCard as Record<string, unknown>;

    // Fallback: если promptKnown пустой, извлекаем из title
    // Формат title: "Вопрос (X/Y)" — убираем суффикс позиции
    if (!enrichedCard['promptKnown'] || String(enrichedCard['promptKnown']).trim() === '') {
      const title = String(enrichedCard['title'] ?? '');
      // Извлекаем вопрос: убираем суффикс "(X/Y)" в конце
      const questionMatch = title.match(/^(.+?)\s*\(\d+\/\d+\)\s*$/);
      if (questionMatch) {
        enrichedCard['promptKnown'] = questionMatch[1].trim();
      } else {
        enrichedCard['promptKnown'] = title;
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
      // UUID карточки — стабильный ключ якоря для ссылок оглавления.
      // Fallback `card-${i}` гарантирует уникальность, если id отсутствует.
      const cardId = String(enrichedCard['id'] ?? '') || `card-${i}`;

      cardEntries.push({
        card: enrichedCard as CardEntry['card'],
        scenarioTitle: mapping.scenarioTitle,
        lessonTitle: String(mapping.lessonTitle),
        cardTitle: String(enrichedCard['promptKnown'] ?? enrichedCard['title'] ?? ''),
        cardId,
      });
    }
  }

  // Опции экспорта приходят из enrich(): includeHints включает ответы в PDF.
  const exportOptions = (enriched['options'] ?? {}) as { includeHints?: boolean };

  return {
    courseTitle: course.title,
    stages,
    cardEntries,
    lessons: lessons as unknown as readonly Lesson[],
    scenarios: scenarios as unknown as readonly Scenario[],
    options: {
      ...generationOptions,
      showHints: Boolean(exportOptions.includeHints),
    },
  };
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
  enrich(context: ExportContext, options?: Record<string, unknown>): Record<string, unknown> {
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
      const lessons = context.entities.lessons.map(
        (l) =>
          l.data as { id: string; title: string; scenarioIds?: readonly string[]; order: number },
      );
      const scenarios = context.entities.scenarios.map(
        (s) => s.data as { id: string; title: string },
      );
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

    const request = buildPdfGenerationRequest(enriched, generationOptions);

    const blob = await generatePdf(
      request.courseTitle,
      request.stages,
      request.cardEntries,
      request.lessons,
      request.scenarios,
      request.options,
    );

    return {
      format: 'pdf',
      blob,
      fileName: `${request.courseTitle ?? 'export'}.pdf`,
    };
  },
};
