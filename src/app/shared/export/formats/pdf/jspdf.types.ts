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
  setLineHeight: (value: number) => void;
  lineHeight: number;
};
