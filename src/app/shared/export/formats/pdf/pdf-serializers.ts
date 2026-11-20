/**
 * PDF Serializers — сериализация карточек в PDF Blob.
 *
 * @remarks
 * Перенесено из CoursePdfExportService. Содержит функции генерации PDF:
 * describeCardForPdf, generatePdf, renderTitlePage, renderCard, renderFooter.
 */

import type { Card } from '../../../../entities/card/model';
import type { Lesson } from '../../../../entities/course/model';
import type { Scenario } from '../../../../entities/scenario/model/scenario.types';
import type { jsPDFInstance } from './jspdf.types';
import type { IdeaStage } from './pdf-enricher';
import {
  PDF_MARGIN as MARGIN,
  CONTENT_WIDTH,
  PAGE_WIDTH,
  PAGE_HEIGHT,
  FONT_NAME,
} from './pdf-enricher';
import {
  renderSelectCard,
  renderCodeSelectCard,
  renderMemoryCard,
  renderSymbolCard,
  renderOptionCard,
  renderKeyboardCard,
  renderDrawCard,
  renderToneCard,
} from './card-renderers';

// -------------------------------------------------------------------------
// Типы
// -------------------------------------------------------------------------

/**
 * Представление карточки в контексте курса.
 *
 * Содержит саму карточку и метаданные о её расположении в структуре курса.
 */
export type CardEntry = {
  /** Данные карточки. */
  card: Card;
  /** Название сценария, в котором находится карточка. */
  scenarioTitle: string;
  /** Название урока, в котором находится сценарий. */
  lessonTitle: string;
  /** Заголовок/вопрос карточки (для оглавления). */
  cardTitle: string;
};

// -------------------------------------------------------------------------
// Утилиты
// -------------------------------------------------------------------------

/**
 * Returns a one-line description of a card for PDF export
 * for card types without specialized rendering (flip, cloze, code-trace).
 */
export function describeCardForPdf(card: Card): string {
  switch (card.kind) {
    case 'flip':
      return `${card.front} → ${card.back}`;
    case 'cloze':
      return `${card.promptKnown} (${card.correctAnswer})`;
    case 'code-trace':
      return `${card.question?.trim() || card.title}: ${card.outputOptions[card.correctIndex] ?? ''}`;
    default:
      return card.title;
  }
}

// -------------------------------------------------------------------------
// Генерация PDF
// -------------------------------------------------------------------------

/**
 * Опции для генерации PDF.
 */
export type PdfGenerationOptions = {
  /** Font data in base64 format (DejaVu Sans). */
  fontData: string;
};

/**
 * Генерирует PDF-документ и возвращает Blob.
 *
 * Структура PDF:
 * - Страница 1: титульная страница с оглавлением (i)
 * - Страницы 2+: карточки (1, 2, 3, ...)
 *
 * @param courseTitle — название курса.
 * @param stages — этапы из authoring.idea (игнорируются, оглавление строится из структуры курса).
 * @param cardEntries — карточки в порядке курса.
 * @param lessons — уроки курса.
 * @param scenarios — сценарии курса.
 * @param options — опции генерации (шрифт).
 * @returns Blob с PDF.
 */
