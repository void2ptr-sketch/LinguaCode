/**
 * PDF Format Adapter — обогащение и сериализация данных для PDF-экспорта.
 *
 * @remarks
 * Реализует FormatAdapter<T> интерфейс для PDF-формата.
 * Интегрируется с ExportRegistry для использования в pipeline.
 *
 * Адаптер root-agnostic: PDF генерируется для любого узла иерархии
 * (course/program/lesson/scenario/card), а содержимое ограничивается
 * `ExportScope` и фактически извлечённым поддеревом.
 */

import type { ExportContext } from '../../../../shared/export/core/export-context';
import type {
  ExportEntityKind,
  ExportResult,
  ExportScope,
} from '../../../../shared/export/types/export.types';
import type { CardEntry, PdfTocLesson } from './pdf-serializers';
import { parseIdeaStages, generateDefaultStages, type IdeaStage } from './pdf-enricher';
import { buildPdfTocSections, generatePdf, type PdfGenerationOptions } from './pdf-serializers';
import type { Course, Lesson } from '../../../../entities/course/model';
import type { Scenario } from '../../../../entities/scenario/model/scenario.types';

/**
 * Аргументы вызова {@link generatePdf}, собранные из обогащённых данных.
 */
export type PdfGenerationRequest = {
  /** Заголовок документа (курс/программа/урок/сценарий/карточка). */
  documentTitle: string;
  /** Название курса (совместимость; равен documentTitle). */
  courseTitle: string;
  /** Kind корневого узла. */
  rootKind: ExportEntityKind;
  /** Область экспорта (корневой узел + предки). */
  scope?: ExportScope;
  /** Этапы из authoring.idea. */
  stages: IdeaStage[];
  /** Карточки в порядке документа. */
  cardEntries: CardEntry[];
  /** Доступные уроки. */
  lessons: readonly Lesson[];
  /** Доступные сценарии. */
  scenarios: readonly Scenario[];
  /** Универсальная модель оглавления. */
  sections: PdfTocLesson[];
  /** Опции генерации (шрифт + подсказки). */
  options: PdfGenerationOptions;
  /** Имя файла для скачивания. */
  fileName: string;
};

/**
 * Санитизирует заголовок для использования в имени файла.
 *
 * @remarks
 * Заменяет недопустимые в файловых системах символы, схлопывает пробелы.
 * Для обычных названий (без запрещённых символов) результат не меняется —
 * поведение имени файла курса сохраняется.
 *
 * @param title — заголовок документа.
 * @returns безопасное имя файла без расширения.
 */
