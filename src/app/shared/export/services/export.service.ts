/**
 * ExportService — главный сервис экспорта.
 *
 * @remarks
 * Запускает export pipeline, скачивает результат.
 * Использует Signal-based state: loading(), progress(), error().
 *
 * Pipeline:
 * 1. Fetch all entities via repository ports
 * 2. Run export pipeline (extract → normalize → enrich → serialize)
 * 3. Download the resulting blob
 */

import { Injectable, inject, signal } from '@angular/core';

import { ExportRegistry } from '../core/export-registry';
import { runExportPipeline } from '../core/export-pipeline';
import type {
  ExportEntityKind,
  ExportFormat,
  ExportOptions,
  ExportProgress,
  ExportResult,
} from '../types';
import { AppLoggerService } from '../../logger/app-logger.service';
import { ErrorToastService } from '../../ui/error-toast/error-toast.service';
import { CoursesApiService } from '../../../entities/course/api/courses-api.service';
import { ScenariosApiService } from '../../../entities/scenario/api/scenarios-api.service';
import { LessonsApiService } from '../../../entities/lesson/api/lessons-api.service';
import { CardsApiService } from '../../../entities/card/api/cards-api.service';
import { ProgramsApiService } from '../../../entities/program/api/programs-api.service';
import type { Lesson } from '../../../entities/course/model/lesson.types';
import type { Scenario } from '../../../entities/scenario/model/scenario.types';
import type { Card } from '../../../entities/card/model/card.types';
import type { BackendCardDto } from '../../../entities/card/model/card-backend-dto.types';
import { CardBackendAdapter } from '../../../entities/card/model/card-backend-adapter';

// ──────────────────────────────────────────────
// Глобальный реестр (инициализируется при старте)
// ──────────────────────────────────────────────

/** Глобальный ExportRegistry — инициализируется через initExportRegistry(). */
let _registry: ExportRegistry | null = null;

/**
 * Инициализирует глобальный ExportRegistry.
 *
 * @remarks
 * Вызывается один раз при старте приложения (в app.config.ts или bootstrap).
 * Регистрирует все entity- и format-адаптеры.
 *
 * @param registry — ExportRegistry для инициализации.
 */
export function initExportRegistry(registry: ExportRegistry): void {
  _registry = registry;
}

/**
 * Получает глобальный ExportRegistry.
 *
 * @throws Если registry не инициализирован.
 */
function getRegistry(): ExportRegistry {
  if (!_registry) {
    throw new Error('ExportRegistry not initialized. Call initExportRegistry() at app startup.');
  }
  return _registry;
}

/**
 * Экспорт-сервис: запускает pipeline и скачивает результат.
 *
 * @remarks
 * ExportService — главный сервис для экспорта любых сущностей
 * в любые поддерживаемые форматы (PDF, JSON).
 *
 * Использует Signal-based state:
 * - `loading()` — процесс экспорта
 * - `progress()` — прогресс (percent, status)
 * - `error()` — сообщение об ошибке
 */
@Injectable({ providedIn: 'root' })
export class ExportService {
  private readonly logger = inject(AppLoggerService);
  private readonly errorToast = inject(ErrorToastService);
  private readonly coursesApi = inject(CoursesApiService);
  private readonly scenariosApi = inject(ScenariosApiService);
  private readonly lessonsApi = inject(LessonsApiService);
  private readonly cardsApi = inject(CardsApiService);
  private readonly programsApi = inject(ProgramsApiService);

  // Signal-based state
  readonly loading = signal(false);
  readonly progress = signal<ExportProgress>({ percent: 0, status: 'idle' });
  readonly error = signal<string | null>(null);