export async function generatePdf(
  courseTitle: string,
  stages: IdeaStage[],
  cardEntries: CardEntry[],
  lessons: readonly Lesson[],
  scenarios: readonly Scenario[],
  options: PdfGenerationOptions,
): Promise<Blob> {
  // Lazy load jsPDF to reduce initial bundle size
  const jsPDFModule = await import('jspdf');
  const JsPDFConstructor = (jsPDFModule.default ?? jsPDFModule) as unknown as jsPDFConstructor;

  // Создаём PDF документ A4
  const doc = new JsPDFConstructor({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  // Регистрируем шрифт с кириллицей
  doc.addFileToVFS(FONT_NAME, options.fontData);
  doc.addFont(FONT_NAME, FONT_NAME, 'normal');
  doc.setFont(FONT_NAME);

  // --- Титульная страница с оглавлением (стр. 1) ---
  // lessonPageMap: lessonTitle → { pageNumber, y } — страница и Y-координата заголовка урока в оглавлении
  const lessonPageMap = new Map<string, { pageNumber: number; y: number }>();
  renderTitlePage(doc, courseTitle, cardEntries, lessons, scenarios, lessonPageMap);

  // --- Страницы карточек (стр. 2+) ---
  // Страница 1 — титульная, карточки начинаются со страницы 2
  const CARD_PAGE_OFFSET = 1;
  for (let i = 0; i < cardEntries.length; i++) {
    const { card, scenarioTitle, lessonTitle } = cardEntries[i];
    const pageNum = i + CARD_PAGE_OFFSET + 1; // +1 за титульную страницу

    doc.addPage();
    renderCard(doc, card, scenarioTitle, lessonTitle, courseTitle, pageNum, false, lessonPageMap);
  }

  const blob = doc.output('blob');
  return blob;
}

// -------------------------------------------------------------------------
// Рендеринг титульной страницы
// -------------------------------------------------------------------------

/**
 * Рендерит титульную страницу с оглавлением.
 *
 * Оглавление строится из реальной иерархии курса:
 * - Уроки (из lessons)
 * - Сценарии каждого урока (из cardEntries, где lessonId → lessonTitle уже сопоставлен)
 * - Ссылки на страницы карточек
 *
 * @param doc — jsPDF документ.
 * @param courseTitle — название курса.
 * @param cardEntries — карточки в порядке курса.
 * @param lessons — уроки курса.
 * @param scenarios — сценарии курса.
 * @param lessonPageMap — Map lessonTitle → page info (заполняется).
 */
export function renderTitlePage(
  doc: jsPDFInstance,
  courseTitle: string,
  cardEntries: CardEntry[],
  lessons: readonly Lesson[],
  scenarios: readonly Scenario[],
  lessonPageMap: Map<string, { pageNumber: number; y: number }>,
): void {
  let y = MARGIN;
  const safeCourseTitle = courseTitle ?? '';

  // Заголовок курса
  doc.setFontSize(18);
  doc.setTextColor(26, 26, 26);
  doc.text(safeCourseTitle, MARGIN, y);
  y += 24;

  // Подзаголовок "Оглавление"
  doc.setFontSize(10);
  doc.setTextColor(102, 102, 102);
  doc.text('Оглавление', MARGIN, y);
  y += 20;

  // Строим карту: сценарий → страница первой карточки этого сценария
  // Страницы карточек начинаются со страницы 2 (стр. 1 = оглавление)
  const CARD_PAGE_OFFSET = 2;
  const scenarioFirstPage = new Map<string, number>();
  for (let i = 0; i < cardEntries.length; i++) {
    const st = cardEntries[i].scenarioTitle;
    if (!scenarioFirstPage.has(st)) {
      scenarioFirstPage.set(st, i + CARD_PAGE_OFFSET);
    }
  }

  // Строим карту: lessonTitle → уникальные сценарии этого урока (из cardEntries)
  // cardEntries уже содержит правильные соответствия lessonId → lessonTitle
  const lessonScenarioMap = new Map<string, string[]>();
  // Строим карту: (lessonTitle, scenarioTitle) → карточки этого сценария
  const scenarioCardsMap = new Map<string, string[]>();

  for (const entry of cardEntries) {
    // lessonTitle → scenarioTitles
    const list = lessonScenarioMap.get(entry.lessonTitle) ?? [];
    if (!list.includes(entry.scenarioTitle)) {
      list.push(entry.scenarioTitle);
    }
    lessonScenarioMap.set(entry.lessonTitle, list);

    // (lessonTitle, scenarioTitle) → cardTitles
    const key = `${entry.lessonTitle}|||${entry.scenarioTitle}`;
    const cardList = scenarioCardsMap.get(key) ?? [];
    if (!cardList.includes(entry.cardTitle)) {
      cardList.push(entry.cardTitle);
    }
    scenarioCardsMap.set(key, cardList);
  }

  // Строим карту: lessonId → lesson (для сопоставления с scenario.lessonId)
  const lessonById = new Map<string, Lesson>();
  for (const lesson of lessons) {
    if (lesson) lessonById.set(String(lesson.id), lesson);
  }

  // Строим карту: scenarioId → scenario
  const scenarioById = new Map<string, Scenario>();
  for (const scenario of scenarios) {
    scenarioById.set(String(scenario.id), scenario);
  }

  // --- Оглавление ---
  // Для каждого урока из lessons рендерим заголовок и сценарии
  // Сценарии берём из lessonScenarioMap (из cardEntries — надёжно)
  for (const lesson of lessons) {
    if (!lesson) continue;

    const lessonTitle = lesson.title;
    const scenarioTitles = lessonScenarioMap.get(lessonTitle) ?? [];

    // Если нет сценариев для этого урока — пропускаем
    if (scenarioTitles.length === 0) continue;

    // Проверяем переполнение перед заголовком урока
    const lessonHeaderHeight = 16;
    if (y + lessonHeaderHeight > PAGE_HEIGHT - MARGIN - 20) {
      doc.addPage();
      y = MARGIN;
    }

    // Запоминаем позицию урока для ссылок
    lessonPageMap.set(lessonTitle, {
      pageNumber: doc.getNumberOfPages(),
      y,
    });

    // Заголовок урока
    doc.setFontSize(12);
    doc.setTextColor(51, 51, 51);
    doc.text(lessonTitle, MARGIN, y);
    y += lessonHeaderHeight;

    // Сортируем сценарии по order (из scenarioById)
    scenarioTitles.sort((a, b) => {
      const sa = scenarioById.get(a);
      const sb = scenarioById.get(b);
      return (sa?.order ?? 0) - (sb?.order ?? 0);
    });

    // Рендерим сценарии
    for (const scenarioTitle of scenarioTitles) {
      const pageRef = scenarioFirstPage.get(scenarioTitle);
      const pageStr = pageRef ? ` → с. ${pageRef}` : '';

      doc.setFontSize(9);
      doc.setTextColor(85, 85, 85);
      const text = `  • ${scenarioTitle}${pageStr}`;

      const lines = doc.splitTextToSize(text, CONTENT_WIDTH - 20);
      const h = lines.length * 12;

      if (y + h > PAGE_HEIGHT - MARGIN - 20) {
        doc.addPage();
        y = MARGIN;
      }

      doc.text(lines, MARGIN + 10, y);

      // Добавляем кликабельную ссылку на страницу первой карточки сценария
      if (pageRef) {
        doc.link(MARGIN + 10, y - 8, CONTENT_WIDTH - 20, h + 4, {
          pageNumber: pageRef,
        });
      }

      y += h + 4;

      // Рендерим карточки этого сценария
      const cardKey = `${lessonTitle}|||${scenarioTitle}`;
      const cardTitles = scenarioCardsMap.get(cardKey) ?? [];
      if (cardTitles.length === 0) continue;

      // Отступ перед карточками
      y += 4;

      for (const cardTitle of cardTitles) {
        // Ищем страницу первой карточки с таким заголовком
        let cardPageRef: number | undefined;
        for (let i = 0; i < cardEntries.length; i++) {
          const ce = cardEntries[i];
          if (ce.lessonTitle === lessonTitle && ce.scenarioTitle === scenarioTitle && ce.cardTitle === cardTitle) {
            cardPageRef = i + CARD_PAGE_OFFSET;
            break;
          }
        }

        const cardPageStr = cardPageRef ? ` → с. ${cardPageRef}` : '';
        const cardText = `    ‣ ${cardTitle}${cardPageStr}`;

        const cardLines = doc.splitTextToSize(cardText, CONTENT_WIDTH - 40);
        const cardH = cardLines.length * 10;

        if (y + cardH > PAGE_HEIGHT - MARGIN - 20) {
          doc.addPage();
          y = MARGIN;
        }

        doc.setFontSize(7);
        doc.setTextColor(136, 136, 136);
        doc.text(cardLines, MARGIN + 30, y);

        if (cardPageRef) {
          doc.link(MARGIN + 30, y - 7, CONTENT_WIDTH - 50, cardH + 4, {
            pageNumber: cardPageRef,
          });
        }

        y += cardH + 2;
      }
    }

    y += 8;
  }

  // Нижний колонтитул
  doc.setFontSize(7);
  doc.setTextColor(153, 153, 153);
  doc.text('— i —', PAGE_WIDTH / 2, PAGE_HEIGHT - MARGIN - 5, { align: 'center' });
}

// -------------------------------------------------------------------------
// Рендеринг карточек
// -------------------------------------------------------------------------

/**
 * Рендерит одну карточку на странице PDF.
 *
 * Содержимое карточки:
 * - Название курса (мелко, для навигации)
 * - ID карточки
 * - Разделитель
 * - Название урока
 * - Заголовок карточки (тема сценария)
 * - Разделитель
 * - Метка "Вопрос:"
 * - Контент в зависимости от типа карточки
 * - Нижний колонтитул с номером страницы
 *
 * @param doc — jsPDF документ.
 * @param card — данные карточки.
 * @param scenarioTitle — название сценария.
 * @param lessonTitle — название урока.
 * @param courseTitle — название курса.
 * @param pageNum — номер страницы.
 * @param showHints — показывать правильные ответы.
 * @param lessonPageMap — Map lessonTitle → page info.
 */
export function renderCard(
  doc: jsPDFInstance,
  card: Card,
  scenarioTitle: string,
  lessonTitle: string,
  courseTitle: string,
  pageNum: number,
  showHints: boolean,
  lessonPageMap: Map<string, { pageNumber: number; y: number }>,
): void {
  let y = MARGIN;

  // -- Ссылка "← Оглавление" --
  const SHIFT_LINK = PAGE_WIDTH / 2 - MARGIN;
  doc.setFontSize(8);
  doc.setTextColor(51, 102, 204);
  doc.text('← Оглавление', SHIFT_LINK, y);
  doc.link(SHIFT_LINK, y, 80, 12, { pageNumber: 1 });

  // --- Название урока (кликабельная ссылка на соответствующий раздел в оглавлении) ---
  doc.setFontSize(10);
  const safeLessonTitle = lessonTitle ?? '';
  const tocTarget = lessonPageMap.get(safeLessonTitle);
  if (tocTarget !== undefined && safeLessonTitle.length > 0) {
    doc.setTextColor(51, 102, 204);
    doc.text(safeLessonTitle, MARGIN, y);
    const textWidth = doc.getTextWidth(safeLessonTitle);
    if (Number.isFinite(textWidth) && textWidth > 0) {
      doc.link(MARGIN, y - 8, textWidth + 4, 12, {
        pageNumber: tocTarget.pageNumber,
        y: tocTarget.y,
      });
    }
  } else {
    doc.setTextColor(102, 102, 102);
    doc.text(safeLessonTitle, MARGIN, y);
  }

  y += 10;

  // --- Разделитель ---
  doc.setDrawColor(221, 221, 221);
  doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y);
  y += 12;

  // --- Контент в зависимости от типа карточки ---
  switch (card.kind) {
    case 'select': {
      renderSelectCard(doc, card, y, showHints);
      break;
    }

    case 'code-select': {
      renderCodeSelectCard(doc, card, y, showHints);
      break;
    }

    case 'memory': {
      renderMemoryCard(doc, card, y);
      break;
    }

    case 'symbol': {
      renderSymbolCard(doc, card, y, showHints);
      break;
    }

    case 'sound':
    case 'timed':
    case 'reading': {
      renderOptionCard(doc, card, y, showHints);
      break;
    }

    case 'keyboard': {
      renderKeyboardCard(doc, card, y);
      break;
    }

    case 'draw': {
      renderDrawCard(doc, card, y);
      break;
    }

    case 'tone': {
      renderToneCard(doc, card, y, showHints);
      break;
    }

    case 'flip':
    case 'cloze':
    case 'code-trace': {
      const label = describeCardForPdf(card);
      const lines = doc.splitTextToSize(label, CONTENT_WIDTH);
      doc.text(lines, MARGIN, y);
      y += lines.length * 16 + 12;
      break;
    }

    default: {
      doc.setFontSize(14);
      doc.setTextColor(153, 153, 153);
      doc.text(`[Неизвестный тип карточки: ${(card as Card).kind}]`, MARGIN, y);
      break;
    }
  }

  // --- Нижний колонтитул ---
  renderFooter(doc, pageNum, y + CONTENT_WIDTH, PAGE_WIDTH, MARGIN);
}

// -------------------------------------------------------------------------
// Рендеринг нижнего колонтитула
// -------------------------------------------------------------------------

/**
 * Рендерит нижний колонтитул страницы.
 * Содержит только номер страницы.
 *
 * @param doc — jsPDF документ.
 * @param pageNum — номер страницы.
 * @param currentY — текущая позиция Y.
 * @param pageWidth — ширина страницы.
 * @param margin — отступ от края.
 */
export function renderFooter(
  doc: jsPDFInstance,
  pageNum: number,
  currentY: number,
  pageWidth: number,
  margin: number,
): void {
  const footerY = currentY + 8;

  // --- Разделитель ---
  doc.setDrawColor(221, 221, 221);
  doc.line(margin, currentY, PAGE_WIDTH - MARGIN, currentY);

  // Номер страницы
  doc.setFontSize(7);
  doc.setTextColor(153, 153, 153);
  doc.text(`— ${pageNum} —`, pageWidth / 2, footerY, { align: 'center' });
}

// -------------------------------------------------------------------------
// Внутренние типы
// -------------------------------------------------------------------------

type jsPDFConstructor = new (options?: {
  orientation?: string;
  unit?: string;
  format?: string;
  compress?: boolean;
}) => jsPDFInstance;
