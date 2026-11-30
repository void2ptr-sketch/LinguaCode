/**
 * Типы jsPDF для строгой типизации.
 *
 * @remarks
 * Вынесены в отдельный файл, чтобы не дублировать в каждом модуле PDF.
 * Не следует редактировать вручную — синхронизировать с версией jspdf.
 */

/** Конструктор jsPDF. */
export type jsPDFConstructor = new (options?: {
  orientation?: string;
  unit?: string;
  format?: string;
  compress?: boolean;
}) => jsPDFInstance;

/**
 * Плагин закладок jsPDF (outline).
 *
 * @remarks
 * Тип намеренно свободный (`unknown` для дескрипторов), чтобы не зависеть от
 * конкретной версии jsPDF. Плагин может отсутствовать в некоторых сборках,
 * поэтому в `jsPDFInstance` он опционален.
 */
export type jsPDFOutline = {
  /**
   * Добавляет закладку.
   *
   * @param parent — родительский дескриптор (`null` — корень).
   * @param title — текст закладки.
   * @param options — параметры, обязательно номер целевой страницы.
   * @returns дескриптор добавленной закладки.
   */
  add(parent: unknown, title: string, options: { pageNumber: number }): unknown;
  /** Включает генерацию именованных назначений страниц (`page_N`). */
  createNamedDestinations: boolean;
};

/** Экземпляр jsPDF. */
export type jsPDFInstance = {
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
  setPage: (page: number) => void;
  setLineHeight: (value: number) => void;
  lineHeight: number;
  /** Плагин закладок (может отсутствовать в некоторых сборках jsPDF). */
  outline?: jsPDFOutline;
};
