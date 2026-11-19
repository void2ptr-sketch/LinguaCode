/**
 * Сервис для экспорта курсов в PDF формат.
 *
 * @deprecated DEPRECATED: перенесено в pdf-serializers.ts для старых методов.
 * Основные функции генерации PDF теперь находятся в:
 * - src/app/shared/export/formats/pdf/pdf-serializers.ts
 * - src/app/shared/export/formats/pdf/card-renderers.ts
 * - src/app/shared/export/formats/pdf/pdf-enricher.ts
 *
 * Генерирует PDF с:
 * - Титульной страницей с оглавлением (из authoring.idea курса)
 * - Отдельными страницами для каждой карточки
 * - Кликабельными ссылками в оглавлении на страницы карточек
 *
 * Использует jsPDF для генерации PDF и DejaVu Sans шрифт для поддержки кириллицы.
 *
 * Пример использования:
 * ```typescript
 * const pdfService = inject(CoursePdfExportService);
 * const blob = await pdfService.export(course, showHints: false);
 * ```
 */

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

import type { Card } from '../../../entities/card/model';
import type { CourseWithPrograms, Lesson } from '../../../entities/course/model';
import type { Scenario } from '../../../entities/scenario/model';
import { CoursesApiService } from '../../../entities/course';
import { shuffleArray, hashSeed } from '../../../entities/card/utils/card-shuffle.util';
import { CardRepository } from '../../../entities/card/repository';

/**
 * Returns a one-line description of a card for PDF export
 * for card types without specialized rendering (flip, cloze, code-trace).
 */
