/**
 * PDF Enricher — обогащение данных для PDF-экспорта.
 *
 * @remarks
 * Отвечает за парсинг authoring.idea и генерацию оглавления (TOC).
 */

import type { jsPDFInstance } from './jspdf.types';

/** Этап из `authoring.idea` курса. */
export type IdeaStage = {
  /** Название этапа (например, "Введение в DBI"). */
  title: string;
  /** Список вопросов этапа. */
  questions: string[];
};

/** Константы для PDF. */
export const PDF_MARGIN = 40;
export const PAGE_WIDTH = 595.28;
export const PAGE_HEIGHT = 841.89;
export const CONTENT_WIDTH = PAGE_WIDTH - PDF_MARGIN * 2;
export const FONT_NAME = 'DejaVuSansCondensed';
export const FONT_PATH = 'assets/fonts/DejaVuSansCondensed.ttf';

/**
 * Парсит Markdown-идею курса, извлекая структуру «этап → вопросы».
 *
 * Формат Markdown:
 * ```
 * ## Этап 1: Название этапа
 * - Вопрос 1?
 * - Вопрос 2?
 *
 * ## Этап 2: Другой этап
 * - Вопрос 3?
 * ```
 *
 * @param markdown — Markdown-текст из authoring.idea.
 * @returns массив этапов с вопросами.
 */
export function parseIdeaStages(markdown: string): IdeaStage[] {
  const stages: IdeaStage[] = [];
  const lines = markdown.split('\n');
  let currentStage: IdeaStage | null = null;

  for (const line of lines) {
    const stageMatch = line.match(/^##\s+Этап\s+\d+\s*:\s*(.+)/i);
    if (stageMatch) {
      currentStage = { title: stageMatch[1].trim(), questions: [] };
      stages.push(currentStage);
      continue;
    }

    const questionMatch = line.match(/^-\s+(.+)/);
    if (currentStage && questionMatch) {
      const q = questionMatch[1].trim();
      if (q.endsWith('?')) {
        currentStage.questions.push(q);
      }
    }
  }

  return stages;
}

/**
 * Генерирует оглавление из структуры курса, если authoring.idea отсутствует.
 *
 * Каждый урок → этап, каждый сценарий урока → вопрос.
 *
 * @param lessons — уроки курса.
 * @param scenarios — все сценарии.
 * @returns массив этапов с вопросами.
 */
export function generateDefaultStages(
  lessons: { id: string; title: string; scenarioIds?: readonly string[]; order: number }[],
  scenarios: { id: string; title: string }[],
): IdeaStage[] {
  const scenarioMap = new Map<string, string>();
  for (const s of scenarios) {
    scenarioMap.set(String(s.id), s.title);
  }

  const stages: IdeaStage[] = [];
  for (const lesson of lessons) {
    const questions: string[] = [];
    for (const scenarioId of lesson.scenarioIds ?? []) {
      const scenarioTitle = scenarioMap.get(scenarioId);
      if (scenarioTitle) {
        questions.push(scenarioTitle);
      }
    }
    if (questions.length > 0) {
      stages.push({ title: lesson.title, questions });
    }
  }
  return stages;
}

/**
 * Строит карту: lessonTitle → { pageNumber, y } для кликабельных ссылок в оглавлении.
 *
 * @param lessons — уроки курса.
 * @param cardEntries — карточки в порядке курса.
 * @param firstCardPage — номер страницы первой карточки.
 * @returns Map lessonTitle → page info.
 */
export function buildLessonPageMap(
  lessons: { title: string }[],
  cardEntries: { lessonTitle: string; scenarioTitle: string }[],
  firstCardPage: number,
): Map<string, { pageNumber: number; y: number }> {
  const lessonPageMap = new Map<string, { pageNumber: number; y: number }>();

  // Build scenario → first page map
  const scenarioFirstPage = new Map<string, number>();
  for (let i = 0; i < cardEntries.length; i++) {
    const st = cardEntries[i].scenarioTitle;
    if (!scenarioFirstPage.has(st)) {
      scenarioFirstPage.set(st, i + firstCardPage);
    }
  }

  // Map lessons to TOC page positions
  for (let stageIdx = 0; stageIdx < lessons.length; stageIdx++) {
    const lesson = lessons[stageIdx];
    if (lesson) {
      lessonPageMap.set(lesson.title, {
        pageNumber: stageIdx + 1,
        y: PDF_MARGIN + stageIdx * 24,
      });
    }
  }

  return lessonPageMap;
}
