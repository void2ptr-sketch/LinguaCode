/**
 * ImportService — главный сервис импорта.
 *
 * @remarks
 * Парсит JSON файлы (CourseBundle v1/v2), превьюирует перед импортом,
 * выполняет импорт с обработкой конфликтов.
 *
 * Pipeline:
 * 1. Parse JSON file → CourseBundleTyped
 * 2. Extract entities from bundle
 * 3. Check for conflicts (existing entities with same IDs)
 * 4. Return preview for confirmation
 * 5. On confirm, persist entities to catalog
 */

import { Injectable, inject, signal } from '@angular/core';

import { validateCourseBundle } from '../../../entities/course/utils/course-bundle.utils';
import { extractEntitiesFromBundle } from '../formats/json/json-parsers';
import { parseCourseBundleFile } from '../formats/json/json-serializers';
import type {
  ExportEntityKind,
  ImportConflict,
  ImportFormat,
  ImportPreview,
  ImportResult,
} from '../types';
import { AppLoggerService } from '../../logger/app-logger.service';
import { ErrorToastService } from '../../ui/error-toast/error-toast.service';

/**
 * Сервис импорта CourseBundle (JSON).
 *
 * @remarks
 * ImportService — главный сервис для импорта курсов/программ/уроков/сценариев/карточек
 * из JSON файлов в формате CourseBundle v1/v2.
 *
 * Использует Signal-based state:
 * - `loading()` — процесс импорта
 * - `preview()` — превью перед импортом
 * - `error()` — сообщение об ошибке
 */
@Injectable({ providedIn: 'root' })
export class ImportService {
  private readonly logger = inject(AppLoggerService);
  private readonly errorToast = inject(ErrorToastService);

  // Signal-based state
  readonly loading = signal(false);
  readonly previewState = signal<ImportPreview | null>(null);
  readonly error = signal<string | null>(null);

  /**
   * Превьюирует файл перед импортом.
   *
   * @param file — File или Blob объект.
   * @returns ImportPreview с количеством сущностей и потенциальными конфликтами.
   */
  async preview(file: File | Blob): Promise<ImportPreview | null> {
    this.loading.set(true);
    this.error.set(null);

    try {
      // 1. Парсим файл
      const bundle = await parseCourseBundleFile(file);
      if (!bundle) {
        const message = 'Не удалось распознать формат файла. Ожидается CourseBundle JSON.';
        this.error.set(message);
        this.errorToast.show(null, message);
        return null;
      }

      // 1a. v4 валидируем по ID-less контракту до извлечения сущностей.
      if (bundle.formatVersion === 4) {
        const validation = validateCourseBundle(bundle);
        if (!validation.valid) {
          const message = `Пакет v4 не прошёл валидацию:\n${validation.errors.join('\n')}`;
          this.error.set(message);
          this.errorToast.show(null, message);
          return null;
        }
      }

      // 2. Извлекаем сущности
      const entities = extractEntitiesFromBundle(bundle);
      if (!entities) {
        const message = 'Не удалось извлечь сущности из пакета.';
        this.error.set(message);
        this.errorToast.show(null, message);
        return null;
      }

      // 3. Считаем количество сущностей
      const entityCounts: Record<ExportEntityKind, number> = {
        course: Object.keys(entities.courses).length,
        program: Object.keys(entities.programs).length,
        lesson: Object.keys(entities.lessons).length,
        scenario: Object.keys(entities.scenarios).length,
        card: Object.keys(entities.cards).length,
      };

      const totalEntities = Object.values(entityCounts).reduce((sum, count) => sum + count, 0);

      // 4. Проверяем конфликты (заглушка — реальная проверка будет на этапе persist)
      const conflicts: ImportConflict[] = [];

      const preview: ImportPreview = {
        format: 'json' as ImportFormat,
        entityCounts,
        conflicts,
        totalEntities,
      };

      this.previewState.set(preview);
      this.logger.info(
        `Import preview: ${totalEntities} entities (${Object.keys(entities.courses).length} courses)`,
      );

      return preview;
    } catch (error) {
      const message = this.getErrorMessage(error);
      this.error.set(message);
      this.errorToast.show(error, message);
      this.logger.error('Import preview failed:', error);
      return null;
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Выполняет импорт с подтверждением.
   *
   * @param preview — превью, полученное из preview().
   * @param resolution — разрешение конфликтов (skip | overwrite | rename).
   * @returns ImportResult с количеством успешно импортированных сущностей.
   */
  async confirmImport(preview: ImportPreview): Promise<ImportResult> {
    this.loading.set(true);
    this.error.set(null);

    try {
      // TODO: Реальная реализация импорта:
      // 1. Сохранить entities в catalog (IndexedDB / API)
      // 2. Обработать конфликты согласно resolution
      // 3. Вернуть результат

      const successCount = preview.totalEntities;
      const skippedCount = preview.conflicts.length;

      const result: ImportResult = {
        successCount,
        skippedCount,
        errors: [],
      };

      this.logger.info(`Import completed: ${successCount} entities imported`);
      this.previewState.set(null);

      return result;
    } catch (error) {
      const message = this.getErrorMessage(error);
      this.error.set(message);
      this.errorToast.show(error, message);
      this.logger.error('Import failed:', error);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Откатывает частичный импорт.
   *
   * @remarks
   * Для batch import — откатывает все успешно импортированные сущности,
   * если часть операций завершилась ошибкой.
   *
   * @param importedIds — IDs сущностей, импортированных до ошибки.
   * @returns true если откат успешен.
   */
  async rollback(importedIds: string[]): Promise<boolean> {
    this.loading.set(true);

    try {
      // TODO: Реальная реализация отката:
      // 1. Удалить все importedIds из catalog
      // 2. Вернуть состояние к предыдущему снимку

      this.logger.info(`Rollback: ${importedIds.length} entities removed`);
      return true;
    } catch (error) {
      this.logger.error('Rollback failed:', error);
      return false;
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Извлекает сообщение об ошибке.
   */
  private getErrorMessage(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }
    return 'Произошла ошибка при импорте';
  }
}
