/**
 * Реестр для импорта: парсеры и валидаторы.
 *
 * @remarks
 * Domain-agnostic — не знает о доменных моделях.
 */

import type { ImportFormat } from '../types';

/** Парсер импорта: превращает сырые данные в распаршенные. */
export type ImportParser = (raw: unknown, format: ImportFormat) => Record<string, unknown>[];

/** Валидатор импорта: проверяет распаршенные данные, возвращает массив ошибок. */
export type ImportValidator = (parsed: Record<string, unknown>[]) => string[];

/**
 * Реестр импорта: парсеры и валидаторы по формату.
 */
export class ImportRegistry {
  private readonly parsers = new Map<ImportFormat, ImportParser>();
  private readonly validators = new Map<ImportFormat, ImportValidator[]>();

  /**
   * Регистрирует парсер для формата.
   * @param format — формат импорта.
   * @param parser — функция парсинга.
   */
  registerParser(format: ImportFormat, parser: ImportParser): void {
    this.parsers.set(format, parser);
  }

  /**
   * Регистрирует валидатор для формата.
   * @param format — формат импорта.
   * @param validator — функция валидации.
   */
  registerValidator(format: ImportFormat, validator: ImportValidator): void {
    const existing = this.validators.get(format) ?? [];
    existing.push(validator);
    this.validators.set(format, existing);
  }

  /**
   * Получает парсер для формата.
   * @param format — формат импорта.
   * @returns Парсер или undefined.
   */
  getParser(format: ImportFormat): ImportParser | undefined {
    return this.parsers.get(format);
  }

  /**
   * Получает валидаторы для формата.
   * @param format — формат импорта.
   * @returns Массив валидаторов.
   */
  getValidators(format: ImportFormat): ImportValidator[] {
    return this.validators.get(format) ?? [];
  }
}