function describeCardForPdf(card: Card): string {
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

/**
 * Перемешивает массив методом Фишера-Йейтса с seed для детерминированности.
 * Исходный массив не изменяется.
 *
 * @param array — исходный массив
 * @param seed — seed для воспроизводимости
 * @returns новый перемешанный массив
 */
function shuffle<T>(array: readonly T[], seed: string): T[] {
  return shuffleArray(array, hashSeed(seed)) as T[];
}

type jsPDFConstructor = new (options?: {
  orientation?: string;
  unit?: string;
  format?: string;
  compress?: boolean;
}) => jsPDFInstance;

type jsPDFInstance = {
  addFileToVFS: (fileName: string, data: string) => void;
  addFont: (fontName: string, fontName2: string, style: string) => void;
  setFont: (fontName: string) => void;
  setFontSize: (size: number) => void;
  setTextColor: (r: number, g: number, b: number) => void;
  text: (text: string | string[], x: number, y: number, options?: unknown) => string;
  setDrawColor: (...args: unknown[]) => void;
  line: (x1: number, y1: number, x2: number, y2: number) => void;
  splitTextToSize: (text: string, maxSize: number, options?: unknown) => string[];
  getNumberOfPages: () => number;
  getTextColor: () => [number, number, number];
  getTextWidth: (text: string) => number;
  setFillColor: (...args: unknown[]) => void;
  rect: (x: number, y: number, w: number, h: number, style: string) => void;
  link: (x: number, y: number, w: number, h: number, options: unknown) => void;
  output: (type: string) => Blob;
  addPage: () => void;
  setLineHeight: (value: number) => void;
  lineHeight: number;
};

/**
 * Представление карточки в контексте курса.
 *
 * Содержит саму карточку и метаданные о её расположении в структуре курса.
 */
type CardEntry = {
  /** Данные карточки */
  card: Card;
  /** Название сценария, в котором находится карточка */
  scenarioTitle: string;
  /** Название урока, в котором находится сценарий */
  lessonTitle: string;
};

/**
 * Этап из `authoring.idea` курса.
 *
 * Соответствует разделу "## Этап N: название" в Markdown.
 */
type IdeaStage = {
  /** Название этапа (например, "Введение в DBI") */
  title: string;
  /** Список вопросов этапа */
  questions: string[];
};

// -------------------------------------------------------------------------
// Константы для PDF
// -------------------------------------------------------------------------

/** Отступ от краёв страницы (pt) */
const MARGIN = 40;
/** Ширина страницы A4 в пунктах */
const PAGE_WIDTH = 595.28;
/** Высота страницы A4 в пунктах */
const PAGE_HEIGHT = 841.89;
/** Полезная ширина контента */
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

/** Имя шрифта для регистрации в jsPDF */
const FONT_NAME = 'DejaVuSansCondensed';
/** Путь к TTF-шрифту в assets */
const FONT_PATH = 'assets/fonts/DejaVuSansCondensed.ttf';

/**
 * Сервис для экспорта курсов в PDF.
 *
 * Основные возможности:
 * - Генерация PDF с оглавлением из authoring.idea
 * - Рендеринг всех типов карточек (select, code-select, memory, и др.)
 * - Поддержка кириллицы через DejaVu Sans шрифт
 * - Кликабельные ссылки в оглавлении
 * - Опциональное отображение правильных ответов (✓)
 *
 * Архитектура:
 * 1. Загружает шрифт один раз (кэшируется)
 * 2. Загружает сценарии и карточки из хранилищ
 * 3. Собирает карточки в порядке курса (lessons → scenarios → cards)
 * 4. Парсит idea для оглавления
 * 5. Генерирует PDF через jsPDF
 */
@Injectable({ providedIn: 'root' })
export class CoursePdfExportService {
  /** HTTP-клиент для загрузки шрифта */
  private readonly http = inject(HttpClient);
  /** API-сервис для загрузки данных курса */
  private readonly coursesApi = inject(CoursesApiService);
  /** Репозиторий карточек — для маппинга по slug */
  private readonly cardRepo = inject(CardRepository);

  /** Кэш base64-данных шрифта (загружается один раз) */
  private fontData: string | null = null;

  // -------------------------------------------------------------------------
  // Публичный API
  // -------------------------------------------------------------------------

  /**
   * Экспортирует курс в PDF и возвращает Blob для скачивания.
   *
   * Процесс:
   * 1. Загружает шрифт (если ещё не загружен)
   * 2. Загружает сценарии и карточки из хранилищ
   * 3. Собирает карточки в порядке курса (programs → lessons → scenarios → cards)
   * 4. Парсит idea для оглавления
   * 5. Генерирует PDF
   *
   * @param course — курс с программами для экспорта
   * @param showHints — если true, показывает правильные ответы (✓)
   * @returns Blob с PDF-данными
   */
  async export(course: CourseWithPrograms, showHints: boolean): Promise<Blob> {
    // 1. Загружаем шрифт (один раз)
    if (!this.fontData) {
      this.fontData = await this.loadFont();
    }

    // 2. Загружаем сценарии через bundle-эндпоинт API
    const bundle = await this.coursesApi.getBundle(course.id);
    const allScenarios = bundle.scenarios;

    // 3. Собираем все уроки из всех программ в порядке
    const allLessons: Lesson[] = [];
    for (const program of course.programs) {
      for (const lesson of program.lessons ?? []) {
        allLessons.push(lesson);
      }
    }
    allLessons.sort((a, b) => a.order - b.order);

    const cardEntries = this.collectCardEntries(allLessons, allScenarios);

    // 4. Парсим идею для оглавления; если stages пустые — генерируем из структуры курса
    const stages = this.parseIdeaStages(course.authoring?.idea ?? '');
    const fallbackStages =
      stages.length === 0 ? this.generateDefaultStages(allLessons, allScenarios) : stages;

    // 5. Генерируем PDF
    return this.generatePdf(course.title, fallbackStages, cardEntries, allLessons, showHints);
  }

  // -------------------------------------------------------------------------
  // Генерация PDF
  // -------------------------------------------------------------------------

  /**
   * Генерирует PDF-документ и возвращает Blob.
   *
   * Структура PDF:
   * - Страница 1: титульная страница с оглавлением (i)
   * - Страницы 2+: карточки (1, 2, 3, ...)
   *
   * @param courseTitle — название курса
   * @param stages — этапы из authoring.idea
   * @param cardEntries — карточки в порядке курса
   * @param lessons — уроки курса
   * @param showHints — показывать правильные ответы
   * @returns Blob с PDF
   * @private
   */
  private async generatePdf(
    courseTitle: string,
    stages: IdeaStage[],
    cardEntries: CardEntry[],
    lessons: readonly Lesson[],
    showHints: boolean,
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
    doc.addFileToVFS(FONT_NAME, this.fontData!);
    doc.addFont(FONT_NAME, FONT_NAME, 'normal');
    doc.setFont(FONT_NAME);

    // --- Титульная страница с оглавлением (стр. 1) ---
    // lessonPageMap: lessonTitle → { pageNumber, y } — страница и Y-координата заголовка этапа в оглавлении
    const lessonPageMap = new Map<string, { pageNumber: number; y: number }>();
    if (stages.length > 0) {
      this.renderTitlePage(doc, courseTitle, stages, cardEntries, lessons, lessonPageMap);
    }

    // --- Страницы карточек (стр. 2+) ---
    for (let i = 0; i < cardEntries.length; i++) {
      const { card, scenarioTitle, lessonTitle } = cardEntries[i];
      const pageNum = i + 1;

      doc.addPage();
      this.renderCard(
        doc,
        card,
        scenarioTitle,
        lessonTitle,
        courseTitle,
        pageNum,
        showHints,
        lessonPageMap,
      );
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
   * Содержимое:
   * - Название курса
   * - Заголовок "Оглавление"
   * - Этапы из authoring.idea с вопросами
   * - Номера страниц для каждого вопроса
   * - Кликабельные ссылки на страницы карточек
   * - Нижний колонтитул с римской цифрой "— i —"
   *
   * @param doc — jsPDF документ
   * @param courseTitle — название курса
   * @param stages — этапы из authoring.idea
   * @param cardEntries — карточки в порядке курса
   * @param lessons — уроки курса
   * @private
   */
  private renderTitlePage(
    doc: jsPDFInstance,
    courseTitle: string,
    stages: IdeaStage[],
    cardEntries: CardEntry[],
    lessons: readonly Lesson[],
    lessonPageMap: Map<string, { pageNumber: number; y: number }>,
  ): void {
    let y = MARGIN;

    // Заголовок курса
    doc.setFontSize(18);
    doc.setTextColor(26, 26, 26);
    doc.text(courseTitle, MARGIN, y);
    y += 24;

    // Подзаголовок "Оглавление"
    doc.setFontSize(10);
    doc.setTextColor(102, 102, 102);
    doc.text('Оглавление', MARGIN, y);
    y += 20;

    // Строим карту: сценарий → страница первой карточки этого сценария
    // Страницы карточек начинаются с 2 (стр. 1 = оглавление)
    const CARD_PAGE_OFFSET = 2;
    const scenarioFirstPage = new Map<string, number>();
    for (let i = 0; i < cardEntries.length; i++) {
      const st = cardEntries[i].scenarioTitle;
      if (!scenarioFirstPage.has(st)) {
        scenarioFirstPage.set(st, i + CARD_PAGE_OFFSET);
      }
    }

    // Сопоставляем этапы идеи с уроками по порядку
    for (let stageIdx = 0; stageIdx < stages.length; stageIdx++) {
      const stage = stages[stageIdx];
      const lesson = lessons[stageIdx];
      if (!lesson) continue;

      // Проверяем переполнение перед заголовком этапа (заголовок + отступ)
      const stageHeaderHeight = 16;
      if (y + stageHeaderHeight > PAGE_HEIGHT - MARGIN - 20) {
        doc.addPage();
        y = MARGIN;
      }

      // Заголовок этапа — запоминаем страницу и Y-координату для этого урока
      lessonPageMap.set(lesson.title, {
        pageNumber: doc.getNumberOfPages(),
        y: y,
      });

      // Заголовок этапа
      doc.setFontSize(12);
      doc.setTextColor(51, 51, 51);
      const stageHeader = `Этап ${stageIdx + 1}: ${stage.title}`;
      doc.text(stageHeader, MARGIN, y);
      y += stageHeaderHeight;

      // Собираем все сценарии этого урока
      const lessonScenarioTitles = cardEntries
        .filter((e) => e.lessonTitle === lesson.title)
        .reduce<string[]>((acc, e) => {
          if (!acc.includes(e.scenarioTitle)) acc.push(e.scenarioTitle);
          return acc;
        }, []);

      // Сопоставляем вопросы из идеи со сценариями урока по названию
      for (const question of stage.questions) {
        const scenarioTitle = lessonScenarioTitles.find((st) => st === question);
        const pageRef = scenarioTitle ? scenarioFirstPage.get(scenarioTitle) : null;
        const pageStr = pageRef ? ` → с. ${pageRef}` : '';

        doc.setFontSize(9);
        doc.setTextColor(85, 85, 85);
        const text = `  • ${question}${pageStr}`;

        // Проверяем переполнение страницы
        const lines = doc.splitTextToSize(text, CONTENT_WIDTH - 20);
        const h = lines.length * 12;

        if (y + h > PAGE_HEIGHT - MARGIN - 20) {
          doc.addPage();
          y = MARGIN;
        }

        doc.text(lines, MARGIN + 10, y);

        // Добавляем кликабельную ссылку на страницу карточки
        if (pageRef) {
          doc.link(MARGIN + 10, y - 8, CONTENT_WIDTH - 20, h + 4, {
            pageNumber: pageRef,
          });
        }

        y += h + 4;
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
   * @param doc — jsPDF документ
   * @param card — данные карточки
   * @param scenarioTitle — название сценария
   * @param lessonTitle — название урока
   * @param courseTitle — название курса
   * @param pageNum — номер страницы
   * @param showHints — показывать правильные ответы
   * @private
   */
  private renderCard(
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
    const tocTarget = lessonPageMap.get(lessonTitle);
    if (tocTarget !== undefined) {
      doc.setTextColor(51, 102, 204);
      doc.text(lessonTitle, MARGIN, y);
      doc.link(MARGIN, y - 8, doc.getTextWidth(lessonTitle) + 4, 12, {
        pageNumber: tocTarget.pageNumber,
        y: tocTarget.y,
      });
    } else {
      doc.setTextColor(102, 102, 102);
      doc.text(lessonTitle, MARGIN, y);
    }

    y += 10;

    // --- Заголовок карточки (тема сценария) ---
    // doc.setFontSize(8);
    // doc.setTextColor(26, 26, 26);
    // const titleLines = doc.splitTextToSize(card.title, CONTENT_WIDTH);
    // doc.text(titleLines, MARGIN, y);
    // y += titleLines.length * 18 + 8;

    // --- Разделитель ---
    doc.setDrawColor(221, 221, 221);
    doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y);
    y += 12;

    // --- Разделитель перед вопросом ---
    // doc.setDrawColor(238, 238, 238);
    // doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y);
    y += 5;

    // --- Метка "Вопрос" ---
    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text('Вопрос:', MARGIN, y);
    y += 14;

    // --- Контент в зависимости от типа карточки ---
    switch (card.kind) {
      case 'select': {
        this.renderSelectCard(doc, card, y, showHints, CONTENT_WIDTH, MARGIN, PAGE_WIDTH);
        break;
      }

      case 'code-select': {
        this.renderCodeSelectCard(doc, card, y, showHints, CONTENT_WIDTH, MARGIN, PAGE_WIDTH);
        break;
      }

      case 'memory': {
        this.renderMemoryCard(doc, card, y, CONTENT_WIDTH, MARGIN);
        break;
      }

      case 'symbol': {
        this.renderSymbolCard(doc, card, y, showHints, CONTENT_WIDTH, MARGIN);
        break;
      }

      case 'sound':
      case 'timed':
      case 'reading': {
        this.renderOptionCard(doc, card, y, showHints, CONTENT_WIDTH, MARGIN, PAGE_WIDTH);
        break;
      }

      case 'keyboard': {
        this.renderKeyboardCard(doc, card, y, CONTENT_WIDTH, MARGIN);
        break;
      }

      case 'draw': {
        this.renderDrawCard(doc, card, y, CONTENT_WIDTH, MARGIN);
        break;
      }

      case 'tone': {
        this.renderToneCard(doc, card, y, showHints, CONTENT_WIDTH, MARGIN);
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
    this.renderFooter(doc, pageNum, y + CONTENT_WIDTH, PAGE_WIDTH, MARGIN);
  }

  // -------------------------------------------------------------------------
  // Рендеринг типов карточек
  // -------------------------------------------------------------------------

  /**
   * Рендерит карточку типа 'select'.
   * Ответы перемешиваются при экспорте.
   * @private
   */
  private renderSelectCard(
    doc: jsPDFInstance,
    card: Card & { kind: 'select' },
    startY: number,
    showHints: boolean,
    contentWidth: number,
    margin: number,
    pageWidth: number,
  ): void {
    let y = startY;

    // Вопрос
    doc.setFontSize(11);
    doc.setTextColor(34, 34, 34);
    const promptLines = doc.splitTextToSize(card.promptKnown, contentWidth);
    doc.text(promptLines, margin, y);
    y += promptLines.length * 16 + 12;

    // Разделитель
    doc.setDrawColor(238, 238, 238);
    doc.line(margin, y, pageWidth - margin, y);
    y += 10;

    // Метка "Ответы"
    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text('Ответы:', margin, y);
    y += 16;

    // Перемешиваем варианты ответов
    const shuffledOptions = shuffle(card.optionsLearning, `${card.id}-pdf`);

    // Находим индекс правильного ответа в перемешанном массиве
    const originalCorrectOption = card.optionsLearning[card.correctIndex];
    const shuffledCorrectIndex = shuffledOptions.indexOf(originalCorrectOption);

    // Варианты ответов
    doc.setFontSize(11);
    doc.setTextColor(68, 68, 68);
    for (let idx = 0; idx < shuffledOptions.length; idx++) {
      const opt = shuffledOptions[idx];
      const isCorrect = idx === shuffledCorrectIndex;
      const prefix = showHints && isCorrect ? '✓ ' : '  ';
      const text = `${prefix}${opt}`;
      const optLines = doc.splitTextToSize(text, contentWidth - 20);
      doc.text(optLines, margin + 10, y);
      y += optLines.length * 16 + 5;
    }

    // Правильный ответ (если showHints)
    if (showHints) {
      y += 6;
      doc.setFontSize(10);
      doc.setTextColor(42, 122, 42);
      doc.text(`✓ Правильный ответ: ${shuffledOptions[shuffledCorrectIndex]}`, margin, y);
    }
  }

  /**
   * Рендерит карточку типа 'code-select'.
   * Ответы перемешиваются при экспорте.
   * @private
   */
  private renderCodeSelectCard(
    doc: jsPDFInstance,
    card: Card & { kind: 'code-select' },
    startY: number,
    showHints: boolean,
    contentWidth: number,
    margin: number,
    pageWidth: number,
  ): void {
    let y = startY;

    // Caption
    if (card.caption) {
      doc.setFontSize(11);
      doc.setTextColor(34, 34, 34);
      const captionLines = doc.splitTextToSize(card.caption, contentWidth);
      doc.text(captionLines, margin, y);
      y += captionLines.length * 16 + 10;
    }

    // Код с фоном
    doc.setFontSize(10);
    doc.setTextColor(26, 26, 26);
    const codeLines = doc.splitTextToSize(card.prompt.code, contentWidth - 20);
    const codeBlockHeight = codeLines.length * 14 + 14;

    doc.setFillColor(245, 245, 245);
    doc.rect(margin, y, contentWidth, codeBlockHeight, 'F');
    doc.setTextColor(26, 26, 26);
    doc.setFontSize(10);
    doc.text(codeLines, margin + 8, y + 10);
    y += codeBlockHeight + 12;

    // Разделитель
    doc.setDrawColor(238, 238, 238);
    doc.line(margin, y, pageWidth - margin, y);
    y += 10;

    // Метка "Ответы"
    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text('Ответы:', margin, y);
    y += 16;

    // Перемешиваем варианты ответов
    const shuffledOptions = shuffle(card.options, `${card.id}-pdf`);

    // Находим индекс правильного ответа в перемешанном массиве
    const originalCorrectOption = card.options[card.correctIndex];
    const shuffledCorrectIndex = shuffledOptions.indexOf(originalCorrectOption);

    // Варианты ответов
    doc.setFontSize(11);
    doc.setTextColor(68, 68, 68);
    for (let idx = 0; idx < shuffledOptions.length; idx++) {
      const opt = shuffledOptions[idx];
      const isCorrect = idx === shuffledCorrectIndex;
      const prefix = showHints && isCorrect ? '✓ ' : '  ';
      const langLabel = opt.language === 'plain' ? '' : `${opt.language}: `;
      const optText = `${prefix}${langLabel}${opt.code}`;
      const optLines = doc.splitTextToSize(optText, contentWidth - 20);
      doc.text(optLines, margin + 10, y);
      y += optLines.length * 16 + 5;
    }

    if (showHints) {
      y += 6;
      doc.setFontSize(10);
      doc.setTextColor(42, 122, 42);
      const correctOpt = shuffledOptions[shuffledCorrectIndex];
      const correctLang = correctOpt.language === 'plain' ? '' : `${correctOpt.language}: `;
      doc.text(`✓ Правильный ответ: ${correctLang}${correctOpt.code}`, margin, y);
    }
  }

  /**
   * Рендерит карточку типа 'memory'.
   * @private
   */
  private renderMemoryCard(
    doc: jsPDFInstance,
    card: Card & { kind: 'memory' },
    startY: number,
    contentWidth: number,
    margin: number,
  ): void {
    let y = startY;

    doc.setFontSize(11);
    doc.setTextColor(34, 34, 34);
    const promptLines = doc.splitTextToSize(card.promptKnown, contentWidth);
    doc.text(promptLines, margin, y);
    y += promptLines.length * 16 + 12;

    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text('Пары:', margin, y);
    y += 16;

    doc.setFontSize(11);
    doc.setTextColor(68, 68, 68);
    for (let idx = 0; idx < card.pairs.length; idx++) {
      const pair = card.pairs[idx];
      const text = `${idx + 1}. ${pair.known} ↔ ${pair.learning}`;
      const pairLines = doc.splitTextToSize(text, contentWidth - 20);
      doc.text(pairLines, margin + 10, y);
      y += pairLines.length * 16 + 5;
    }
  }

  /**
   * Рендерит карточку типа 'symbol'.
   * Ответы перемешиваются при экспорте.
   * @private
   */
  private renderSymbolCard(
    doc: jsPDFInstance,
    card: Card & { kind: 'symbol' },
    startY: number,
    showHints: boolean,
    contentWidth: number,
    margin: number,
  ): void {
    let y = startY;

    doc.setFontSize(11);
    doc.setTextColor(34, 34, 34);
    const promptLines = doc.splitTextToSize(card.promptKnown, contentWidth);
    doc.text(promptLines, margin, y);
    y += promptLines.length * 16 + 12;

    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text('Символы:', margin, y);
    y += 16;

    // Перемешиваем варианты ответов
    const shuffledSymbols = shuffle(card.symbols, `${card.id}-pdf`);

    // Находим индекс правильного ответа в перемешанном массиве
    const originalCorrectSymbol = card.symbols[card.correctIndex];
    const shuffledCorrectIndex = shuffledSymbols.indexOf(originalCorrectSymbol);

    doc.setFontSize(11);
    doc.setTextColor(68, 68, 68);
    for (let idx = 0; idx < shuffledSymbols.length; idx++) {
      const sym = shuffledSymbols[idx];
      const isCorrect = idx === shuffledCorrectIndex;
      const prefix = showHints && isCorrect ? '✓ ' : '  ';
      const text = `${prefix}${sym}`;
      const symLines = doc.splitTextToSize(text, contentWidth - 20);
      doc.text(symLines, margin + 10, y);
      y += symLines.length * 16 + 5;
    }

    if (showHints) {
      y += 6;
      doc.setFontSize(10);
      doc.setTextColor(42, 122, 42);
      doc.text(`✓ Правильный ответ: ${shuffledSymbols[shuffledCorrectIndex]}`, margin, y);
    }
  }

  /**
   * Рендерит карточки типов 'sound', 'timed', 'reading'.
   * Ответы перемешиваются при экспорте.
   * @private
   */
  private renderOptionCard(
    doc: jsPDFInstance,
    card: Card & { kind: 'sound' | 'timed' | 'reading' },
    startY: number,
    showHints: boolean,
    contentWidth: number,
    margin: number,
    pageWidth: number,
  ): void {
    let y = startY;

    doc.setFontSize(11);
    doc.setTextColor(34, 34, 34);
    const promptLines = doc.splitTextToSize(card.promptKnown, contentWidth);
    doc.text(promptLines, margin, y);
    y += promptLines.length * 16 + 12;

    const options: readonly string[] =
      'optionsLearning' in card
        ? (card.optionsLearning ?? [])
        : 'optionsKnown' in card
          ? (card.optionsKnown ?? [])
          : [];

    // Разделитель
    doc.setDrawColor(238, 238, 238);
    doc.line(margin, y, pageWidth - margin, y);
    y += 10;

    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text('Ответы:', margin, y);
    y += 16;

    // Перемешиваем варианты ответов
    const shuffledOptions = shuffle(options, `${card.id}-pdf`);

    // Находим индекс правильного ответа в перемешанном массиве
    const originalCorrectOption = options[card.correctIndex];
    const shuffledCorrectIndex = shuffledOptions.indexOf(originalCorrectOption);

    doc.setFontSize(11);
    doc.setTextColor(68, 68, 68);
    for (let idx = 0; idx < shuffledOptions.length; idx++) {
      const opt = shuffledOptions[idx];
      const isCorrect = idx === shuffledCorrectIndex;
      const prefix = showHints && isCorrect ? '✓ ' : '  ';
      const text = `${prefix}${opt}`;
      const optLines = doc.splitTextToSize(text, contentWidth - 20);
      doc.text(optLines, margin + 10, y);
      y += optLines.length * 16 + 5;
    }

    if (showHints) {
      y += 6;
      doc.setFontSize(10);
      doc.setTextColor(42, 122, 42);
      const correctText = shuffledOptions[shuffledCorrectIndex];
      if (correctText) {
        doc.text(`✓ Правильный ответ: ${correctText}`, margin, y);
      }
    }
  }

  /**
   * Рендерит карточку типа 'keyboard'.
   * @private
   */
  private renderKeyboardCard(
    doc: jsPDFInstance,
    card: Card & { kind: 'keyboard' },
    startY: number,
    contentWidth: number,
    margin: number,
  ): void {
    let y = startY;

    doc.setFontSize(11);
    doc.setTextColor(34, 34, 34);
    const promptLines = doc.splitTextToSize(card.promptKnown, contentWidth);
    doc.text(promptLines, margin, y);
    y += promptLines.length * 16 + 12;

    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text('Допустимые ответы:', margin, y);
    y += 16;

    const answers = card.acceptedAnswersLearning ?? card.acceptedAnswersKnown ?? [];
    doc.setFontSize(11);
    doc.setTextColor(68, 68, 68);
    for (const ans of answers) {
      const text = `  • ${ans}`;
      const ansLines = doc.splitTextToSize(text, contentWidth - 20);
      doc.text(ansLines, margin + 10, y);
      y += ansLines.length * 16 + 5;
    }
  }

  /**
   * Рендерит карточку типа 'draw'.
   * @private
   */
  private renderDrawCard(
    doc: jsPDFInstance,
    card: Card & { kind: 'draw' },
    startY: number,
    contentWidth: number,
    margin: number,
  ): void {
    let y = startY;

    doc.setFontSize(11);
    doc.setTextColor(34, 34, 34);
    const promptLines = doc.splitTextToSize(card.promptKnown, contentWidth);
    doc.text(promptLines, margin, y);
    y += promptLines.length * 16 + 12;

    doc.setFontSize(11);
    doc.setTextColor(68, 68, 68);
    doc.text(`Подсказка: ${card.referenceHintKnown}`, margin, y);
    if (card.meaningKnown) {
      y += 16;
      doc.text(`Значение: ${card.meaningKnown}`, margin, y);
    }
  }

  /**
   * Рендерит карточку типа 'tone'.
   * Ответы перемешиваются при экспорте.
   * @private
   */
  private renderToneCard(
    doc: jsPDFInstance,
    card: Card & { kind: 'tone' },
    startY: number,
    showHints: boolean,
    contentWidth: number,
    margin: number,
  ): void {
    let y = startY;

    doc.setFontSize(11);
    doc.setTextColor(34, 34, 34);
    const promptLines = doc.splitTextToSize(card.promptKnown, contentWidth);
    doc.text(promptLines, margin, y);
    y += promptLines.length * 16 + 12;

    doc.setFontSize(11);
    doc.setTextColor(68, 68, 68);
    doc.text(`Слог: ${card.syllableBase}`, margin, y);
    y += 16;

    // Перемешиваем варианты ответов
    const shuffledTones = shuffle(card.toneOptions, `${card.id}-pdf`);

    // Находим индекс правильного ответа в перемешанном массиве
    const originalCorrectTone = card.toneOptions[card.correctIndex];
    const shuffledCorrectIndex = shuffledTones.indexOf(originalCorrectTone);

    for (let idx = 0; idx < shuffledTones.length; idx++) {
      const tone = shuffledTones[idx];
      const isCorrect = idx === shuffledCorrectIndex;
      const prefix = showHints && isCorrect ? '✓ ' : '  ';
      const toneStr = String(tone);
      const text = `${prefix}${toneStr}`;
      const toneLines = doc.splitTextToSize(text, contentWidth - 20);
      doc.text(toneLines, margin + 10, y);
      y += toneLines.length * 16 + 5;
    }
  }

  /**
   * Рендерит нижний колонтитул страницы.
   * Содержит только номер страницы.
   *
   * @param doc — jsPDF документ
   * @param pageNum — номер страницы
   * @param currentY — текущая позиция Y
   * @param pageWidth — ширина страницы
   * @param margin — отступ от края
   * @private
   */
  private renderFooter(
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
  // Вспомогательные методы
  // -------------------------------------------------------------------------

  /**
   * Загружает TTF-шрифт из assets и возвращает как base64.
   * Результат кэшируется в this.fontData.
   *
   * @returns base64-строка шрифта
   * @private
   */
  private async loadFont(): Promise<string> {
    const arrayBuffer = await firstValueFrom(
      this.http.get(FONT_PATH, { responseType: 'arraybuffer' }),
    );
    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }
    return btoa(binary);
  }

  /**
   * Собирает все карточки курса в порядке: уроки → сценарии → карточки.
   *
   * @param lessons — уроки курса (отсортированные по order)
   * @param allScenarios — все сценарии
   * @returns массив CardEntry в порядке курса
   * @private
   */
  private collectCardEntries(
    lessons: readonly Lesson[],
    allScenarios: readonly Scenario[],
  ): CardEntry[] {
    const entries: CardEntry[] = [];
    const scenarioMap = new Map<string, Scenario>();
    for (const s of allScenarios) {
      scenarioMap.set(String(s.id), s);
    }

    // cardMap keyed by slug — scenario.cardSource.cardIds reference cards by
    // their content slug (e.g. "draw-radical-001"). The bundle API does not
    // return slug on cards, so we build the map from CardRepository which has
    // slug from seed/overlay data.
    const allCardsWithSlug = this.cardRepo.loadStored();
    const cardMapBySlug = new Map<string, Card>();
    for (const c of allCardsWithSlug) {
      const key = c.slug ?? String(c.id);
      cardMapBySlug.set(key, c);
    }

    for (const lesson of lessons) {
      if (!lesson.scenarioIds || lesson.scenarioIds.length === 0) {
        continue;
      }

      for (const scenarioId of lesson.scenarioIds) {
        const scenario = scenarioMap.get(scenarioId);
        if (!scenario) {
          continue;
        }

        const rawCardSource = (scenario as unknown as { cardSource?: unknown }).cardSource;
        let cardSource: unknown;

        if (typeof rawCardSource === 'string') {
          try {
            cardSource = JSON.parse(rawCardSource);
          } catch {
            cardSource = rawCardSource;
          }
        } else {
          cardSource = rawCardSource;
        }

        if (!cardSource || typeof cardSource !== 'object') {
          continue;
        }

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const cs = cardSource as any;
        const mode = cs.mode;

        let cardIds: readonly string[] = [];
        if (mode === 'fixed' || mode === 'snapshot') {
          cardIds = cs.cardIds ?? [];
        }

        for (const cardId of cardIds) {
          const card = cardMapBySlug.get(cardId);
          if (!card) {
            continue;
          }

          entries.push({
            card,
            scenarioTitle: scenario.title,
            lessonTitle: lesson.title,
          } as CardEntry);
        }
      }
    }

    return entries;
  }

  /**
   * Генерирует оглавление из структуры курса, если authoring.idea отсутствует.
   *
   * Каждый урок → этап, каждый сценарий урока → вопрос.
   *
   * @param lessons — уроки курса
   * @param allScenarios — все сценарии
   * @returns массив этапов с вопросами
   * @private
   */
  private generateDefaultStages(
    lessons: readonly Lesson[],
    allScenarios: readonly Scenario[],
  ): IdeaStage[] {
    const scenarioMap = new Map<string, Scenario>();
    for (const s of allScenarios) {
      scenarioMap.set(String(s.id), s);
    }

    const stages: IdeaStage[] = [];
    for (const lesson of lessons) {
      const questions: string[] = [];
      for (const scenarioId of lesson.scenarioIds ?? []) {
        const scenario = scenarioMap.get(scenarioId);
        if (scenario) {
          questions.push(scenario.title);
        }
      }
      if (questions.length > 0) {
        stages.push({ title: lesson.title, questions });
      }
    }
    return stages;
  }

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
   * @param markdown — Markdown-текст из authoring.idea
   * @returns массив этапов с вопросами
   * @private
   */
  private parseIdeaStages(markdown: string): IdeaStage[] {
    const stages: IdeaStage[] = [];
    const lines = markdown.split('\n');
    let currentStage: IdeaStage | null = null;

    for (const line of lines) {
      // Ищем заголовок этапа: "## Этап N: название"
      const stageMatch = line.match(/^##\s+Этап\s+\d+\s*:\s*(.+)/i);
      if (stageMatch) {
        currentStage = { title: stageMatch[1].trim(), questions: [] };
        stages.push(currentStage!);
        continue;
      }

      // Ищем вопрос: "- текст?"
      const questionMatch = line.match(/^-\s+(.+)/);
      if (currentStage && questionMatch) {
        const q = questionMatch[1].trim();
        // Добавляем только если вопрос заканчивается на "?"
        if (q.endsWith('?')) {
          currentStage!.questions.push(q);
        }
      }
    }

    return stages;
  }
}