export function sanitizePdfFileName(title: string): string {
  const cleaned = String(title ?? '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > 0 ? cleaned : 'export';
}

/**
 * Собирает аргументы генерации PDF из обогащённых данных.
 *
 * @remarks
 * Выделено из {@link PdfFormatAdapter.serialize} как чистая функция, чтобы
 * контракт (`cardId` в `CardEntry`, `showHints` из `includeHints`, заголовок
 * документа и имя файла) можно было проверить unit-тестом без мока jsPDF.
 * `serialize()` передаёт поля результата в `generatePdf()` без изменений.
 *
 * @param enriched — обогащённые данные из enrich().
 * @param generationOptions — опции генерации PDF (шрифт).
 * @returns аргументы для generatePdf().
 */
export function buildPdfGenerationRequest(
  enriched: Record<string, unknown>,
  generationOptions: PdfGenerationOptions,
): PdfGenerationRequest {
  const course = enriched['course'] as Course | undefined;
  const scope = enriched['scope'] as ExportScope | undefined;
  const root = enriched['root'] as Record<string, unknown> | undefined;
  const rootKind =
    (enriched['rootKind'] as ExportEntityKind | undefined) ?? scope?.kind ?? 'course';

  const lessons =
    (enriched['lessons'] as { id: string | number; title: string }[] | undefined) ?? [];
  const scenarios = (enriched['scenarios'] as Record<string, unknown>[] | undefined) ?? [];
  const rawCards = (enriched['cards'] as Record<string, unknown>[] | undefined) ?? [];

  // Заголовок документа: scope → корневая сущность → курс → fallback.
  const explicitTitle = String(enriched['documentTitle'] ?? '').trim();
  const scopeTitle = String(scope?.title ?? '').trim();
  const rootTitle = String(root?.['title'] ?? '').trim();
  const documentTitle = explicitTitle || scopeTitle || rootTitle || course?.title || 'Экспорт';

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

  // Названия предков из scope — fallback для карточек без lessonId/scenarioId.
  const scopeScenarioTitle =
    scope?.kind === 'scenario' ? scope.title : scope?.ancestors?.scenario?.title;
  const scopeLessonTitle = scope?.kind === 'lesson' ? scope.title : scope?.ancestors?.lesson?.title;

  // Собираем CardEntry в порядке документа. Карточки НИКОГДА не отбрасываются:
  // при отсутствии lessonId/scenarioId используются уровни из scope.
  const cardEntries: CardEntry[] = [];
  for (let i = 0; i < rawCards.length; i++) {
    // Пропускаем только невалидные объекты (не карточки).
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

    const resolvedScenarioTitle = cardScenarioId
      ? scenarioById.get(String(cardScenarioId))?.title
      : undefined;
    const resolvedLessonTitle = cardLessonId
      ? lessonIdToTitle.get(String(cardLessonId))
      : undefined;

    const scenarioTitle = resolvedScenarioTitle || scopeScenarioTitle || 'Без сценария';
    const lessonTitle = resolvedLessonTitle || scopeLessonTitle || 'Без урока';

    // UUID карточки — стабильный ключ якоря для ссылок оглавления.
    // Fallback `card-${i}` гарантирует уникальность, если id отсутствует.
    const cardId = String(enrichedCard['id'] ?? '') || `card-${i}`;

    cardEntries.push({
      card: enrichedCard as CardEntry['card'],
      scenarioTitle,
      lessonTitle,
      cardTitle: String(enrichedCard['promptKnown'] ?? enrichedCard['title'] ?? ''),
      cardId,
    });
  }

  const sections = buildPdfTocSections(
    cardEntries,
    lessons as unknown as readonly Lesson[],
    scenarios as unknown as readonly Scenario[],
    scope,
  );

  // Опции экспорта приходят из enrich(): includeHints включает ответы в PDF.
  const exportOptions = (enriched['options'] ?? {}) as { includeHints?: boolean };

  return {
    documentTitle,
    courseTitle: documentTitle,
    rootKind,
    scope,
    stages: (enriched['stages'] as IdeaStage[] | undefined) ?? [],
    cardEntries,
    lessons: lessons as unknown as readonly Lesson[],
    scenarios: scenarios as unknown as readonly Scenario[],
    sections,
    options: {
      ...generationOptions,
      showHints: Boolean(exportOptions.includeHints),
    },
    fileName: `${sanitizePdfFileName(documentTitle)}.pdf`,
  };
}

/**
 * Выбирает корневую сущность из контекста по её kind.
 */
function pickRootEntity(context: ExportContext): Record<string, unknown> | undefined {
  switch (context.entityKind) {
    case 'course':
      return context.entities.courses?.[0]?.data;
    case 'program':
      return context.entities.programs?.[0]?.data;
    case 'lesson':
      return context.entities.lessons?.[0]?.data;
    case 'scenario':
      return context.entities.scenarios?.[0]?.data;
    case 'card':
      return context.entities.cards?.[0]?.data;
    default:
      return undefined;
  }
}

/**
 * Адаптер формата PDF для экспорта любого узла иерархии.
 *
 * @remarks
 * PdfFormatAdapter обогащает данные для PDF-экспорта:
 * - Парсит authoring.idea для оглавления (только если есть курс)
 * - Собирает карточки в порядке документа
 * - Строит универсальную модель секций/оглавления
 * - Генерирует PDF Blob
 */
export const PdfFormatAdapter = {
  format: 'pdf',

  /**
   * Обогащает данные для PDF-экспорта.
   *
   * @param context — контекст экспорта с извлечёнными сущностями.
   * @param options — опции экспорта.
   * @returns обогащённые данные для сериализации.
   */
  enrich(context: ExportContext, options: Record<string, unknown> = {}): Record<string, unknown> {
    // Курс опционален: для program/lesson/scenario/card-корней его нет.
    const course = context.entities.courses?.[0]?.data as Course | undefined;
    const scope = context.scope ?? (options['scope'] as ExportScope | undefined);
    const root = pickRootEntity(context);

    const lessons = context.entities.lessons.map((l) => l.data as unknown as Lesson);
    const scenarios = context.entities.scenarios.map((s) => s.data as unknown as Scenario);
    const cards = context.entities.cards.map((c) => c.data);

    const rootTitle =
      String(scope?.title ?? '').trim() ||
      String((root as { title?: unknown } | undefined)?.title ?? '') ||
      course?.title ||
      'Экспорт';

    // Этапы из authoring.idea имеют смысл только для курса. Для не-course
    // корней строим их из доступных уроков (или оставляем пустыми).
    let stages: IdeaStage[] = [];
    if (course) {
      stages = parseIdeaStages(course.authoring?.idea ?? '');
      if (stages.length === 0) {
        stages = generateDefaultStages(
          lessons as unknown as Parameters<typeof generateDefaultStages>[0],
          scenarios,
        );
      }
    } else if (lessons.length > 0) {
      stages = generateDefaultStages(
        lessons as unknown as Parameters<typeof generateDefaultStages>[0],
        scenarios,
      );
    }

    return {
      course,
      root,
      rootKind: context.entityKind,
      documentTitle: rootTitle,
      scope,
      stages,
      lessons,
      scenarios,
      cards,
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
      request.documentTitle,
      request.stages,
      request.cardEntries,
      request.lessons,
      request.scenarios,
      request.options,
      request.sections,
    );

    return {
      format: 'pdf',
      blob,
      fileName: request.fileName,
    };
  },
};
