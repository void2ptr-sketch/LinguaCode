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
  ExportScope,
} from '../types';
import { dedupeEntitiesById } from '../core/entity-ordering';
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

      // 3. Определяем область экспорта: явная из options либо минимальная,
      //    выведенная из загруженных сущностей (backward compatible).
      const scope = options.scope ?? this.deriveScope(entityKind, entityId, allEntities);
      const resolvedOptions: ExportOptions = { ...options, scope };

      // 4. Запускаем pipeline
      const result = await runExportPipeline(
        registry,
        entityKind,
        entityId,
        format,
        resolvedOptions,
        allEntities,
      );

      // 5. Скачиваем результат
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
  async exportCourseJson(courseId: string, version: 'v1' | 'v2' = 'v2'): Promise<ExportResult> {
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
    // Все коллекции присутствуют всегда — адаптеры могут безопасно читать
    // любую из них, даже если для данного kind она пуста.
    const result: Record<string, readonly unknown[]> = {
      course: [],
      program: [],
      lesson: [],
      scenario: [],
      card: [],
    };

    switch (entityKind) {
      case 'course': {
        const bundle = await this.coursesApi.getBundle(entityId);
        result['course'] = dedupeEntitiesById(bundle.courses);
        result['program'] = dedupeEntitiesById(bundle.programs);
        result['lesson'] = dedupeEntitiesById(bundle.lessons);
        result['scenario'] = dedupeEntitiesById(bundle.scenarios);
        result['card'] = dedupeEntitiesById(this.normalizeBundleCards(bundle.cards));
        break;
      }

      case 'program': {
        // Program → Lessons → Scenarios → Cards
        const program = await this.programsApi.getById(entityId);
        const lessons = dedupeEntitiesById(await this.lessonsApi.getByProgramId(entityId));
        const scenarios = await this.fetchScenariosForLessons(lessons);
        const cards = await this.fetchCardsForScenarios(scenarios);

        result['program'] = [program];
        result['lesson'] = lessons;
        result['scenario'] = scenarios;
        result['card'] = cards;
        break;
      }

      case 'lesson': {
        // Lesson → Scenarios → Cards
        const lesson = await this.lessonsApi.getById(entityId);
        const scenarios = await this.fetchScenariosForLessons([lesson]);
        const cards = await this.fetchCardsForScenarios(scenarios);

        result['lesson'] = [lesson];
        result['scenario'] = scenarios;
        result['card'] = cards;
        break;
      }

      case 'scenario': {
        // Scenario → Cards (criteria-сценарии не дают статических cardIds)
        const scenario = await this.scenariosApi.getById(entityId);
        const cards = await this.fetchCardsForScenarios([scenario]);

        result['scenario'] = [scenario];
        result['card'] = cards;
        break;
      }

      case 'card': {
        // Card — лист иерархии; предки приходят из scope.
        const card = await this.cardsApi.getById(entityId);
        result['card'] = [card];
        break;
      }

      default: {
        throw new Error(`Unsupported entity kind for export: ${entityKind}`);
      }
    }

    return result;
  }

  /**
   * Нормализует карточки из CourseBundle.
   *
   * @remarks
   * Бэкенд может возвращать карточки в двух форматах:
   * 1. BackendCardDto[] (kind: 'SELECT', id: number, dataJson: JSONB string)
   * 2. Card[] (kind: 'select', id: string, dataJson: undefined/object)
   * Формат определяется по первому элементу.
   */
  private normalizeBundleCards(rawCards: readonly unknown[] | undefined): readonly Card[] {
    if (!rawCards || rawCards.length === 0) return [];

    const first = rawCards[0] as Record<string, unknown>;
    const kind = first['kind'];
    const dataJson = first['dataJson'];
    const content = first['content'];
    // BackendCardDto: kind в UPPER_CASE (SELECT) ИЛИ dataJson/content — строка (JSONB)
    // Frontend Card: kind в lowercase (select), dataJson/content — undefined/object
    const isBackendDto =
      (typeof kind === 'string' && kind === kind.toUpperCase() && kind !== kind.toLowerCase()) ||
      typeof dataJson === 'string' ||
      typeof content === 'string';

    return isBackendDto
      ? CardBackendAdapter.toCards(rawCards as unknown as BackendCardDto[])
      : (rawCards as Card[]);
  }

  /**
   * Загружает сценарии для набора уроков.
   *
   * @remarks
   * Объединяет два источника: `getByLessonId` (включает сценарии, созданные
   * через GUI и ещё не попавшие в `lesson.scenarioIds`) и `getByIdBatch` по
   * `lesson.scenarioIds` (гарантирует порядок и сценарии без обратной связи).
   * Результат дедуплицируется по `id` с сохранением порядка.
   */
  private async fetchScenariosForLessons(lessons: readonly Lesson[]): Promise<readonly Scenario[]> {
    const groups = await Promise.all(
      lessons.map(async (lesson) => {
        const scenarioIds = lesson.scenarioIds ?? [];
        const [byLesson, byIds] = await Promise.all([
          this.safeFetch(() => this.scenariosApi.getByLessonId(lesson.id)),
          scenarioIds.length > 0
            ? this.safeFetch(() => this.scenariosApi.getByIdBatch(scenarioIds))
            : Promise.resolve<readonly Scenario[]>([]),
        ]);
        return [...byLesson, ...byIds];
      }),
    );

    return dedupeEntitiesById(groups.flat());
  }

  /**
   * Загружает карточки для набора сценариев.
   *
   * @remarks
   * `criteria`-сценарии не имеют статических `cardIds` и не дают карточек
   * (документированное ограничение), но это не является ошибкой.
   */
  private async fetchCardsForScenarios(scenarios: readonly Scenario[]): Promise<readonly Card[]> {
    const cardIds = scenarios.flatMap((scenario) =>
      scenario.cardSource.mode === 'fixed' || scenario.cardSource.mode === 'snapshot'
        ? (scenario.cardSource.cardIds ?? [])
        : [],
    );
    if (cardIds.length === 0) return [];
    return dedupeEntitiesById(await this.cardsApi.getByIds(cardIds));
  }

  /**
   * Безопасно выполняет запрос: при ошибке возвращает пустой массив.
   *
   * @remarks
   * Нужен для merge-логики: один недоступный источник не должен ломать
   * весь экспорт, если второй источник вернул данные.
   */
  private async safeFetch<T>(loader: () => Promise<readonly T[]>): Promise<readonly T[]> {
    try {
      return await loader();
    } catch {
      return [];
    }
  }

  /**
   * Выводит минимальную область экспорта из загруженных сущностей.
   *
   * @remarks
   * Приоритет: course → program → lesson → scenario → card. Нужна для
   * обратной совместимости: старые вызовы `export()` без `scope` продолжают
   * работать и получают корректный заголовок документа.
   */
  private deriveScope(
    entityKind: ExportEntityKind,
    entityId: string,
    allEntities: Record<string, readonly unknown[]>,
  ): ExportScope {
    const priority: readonly string[] = ['course', 'program', 'lesson', 'scenario', 'card'];
    for (const key of priority) {
      const first = allEntities[key]?.[0] as { title?: unknown } | undefined;
      const title = typeof first?.title === 'string' ? first.title.trim() : '';
      if (title.length > 0) {
        return { kind: entityKind, id: entityId, title };
      }
    }
    return { kind: entityKind, id: entityId, title: entityId };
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
