/**
 * PDF Serializers — сериализация карточек в PDF Blob.
 *
 * @remarks
 * Перенесено из CoursePdfExportService. Содержит функции генерации PDF:
 * describeCardForPdf, generatePdf, renderTitlePage, renderCard, renderFooter.
 *
 * Навигация построена на «якорях» — стабильных ключах (UUID карточки, урока,
 * сценария), которые разрешаются в пару `{ page, top }`. Оглавление рендерится
 * в два прохода: сначала измеряется количество его страниц, затем — реальный
 * документ. Ссылки добавляются после создания всех страниц, на нужной странице
 * оглавления, а не все на первой.
 */

import type { Card } from '../../../../entities/card/model';
import type { Lesson } from '../../../../entities/course/model';
import type { Scenario } from '../../../../entities/scenario/model/scenario.types';
import type { ExportScope } from '../../types/export.types';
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
 * Ключ якоря PDF.
 *
 * Форматы: `'toc'`, `card:${card.id}`, `lesson:${lesson.id}`,
 * `scenario:${scenario.id}`.
 */
export type PdfAnchorKey = string;

/** Разрешённое положение якоря в документе. */
export type PdfAnchor = {
  /** Номер страницы (нумерация jsPDF начинается с 1). */
  page: number;
  /** Y-координата цели в единицах документа (pt). */
  top: number;
};

/** Карта: ключ якоря → его положение в документе. */
export type PdfAnchorMap = Map<PdfAnchorKey, PdfAnchor>;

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
  /** UUID карточки — стабильный ключ якоря и дедупликации строк оглавления. */
  cardId: string;
};

/**
 * Строка карточки в универсальной модели оглавления.
 */
export type PdfTocCard = {
  /** UUID карточки (ключ якоря). */
  id: string;
  /** Заголовок/вопрос карточки. */
  title: string;
};

/**
 * Сценарий в универсальной модели оглавления.
 */
export type PdfTocScenario = {
  /** Ключ якоря строки сценария (`scenario:<id>` или синтетический). */
  anchorKey: PdfAnchorKey;
  /** Название сценария. */
  title: string;
  /** UUID первой карточки — цель ссылки со строки сценария. */
  firstCardId?: string;
  /** Карточки сценария. */
  cards: PdfTocCard[];
};

/**
 * Урок (верхний уровень универсальной модели оглавления).
 *
 * @remarks
 * Для scenario/card-корней отсутствующие уровни синтезируются, поэтому
 * оглавление всегда содержит хотя бы одну строку.
 */
export type PdfTocLesson = {
  /** Ключ якоря строки урока (`lesson:<id>` или синтетический). */
  anchorKey: PdfAnchorKey;
  /** Название урока. */
  title: string;
  /** UUID первой карточки — цель ссылки со строки урока. */
  firstCardId?: string;
  /** Сценарии урока. */
  scenarios: PdfTocScenario[];
};

/**
 * Ссылка оглавления.
 *
 * `key` — ключ целевого якоря; `tocPage` — страница, на которой нарисована
 * сама строка оглавления (аннотация должна быть добавлена именно туда).
 */
export type TocLink = {
  /** Ключ целевого якоря. */
  key: PdfAnchorKey;
  /** X-координата кликабельной области. */
  x: number;
  /** Y-координата кликабельной области. */
  y: number;
  /** Ширина кликабельной области. */
  width: number;
  /** Высота кликабельной области. */
  height: number;
  /** Страница оглавления, на которой расположена строка. */
  tocPage: number;
};

/**
 * Ключи якорей для навигации со страницы карточки.
 *
 * `card` — обязателен (цель из оглавления), `lesson`/`scenario` — опциональны.
 */
export type CardAnchorKeys = {
  /** Ключ якоря самой карточки. */
  card: PdfAnchorKey;
  /** Ключ якоря урока в оглавлении. */
  lesson?: PdfAnchorKey;
  /** Ключ якоря сценария в оглавлении. */
  scenario?: PdfAnchorKey;
};

/**
 * Опции для генерации PDF.
 */
