/**
 * Регистрация PDF Format Adapter в ExportRegistry.
 *
 * @remarks
 * Вызывается при инициализации приложения для регистрации PDF-формата.
 */

import { ExportRegistry } from '../../core/export-registry';
import { PdfFormatAdapter } from './pdf-adapter';

/**
 * Регистрирует PDF формат в переданном реестре.
 *
 * @param registry — ExportRegistry для регистрации.
 */
export function registerPdfFormat(registry: ExportRegistry): void {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  registry.registerFormat(PdfFormatAdapter as any);
}

/**
 * Инициализация PDF формата.
 *
 * @remarks
 * Вызывается один раз при старте приложения.
 */
export function initPdfFormat(): void {
  // TODO: Получение реестра из DI или глобального состояния
  // Для пока используем простую регистрацию
  const registry = new ExportRegistry();
  registerPdfFormat(registry);
}