  /**
   * Экспортирует сущность в указанный формат.
   *
   * @param entityKind — kind сущности (course, program, lesson, scenario, card).
   * @param entityId — ID сущности.
   * @param format — формат экспорта (pdf, json).
   * @param options — опции экспорта.
   * @returns ExportResult с blob и именем файла.
   */
  async export(
    entityKind: ExportEntityKind,
    entityId: string,
    format: ExportFormat,
    options: ExportOptions = {},
  ): Promise<ExportResult> {
    this.loading.set(true);
    this.error.set(null);
    this.progress.set({ percent: 0, status: 'starting' });

    try {
      // 1. Получаем registry
      const registry = getRegistry();

      // 2. Загружаем все сущности для dependency closure
      const allEntities = await this.fetchAllEntities(entityKind, entityId);

      // 3. Запускаем pipeline
      const result = await runExportPipeline(
        registry,
        entityKind,
        entityId,
        format,
        options,
        allEntities,
      );

      // 4. Скачиваем результат
      this.downloadBlob(result.blob, result.fileName);

      this.progress.set({ percent: 100, status: 'completed' });
      this.logger.info(`Export completed: ${result.fileName}`);

      return result;
    } catch (error) {
      const message = this.getErrorMessage(error);
      this.error.set(message);
      this.errorToast.show(error, message);
      this.logger.error(`Export failed for ${entityKind}(${entityId}):`, error);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Экспортирует курс в PDF.
   *
   * @param courseId — ID курса.
   * @param withHints — включать подсказки/ответы.
   */
  async exportCoursePdf(courseId: string, withHints: boolean): Promise<ExportResult> {
    return this.export('course', courseId, 'pdf', { includeHints: withHints });
  }

  /**
   * Экспортирует курс в JSON (CourseBundle).
   *
   * @param courseId — ID курса.
   * @param version — версия CourseBundle (v1 или v2).
   */
  async exportCourseJson(
    courseId: string,
    version: 'v1' | 'v2' = 'v2',
  ): Promise<ExportResult> {
    return this.export('course', courseId, 'json', { bundleVersion: version });
  }

  /**
   * Экспортирует сущность в JSON (CourseBundle).
   *
   * @param entityKind — kind сущности.
   * @param entityId — ID сущности.
   * @param version — версия CourseBundle.
   */
  async exportEntityJson(
    entityKind: ExportEntityKind,
    entityId: string,
    version: 'v1' | 'v2' = 'v2',
  ): Promise<ExportResult> {
    return this.export(entityKind, entityId, 'json', { bundleVersion: version });
  }

   /**
    * Загружает все сущности для dependency closure.
    *
    * @remarks
    * Для каждой сущности загружает полную иерархию:
    * Course → Programs → Lessons → Scenarios → Cards
    *
    * @param entityKind — kind корневой сущности.
    * @param entityId — ID корневой сущности.
    * @returns Record<entityKind, readonly unknown[]> для pipeline.
    */
   private async fetchAllEntities(
     entityKind: ExportEntityKind,
     entityId: string,
   ): Promise<Record<string, readonly unknown[]>> {
     const result: Record<string, readonly unknown[]> = {};

     switch (entityKind) {
        case 'course': {
          const bundle = await this.coursesApi.getBundle(entityId);
          result['course'] = [...bundle.courses];
          result['program'] = [...bundle.programs];
          result['lesson'] = [...bundle.lessons];
          result['scenario'] = [...bundle.scenarios];
          // Бэкенд может возвращать карточки в двух форматах:
          // 1. BackendCardDto[] (kind: 'SELECT', id: number, dataJson: JSONB string)
          // 2. Card[] (kind: 'select', id: string, dataJson: undefined/object)
          // Определяем формат по первому элементу и конвертируем при необходимости
          const rawCards = bundle.cards as unknown[];
          if (rawCards.length > 0) {
            const first = rawCards[0] as Record<string, unknown>;
            const kind = first['kind'];
            // BackendCardDto: kind в UPPER_CASE (SELECT) ИЛИ dataJson — строка (JSONB)
            // Frontend Card: kind в lowercase (select), dataJson — undefined/object
            const dataJson = first['dataJson'];
            const isBackendDto = typeof kind === 'string' && kind === kind.toUpperCase() && kind !== kind.toLowerCase()
              || typeof dataJson === 'string';
            result['card'] = isBackendDto
              ? CardBackendAdapter.toCards(rawCards as unknown as BackendCardDto[])
              : rawCards as Card[];
          } else {
            result['card'] = [];
          }
          break;
        }

        case 'program': {
          // Program → Lessons → Scenarios → Cards
          const program = await this.programsApi.getById(entityId);
          result['program'] = [program];

          // Fetch lessons
          const lessons = await this.fetchLessonsForProgram(entityId);
          result['lesson'] = [...lessons];

          // Fetch scenarios
          const scenarioIds = lessons.flatMap((l) => l.scenarioIds ?? []);
          const scenarios = await this.fetchScenariosByIds(scenarioIds);
          result['scenario'] = [...scenarios];

          // Fetch cards
          const cardIds = scenarios.flatMap(
            (s) => (s.cardSource.mode === 'fixed' || s.cardSource.mode === 'snapshot')
              ? (s.cardSource.cardIds ?? [])
              : [],
          );
          const cards = await this.fetchCardsByIds(cardIds);
          result['card'] = [...cards];
          break;
        }

        case 'lesson': {
          // Lesson → Scenarios → Cards
          const lessons = await this.fetchLessonsByIds([entityId]);
          result['lesson'] = [...lessons];

          const scenarios = await this.fetchScenariosForLesson(entityId);
          result['scenario'] = [...scenarios];

          const cardIds = scenarios.flatMap(
            (s) => (s.cardSource.mode === 'fixed' || s.cardSource.mode === 'snapshot')
              ? (s.cardSource.cardIds ?? [])
              : [],
          );
          const cards = await this.fetchCardsByIds(cardIds);
          result['card'] = [...cards];
          break;
        }

        case 'scenario': {
          // Scenario → Cards
          const scenarios = await this.fetchScenariosByIds([entityId]);
          result['scenario'] = [...scenarios];

          const scenario = scenarios[0] as Scenario | undefined;
          if (scenario) {
            const cardIds =
              (scenario.cardSource.mode === 'fixed' || scenario.cardSource.mode === 'snapshot')
                ? (scenario.cardSource.cardIds ?? [])
                : [];
            const cards = await this.fetchCardsByIds(cardIds);
            result['card'] = [...cards];
          }
          break;
        }

        case 'card': {
          // Card — leaf node, no dependencies
          const cards = await this.fetchCardsByIds([entityId]);
          result['card'] = [...cards];
          break;
        }

        default: {
          throw new Error(`Unsupported entity kind for export: ${entityKind}`);
        }
      }

      return result;
    }

    /**
     * Загружает карточки по ID.
     */
    private async fetchCardsByIds(cardIds: readonly string[]): Promise<readonly Card[]> {
      if (cardIds.length === 0) return [];
      return await this.cardsApi.getByIds(cardIds);
    }

    /**
     * Загружает сценарии по ID.
     */
    private async fetchScenariosByIds(scenarioIds: readonly string[]): Promise<readonly Scenario[]> {
      if (scenarioIds.length === 0) return [];
      return await this.scenariosApi.getByIdBatch(scenarioIds);
    }

    /**
     * Загружает сценарии для урока.
     */
    private async fetchScenariosForLesson(lessonId: string): Promise<readonly Scenario[]> {
      return this.scenariosApi.getByLessonId(lessonId);
    }

    /**
     * Загружает уроки для программы.
     */
    private async fetchLessonsForProgram(programId: string): Promise<readonly Lesson[]> {
      return this.lessonsApi.getByProgramId(programId);
    }

    /**
     * Загружает уроки по ID.
     */
    private async fetchLessonsByIds(lessonIds: readonly string[]): Promise<readonly Lesson[]> {
      if (lessonIds.length === 0) return [];
      const promises = lessonIds.map((id) => this.lessonsApi.getById(id));
      return await Promise.all(promises);
    }

   /**
    * Скачивает Blob через временный anchor.
    */
   private downloadBlob(blob: Blob, filename: string): void {
     const url = URL.createObjectURL(blob);
     const anchor = document.createElement('a');
     anchor.href = url;
     anchor.download = filename;
     anchor.click();
     URL.revokeObjectURL(url);
   }

   /**
    * Извлекает сообщение об ошибке.
    */
   private getErrorMessage(error: unknown): string {
     if (error instanceof Error) {
       return error.message;
     }
     return 'Произошла ошибка при экспорте';
   }
}