export type PdfGenerationOptions = {
  /** Font data in base64 format (DejaVu Sans). */
  fontData: string;
  /** Показывать правильные ответы (подсказки) на карточках. */
  showHints?: boolean;
};

/** Стиль строки оглавления. */
type TocRowStyle = {
  /** X-координата начала строки. */
  x: number;
  /** Максимальная ширина текста. */
  maxWidth: number;
  /** Размер шрифта. */
  fontSize: number;
  /** Цвет текста RGB. */
  color: [number, number, number];
};

/** Результат измерения строки оглавления. */
type TocRowLayout = {
  /** Разбиение текста на строки. */
  lines: string[];
  /** Высота одной строки. */
  lineH: number;
  /** Полная высота блока. */
  height: number;
};

/** Прямоугольник кликабельной области. */
type TocRect = {
  x: number;
  y: number;
  width: number;
  height: number;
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

/**
 * Строит ключ группы «урок + сценарий».
 *
 * @param lessonTitle — название урока.
 * @param scenarioTitle — название сценария.
 * @returns строковый ключ группы.
 */
function buildGroupKey(lessonTitle: string, scenarioTitle: string): string {
  return `${lessonTitle}|||${scenarioTitle}`;
}

/**
 * Строит карту: название урока → id урока.
 *
 * @param lessons — уроки курса.
 * @returns Map title → id.
 */
function buildLessonIdByTitle(lessons: readonly Lesson[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const lesson of lessons) {
    if (lesson) map.set(String(lesson.title), String(lesson.id));
  }
  return map;
}

/**
 * Строит карту: название сценария → id сценария.
 *
 * @remarks
 * При совпадении названий побеждает первый сценарий — это детерминированное
 * поведение; точный id всегда можно взять из самой карточки (`card.scenarioId`).
 *
 * @param scenarios — сценарии курса.
 * @returns Map title → id.
 */
function buildScenarioIdByTitle(scenarios: readonly Scenario[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const scenario of scenarios) {
    if (!scenario) continue;
    const title = String(scenario.title);
    if (!map.has(title)) map.set(title, String(scenario.id));
  }
  return map;
}

/**
 * Измеряет строку оглавления: разбиение на строки и высоту.
 *
 * @param doc — jsPDF документ.
 * @param text — текст строки.
 * @param style — стиль строки (размер шрифта влияет на ширину).
 * @returns параметры разметки строки.
 */
function measureTocRow(doc: jsPDFInstance, text: string, style: TocRowStyle): TocRowLayout {
  doc.setFontSize(style.fontSize);
  const lines = doc.splitTextToSize(text, style.maxWidth);
  const lineH = style.fontSize * 1.3;
  return { lines, lineH, height: lines.length * lineH };
}

/**
 * Рисует строку оглавления и возвращает прямоугольник для ссылки.
 *
 * @remarks
 * Текст рисуется по базовой линии `y`, поэтому верх кликабельной области
 * вычисляется из метрик шрифта (`fontSize * 0.85` — приблизительная высота
 * подъёма глифов), а не из магических констант.
 *
 * @param doc — jsPDF документ.
 * @param y — базовая линия текста.
 * @param style — стиль строки.
 * @param layout — предварительно измеренная разметка.
 * @returns прямоугольник кликабельной области.
 */
function drawTocRow(
  doc: jsPDFInstance,
  y: number,
  style: TocRowStyle,
  layout: TocRowLayout,
): TocRect {
  doc.setFontSize(style.fontSize);
  doc.setTextColor(style.color[0], style.color[1], style.color[2]);
  doc.text(layout.lines, style.x, y);

  const width = Math.max(0, ...layout.lines.map((line) => doc.getTextWidth(line)));
  return {
    x: style.x,
    y: y - style.fontSize * 0.85,
    width,
    height: layout.height,
  };
}

/**
 * Регистрирует ссылку оглавления.
 *
 * @param tocLinks — коллекция ссылок (пополняется).
 * @param key — ключ целевого якоря.
 * @param rect — прямоугольник кликабельной области.
 * @param tocPage — страница, на которой нарисована строка.
 */
function pushTocLink(tocLinks: TocLink[], key: PdfAnchorKey, rect: TocRect, tocPage: number): void {
  tocLinks.push({ key, ...rect, tocPage });
}

/**
 * Строит синтетический ключ якоря для уровня без реального ID.
 *
 * @remarks
 * Используется для scenario/card-корней, где в документе нет полноценной
 * цепочки уроков/сценариев, но строки оглавления всё равно нужны.
 */
function syntheticAnchorKey(prefix: 'lesson' | 'scenario', ...parts: string[]): PdfAnchorKey {
  const slug = parts
    .join('::')
    .toLowerCase()
    .replace(/[^a-z0-9а-яё_-]+/gi, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return `${prefix}:__${slug || 'none'}`;
}

/**
 * Строит универсальную модель оглавления из карточек и scope.
 *
 * @remarks
 * Модель не зависит от kind корня: верхний уровень — уроки, внутри —
 * сценарии, внутри — карточки. Для course-корня порядок и состав строк
 * повторяют прежнюю логику (уроки из `lessons`, сценарии сортируются по
 * `scenario.order`, карточки — в порядке `cardEntries`). Для scenario/card/
 * lesson-корней отсутствующие уровни синтезируются из `scope`, поэтому
 * оглавление никогда не остаётся пустым.
 *
 * @param cardEntries — карточки с метаданными расположения.
 * @param lessons — доступные уроки (может быть пусто для scenario/card-корней).
 * @param scenarios — доступные сценарии.
 * @param scope — область экспорта (для синтеза уровней и заголовков).
 * @returns массив уроков оглавления.
 */
export function buildPdfTocSections(
  cardEntries: readonly CardEntry[],
  lessons: readonly Lesson[],
  scenarios: readonly Scenario[],
  scope?: ExportScope,
): PdfTocLesson[] {
  const groups = new Map<string, { title: string; scenarios: Map<string, PdfTocCard[]> }>();
  const firstCardByLesson = new Map<string, string>();
  const firstCardByScenario = new Map<string, string>();

  for (const entry of cardEntries) {
    const lessonTitle = entry.lessonTitle || 'Без урока';
    const scenarioTitle = entry.scenarioTitle || 'Без сценария';

    let lessonGroup = groups.get(lessonTitle);
    if (!lessonGroup) {
      lessonGroup = { title: lessonTitle, scenarios: new Map() };
      groups.set(lessonTitle, lessonGroup);
    }

    let scenarioCards = lessonGroup.scenarios.get(scenarioTitle);
    if (!scenarioCards) {
      scenarioCards = [];
      lessonGroup.scenarios.set(scenarioTitle, scenarioCards);
    }
    if (!scenarioCards.some((card) => card.id === entry.cardId)) {
      scenarioCards.push({ id: entry.cardId, title: entry.cardTitle || entry.card.title || '' });
    }

    if (!firstCardByLesson.has(lessonTitle)) {
      firstCardByLesson.set(lessonTitle, entry.cardId);
    }
    const groupKey = buildGroupKey(lessonTitle, scenarioTitle);
    if (!firstCardByScenario.has(groupKey)) {
      firstCardByScenario.set(groupKey, entry.cardId);
    }
  }

  const lessonIdByTitle = buildLessonIdByTitle(lessons);
  const scenarioIdByTitle = buildScenarioIdByTitle(scenarios);
  const scenarioById = new Map<string, Scenario>();
  for (const scenario of scenarios) {
    if (scenario) scenarioById.set(String(scenario.id), scenario);
  }

  // Сначала уроки в порядке массива (курс/программа/урок), затем —
  // оставшиеся группы в порядке первого появления (orphan-карточки).
  const orderedLessonTitles: string[] = [];
  const seenTitles = new Set<string>();
  for (const lesson of lessons) {
    if (!lesson) continue;
    const title = String(lesson.title);
    if (groups.has(title) && !seenTitles.has(title)) {
      seenTitles.add(title);
      orderedLessonTitles.push(title);
    }
  }
  for (const title of groups.keys()) {
    if (!seenTitles.has(title)) {
      seenTitles.add(title);
      orderedLessonTitles.push(title);
    }
  }

  const sections: PdfTocLesson[] = [];
  for (const lessonTitle of orderedLessonTitles) {
    const lessonGroup = groups.get(lessonTitle);
    if (!lessonGroup) continue;

    const scenarioTitles = [...lessonGroup.scenarios.keys()];
    scenarioTitles.sort((a, b) => {
      const scenarioA = scenarioById.get(scenarioIdByTitle.get(a) ?? '');
      const scenarioB = scenarioById.get(scenarioIdByTitle.get(b) ?? '');
      return (scenarioA?.order ?? 0) - (scenarioB?.order ?? 0);
    });

    const scenarioSections: PdfTocScenario[] = [];
    for (const scenarioTitle of scenarioTitles) {
      const scenarioId = scenarioIdByTitle.get(scenarioTitle);
      scenarioSections.push({
        anchorKey: scenarioId
          ? `scenario:${scenarioId}`
          : syntheticAnchorKey('scenario', lessonTitle, scenarioTitle),
        title: scenarioTitle,
        firstCardId: firstCardByScenario.get(buildGroupKey(lessonTitle, scenarioTitle)),
        cards: lessonGroup.scenarios.get(scenarioTitle) ?? [],
      });
    }

    const lessonId = lessonIdByTitle.get(lessonTitle);
    sections.push({
      anchorKey: lessonId ? `lesson:${lessonId}` : syntheticAnchorKey('lesson', lessonTitle),
      title: lessonTitle,
      firstCardId: firstCardByLesson.get(lessonTitle),
      scenarios: scenarioSections,
    });
  }

  // Scenario/card/lesson-корень без карточек (например, criteria-сценарий):
  // синтезируем уровни, чтобы оглавление содержало хотя бы одну строку.
  if (sections.length === 0 && scope && scope.kind !== 'course' && scope.kind !== 'program') {
    const lessonTitle =
      scope.kind === 'lesson' ? scope.title : (scope.ancestors?.lesson?.title ?? 'Без урока');
    const scenarioTitle =
      scope.kind === 'scenario'
        ? scope.title
        : (scope.ancestors?.scenario?.title ?? 'Без сценария');

    sections.push({
      anchorKey:
        scope.kind === 'lesson' && scope.id
          ? `lesson:${scope.id}`
          : syntheticAnchorKey('lesson', lessonTitle),
      title: lessonTitle,
      scenarios: [
        {
          anchorKey:
            scope.kind === 'scenario' && scope.id
              ? `scenario:${scope.id}`
              : syntheticAnchorKey('scenario', lessonTitle, scenarioTitle),
          title: scenarioTitle,
          cards: [],
        },
      ],
    });
  }

  return sections;
}

// -------------------------------------------------------------------------
// Генерация PDF
// -------------------------------------------------------------------------

/**
 * Генерирует PDF-документ и возвращает Blob.
 *
 * Структура PDF:
 * - Страницы 1..N: оглавление (нумерация «— i —»)
 * - Страницы N+1...: по одной карточке на страницу
 *
 * @remarks
 * Двухпроходная схема:
 * 1. Меряем количество страниц оглавления на отдельном документе с теми же
 *    опциями и шрифтом (layout детерминирован). Если число страниц меняется
 *    из-за длины номеров страниц в оглавлении, повторяем измерение до
 *    стабилизации (не более 3 попыток).
 * 2. Рендерим реальный документ, зная `tocPages`, и только после создания
 *    всех страниц добавляем аннотации ссылок на нужные страницы оглавления.
 *
 * @param documentTitle — заголовок документа (курс/программа/урок/сценарий/карточка).
 * @param stages — этапы из authoring.idea (игнорируются, оглавление строится из структуры).
 * @param cardEntries — карточки в порядке документа.
 * @param lessons — доступные уроки.
 * @param scenarios — доступные сценарии.
 * @param options — опции генерации (шрифт, подсказки).
 * @param sections — универсальная модель оглавления (если не задана, строится здесь).
 * @returns Blob с PDF.
 */
export async function generatePdf(
  documentTitle: string,
  stages: IdeaStage[],
  cardEntries: CardEntry[],
  lessons: readonly Lesson[],
  scenarios: readonly Scenario[],
  options: PdfGenerationOptions,
  sections?: readonly PdfTocLesson[],
): Promise<Blob> {
  // Lazy load jsPDF to reduce initial bundle size
  const jsPDFModule = await import('jspdf');
  const JsPDFConstructor = (jsPDFModule.default ?? jsPDFModule) as unknown as jsPDFConstructor;

  // Фабрика документа: одинаковые опции и шрифт для измерения и реальной генерации
  const createDocument = (): jsPDFInstance => {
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

    return doc;
  };

  // --- Проход 1: измерение количества страниц оглавления ---
  let tocPages = 1;
  for (let attempt = 0; attempt < 3; attempt++) {
    const measureDoc = createDocument();
    const measureAnchors: PdfAnchorMap = new Map();
    measureAnchors.set('toc', { page: 1, top: MARGIN });
    for (let i = 0; i < cardEntries.length; i++) {
      measureAnchors.set(`card:${cardEntries[i].cardId}`, {
        page: tocPages + i + 1,
        top: MARGIN,
      });
    }

    renderTitlePage(
      measureDoc,
      documentTitle,
      cardEntries,
      lessons,
      scenarios,
      measureAnchors,
      [],
      sections,
    );

    const measured = Math.max(1, measureDoc.getNumberOfPages());
    if (measured === tocPages) break;
    tocPages = measured;
  }

  // --- Карта якорей ---
  const anchors: PdfAnchorMap = new Map();
  anchors.set('toc', { page: 1, top: MARGIN });
  for (let i = 0; i < cardEntries.length; i++) {
    anchors.set(`card:${cardEntries[i].cardId}`, { page: tocPages + i + 1, top: MARGIN });
  }

  // --- Проход 2: реальный документ ---
  const doc = createDocument();
  const tocLinks: TocLink[] = [];
  renderTitlePage(doc, documentTitle, cardEntries, lessons, scenarios, anchors, tocLinks, sections);

  // Измеряем реальное количество страниц TOC — оно может отличаться от
  // измеренного в проходе 1 из-за переполнений при рендере. Пересчитываем
  // якоря карточек на основе реального tocPages.
  const realTocPages = Math.max(1, doc.getNumberOfPages());
  if (realTocPages !== tocPages) {
    for (let i = 0; i < cardEntries.length; i++) {
      anchors.set(`card:${cardEntries[i].cardId}`, {
        page: realTocPages + i + 1,
        top: MARGIN,
      });
    }
  }

  const showHints = options.showHints ?? false;
  const lessonIdByTitle = buildLessonIdByTitle(lessons);
  const scenarioIdByTitle = buildScenarioIdByTitle(scenarios);

  for (let i = 0; i < cardEntries.length; i++) {
    const entry = cardEntries[i];
    const pageNum = tocPages + i + 1;
    const lessonId = entry.card.lessonId
      ? String(entry.card.lessonId)
      : lessonIdByTitle.get(entry.lessonTitle);
    const scenarioId = entry.card.scenarioId
      ? String(entry.card.scenarioId)
      : scenarioIdByTitle.get(entry.scenarioTitle);

    doc.addPage();
    renderCard(
      doc,
      entry.card,
      entry.scenarioTitle,
      entry.lessonTitle,
      documentTitle,
      pageNum,
      showHints,
      anchors,
      {
        card: `card:${entry.cardId}`,
        ...(lessonId ? { lesson: `lesson:${lessonId}` } : {}),
        ...(scenarioId ? { scenario: `scenario:${scenarioId}` } : {}),
      },
    );
  }

  // --- Аннотации ссылок оглавления ---
  // doc.link() добавляет аннотацию на ТЕКУЩУЮ страницу, поэтому для каждой
  // строки переключаемся на её страницу оглавления. Пропускаем ссылки с
  // невалидными target.page (например, если карточка отсутствует в документе).
  const totalPages = doc.getNumberOfPages();
  for (const link of tocLinks) {
    const target = anchors.get(link.key);
    if (!target || target.page < 1 || target.page > totalPages) continue;
    doc.setPage(link.tocPage);
    doc.link(link.x, link.y, link.width, link.height, {
      pageNumber: target.page,
      top: target.top,
      magFactor: 'XYZ',
    });
  }

  // --- Закладки (outline) ---
  buildOutline(doc, documentTitle, cardEntries, lessons, scenarios, anchors, sections);

  // jsPDF 4.x: doc.output('blob') может падать с getPageInfo objId error
  // при наличии аннотаций/закладок. Fallback на datauri → Blob.
  try {
    return doc.output('blob');
  } catch {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dataUri = (doc.output('datauristring') as any) as string;
    const byteString = atob(dataUri.split(',')[1]);
    const ab = new ArrayBuffer(byteString.length);
    const ia = new Uint8Array(ab);
    for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i);
    return new Blob([ab], { type: 'application/pdf' });
  }
}

/**
 * Строит дерево закладок из универсальной модели оглавления.
 *
 * @remarks
 * Закладки — опциональная возможность jsPDF: при отсутствии плагина или
 * ошибке генерация PDF не должна падать. Для уроков и сценариев закладка
 * ведёт на страницу их первой карточки (контент), а не на строку оглавления;
 * `lesson:*`/`scenario:*` якоря используются как fallback. Корневая закладка
 * всегда называется заголовком документа (курс/программа/урок/сценарий/
 * карточка), а доступные уровни берутся из модели секций.
 *
 * @param doc — jsPDF документ.
 * @param documentTitle — заголовок документа (корневая закладка).
 * @param cardEntries — карточки в порядке документа.
 * @param lessons — доступные уроки.
 * @param scenarios — доступные сценарии.
 * @param anchors — карта якорей.
  * @param sections — универсальная модель оглавления.
  */
 function buildOutline(
  doc: jsPDFInstance,
  documentTitle: string,
  cardEntries: CardEntry[],
  lessons: readonly Lesson[],
  scenarios: readonly Scenario[],
  anchors: PdfAnchorMap,
  sections?: readonly PdfTocLesson[],
): void {
  const outline = doc.outline;
  if (!outline) return;

  try {
    const resolvedSections = sections ?? buildPdfTocSections(cardEntries, lessons, scenarios);
    const totalPages = doc.getNumberOfPages();
    const rootItem = outline.add(null, documentTitle || 'Курс', { pageNumber: 1 });

    for (const lesson of resolvedSections) {
      const lessonPage =
        (lesson.firstCardId ? anchors.get(`card:${lesson.firstCardId}`)?.page : undefined) ??
        anchors.get(lesson.anchorKey)?.page;
      if (!lessonPage || lessonPage < 1 || lessonPage > totalPages) continue;

      const lessonItem = outline.add(rootItem, lesson.title, { pageNumber: lessonPage });

      for (const scenario of lesson.scenarios) {
        const scenarioPage =
          (scenario.firstCardId ? anchors.get(`card:${scenario.firstCardId}`)?.page : undefined) ??
          anchors.get(scenario.anchorKey)?.page;
        if (!scenarioPage || scenarioPage < 1 || scenarioPage > totalPages) continue;

        const scenarioItem = outline.add(lessonItem, scenario.title, {
          pageNumber: scenarioPage,
        });

        for (const card of scenario.cards) {
          const anchor = anchors.get(`card:${card.id}`);
          if (!anchor || anchor.page < 1 || anchor.page > totalPages) continue;
          outline.add(scenarioItem, card.title || 'Карточка', { pageNumber: anchor.page });
        }
      }
    }
  } catch {
    // Закладки не критичны: PDF всё равно должен быть создан.
  }
}

// -------------------------------------------------------------------------
// Рендеринг титульной страницы
// -------------------------------------------------------------------------

/**
 * Рендерит титульную страницу с оглавлением.
 *
 * Оглавление строится из универсальной модели секций
 * ({@link buildPdfTocSections}), поэтому одинаково работает для course,
 * program, lesson, scenario и card-корней:
 * - Уроки (верхний уровень)
 * - Сценарии каждого урока
 * - Карточки каждого сценария (ключ — UUID карточки, а не заголовок)
 *
 * @remarks
 * Функция не добавляет ссылки сразу: она заполняет `anchors` позициями строк
 * (`lesson:*`, `scenario:*`) и складывает `TocLink` с указанием страницы
 * оглавления. Аннотации добавляются в `generatePdf` после создания всех
 * страниц — иначе `doc.link()` привязал бы их к текущей (первой) странице.
 *
 * @param doc — jsPDF документ.
 * @param documentTitle — заголовок документа.
 * @param cardEntries — карточки в порядке документа.
 * @param lessons — доступные уроки.
 * @param scenarios — доступные сценарии.
 * @param anchors — карта якорей (пополняется позициями строк оглавления).
 * @param tocLinks — коллекция ссылок (пополняется).
 * @param sections — универсальная модель оглавления (если не задана, строится здесь).
 */
export function renderTitlePage(
  doc: jsPDFInstance,
  documentTitle: string,
  cardEntries: CardEntry[],
  lessons: readonly Lesson[],
  scenarios: readonly Scenario[],
  anchors: PdfAnchorMap,
  tocLinks: TocLink[],
  sections?: readonly PdfTocLesson[],
): void {
  let y = MARGIN;
  const safeTitle = documentTitle ?? '';

  // Заголовок документа
  doc.setFontSize(18);
  doc.setTextColor(26, 26, 26);
  doc.text(safeTitle, MARGIN, y);
  y += 24;

  // Подзаголовок "Оглавление"
  doc.setFontSize(10);
  doc.setTextColor(102, 102, 102);
  doc.text('Оглавление', MARGIN, y);
  y += 20;

  const resolvedSections = sections ?? buildPdfTocSections(cardEntries, lessons, scenarios);

  // --- Оглавление ---
  for (const lesson of resolvedSections) {
    if (!lesson || lesson.scenarios.length === 0) continue;

    // Заголовок урока (с переносом длинных названий)
    const lessonStyle: TocRowStyle = {
      x: MARGIN,
      maxWidth: CONTENT_WIDTH - 20,
      fontSize: 12,
      color: [51, 51, 51],
    };
    const lessonLayout = measureTocRow(doc, lesson.title, lessonStyle);

    // Проверяем переполнение перед заголовком урока
    if (y + lessonLayout.height > PAGE_HEIGHT - MARGIN - 20) {
      doc.addPage();
      y = MARGIN;
    }

    // Якорь строки урока — цель ссылки «назад в оглавление» со страницы карточки
    anchors.set(lesson.anchorKey, { page: doc.getNumberOfPages(), top: y });

    const lessonRect = drawTocRow(doc, y, lessonStyle, lessonLayout);
    if (lesson.firstCardId) {
      pushTocLink(tocLinks, `card:${lesson.firstCardId}`, lessonRect, doc.getNumberOfPages());
    }
    y += Math.max(lessonLayout.height, 16);

    // Рендерим сценарии (порядок уже задан моделью секций)
    for (const scenario of lesson.scenarios) {
      if (!scenario) continue;
      const pageRef = scenario.firstCardId
        ? anchors.get(`card:${scenario.firstCardId}`)?.page
        : undefined;
      const pageStr = pageRef ? ` → с. ${pageRef}` : '';
      const scenarioText = `  • ${scenario.title}${pageStr}`;

      const scenarioStyle: TocRowStyle = {
        x: MARGIN + 10,
        maxWidth: CONTENT_WIDTH - 20,
        fontSize: 9,
        color: [85, 85, 85],
      };
      const scenarioLayout = measureTocRow(doc, scenarioText, scenarioStyle);

      if (y + scenarioLayout.height > PAGE_HEIGHT - MARGIN - 20) {
        doc.addPage();
        y = MARGIN;
      }

      // Якорь строки сценария — цель ссылки «назад в оглавление»
      anchors.set(scenario.anchorKey, { page: doc.getNumberOfPages(), top: y });

      const scenarioRect = drawTocRow(doc, y, scenarioStyle, scenarioLayout);
      if (scenario.firstCardId) {
        pushTocLink(tocLinks, `card:${scenario.firstCardId}`, scenarioRect, doc.getNumberOfPages());
      }
      y += scenarioLayout.height + 4;

      // Рендерим карточки этого сценария
      if (scenario.cards.length === 0) continue;

      // Отступ перед карточками
      y += 4;

      const cardStyle: TocRowStyle = {
        x: MARGIN + 30,
        maxWidth: CONTENT_WIDTH - 50,
        fontSize: 7,
        color: [136, 136, 136],
      };

      for (const cardRef of scenario.cards) {
        const cardAnchor = anchors.get(`card:${cardRef.id}`);
        const cardPageStr = cardAnchor ? ` → с. ${cardAnchor.page}` : '';
        const cardText = `    ‣ ${cardRef.title}${cardPageStr}`;
        const cardLayout = measureTocRow(doc, cardText, cardStyle);

        if (y + cardLayout.height > PAGE_HEIGHT - MARGIN - 20) {
          doc.addPage();
          y = MARGIN;
        }

        const cardRect = drawTocRow(doc, y, cardStyle, cardLayout);
        if (cardAnchor) {
          pushTocLink(tocLinks, `card:${cardRef.id}`, cardRect, doc.getNumberOfPages());
        }

        y += cardLayout.height + 2;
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
 * - Ссылка «← Оглавление»
 * - Название урока (кликабельная ссылка на строку в оглавлении)
 * - Разделитель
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
 * @param anchors — карта якорей.
 * @param anchorKeys — ключи якорей карточки, урока и сценария.
 */
export function renderCard(
  doc: jsPDFInstance,
  card: Card,
  scenarioTitle: string,
  lessonTitle: string,
  courseTitle: string,
  pageNum: number,
  showHints: boolean,
  anchors: PdfAnchorMap,
  anchorKeys: CardAnchorKeys,
): void {
  let y = MARGIN;

  // -- Ссылка "← Оглавление" --
  const TOC_LABEL = '← Оглавление';
  const TOC_FONT_SIZE = 8;
  const SHIFT_LINK = PAGE_WIDTH / 2 - MARGIN;
  doc.setFontSize(TOC_FONT_SIZE);
  doc.setTextColor(51, 102, 204);
  doc.text(TOC_LABEL, SHIFT_LINK, y);

  const tocTarget = anchors.get('toc');
  if (tocTarget) {
    const tocWidth = doc.getTextWidth(TOC_LABEL);
    if (Number.isFinite(tocWidth) && tocWidth > 0) {
      doc.link(SHIFT_LINK, y - TOC_FONT_SIZE * 0.85, tocWidth, TOC_FONT_SIZE * 1.3, {
        pageNumber: tocTarget.page,
        top: tocTarget.top,
        magFactor: 'XYZ',
      });
    }
  }

  // --- Название урока (кликабельная ссылка на соответствующий раздел в оглавлении) ---
  const LESSON_FONT_SIZE = 10;
  doc.setFontSize(LESSON_FONT_SIZE);
  const safeLessonTitle = lessonTitle ?? '';
  const lessonTarget = anchorKeys.lesson ? anchors.get(anchorKeys.lesson) : undefined;
  if (lessonTarget !== undefined && safeLessonTitle.length > 0) {
    doc.setTextColor(51, 102, 204);
    doc.text(safeLessonTitle, MARGIN, y);
    const textWidth = doc.getTextWidth(safeLessonTitle);
    if (Number.isFinite(textWidth) && textWidth > 0) {
      doc.link(MARGIN, y - LESSON_FONT_SIZE * 0.85, textWidth, LESSON_FONT_SIZE * 1.3, {
        pageNumber: lessonTarget.page,
        top: lessonTarget.top,
        magFactor: 'XYZ',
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
  // Фиксируем у нижнего края страницы, чтобы номер не уезжал за пределы листа.
  renderFooter(doc, pageNum, PAGE_HEIGHT - MARGIN - 14, PAGE_WIDTH, MARGIN);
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
