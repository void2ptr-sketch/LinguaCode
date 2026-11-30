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
  ExportBundleVersion,
  ExportEntityKind,
  ExportFormat,
  ExportOptions,
  ExportProgress,
  ExportResult,
  ExportScope,
  ExportWarning,
} from '../types';
import { dedupeEntitiesById, toStringIds } from '../core/entity-ordering';
import { V5SharingService } from './v5-sharing.service';
import { parseV5Bundle, serializeV5Bundle, getV5ExportFileName } from '../formats/v5';
import { convertV5ToFlat } from '../formats/v5/v5-to-flat';
import { AppLoggerService } from '../../logger/app-logger.service';
import { ErrorToastService } from '../../ui/error-toast/error-toast.service';
import { CoursesApiService } from '../../../entities/course/api/courses-api.service';
import { ScenariosApiService } from '../../../entities/scenario/api/scenarios-api.service';
import { LessonsApiService } from '../../../entities/lesson/api/lessons-api.service';
import { CardsApiService } from '../../../entities/card/api/cards-api.service';
import { ProgramsApiService } from '../../../entities/program/api/programs-api.service';
import type { Course, Lesson } from '../../../entities/course/model';
import type { Program } from '../../../entities/program/model';
import type { Scenario } from '../../../entities/scenario/model/scenario.types';
import type { Card, CardIndexMetaOverride } from '../../../entities/card/model';
import type { BackendCardDto } from '../../../entities/card/model/card-backend-dto.types';
import { CardBackendAdapter } from '../../../entities/card/model/card-backend-adapter';
import { loadCardIndexMetaOverrides } from '../../../entities/card/storage/card-index-meta.storage';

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
  private readonly v5Sharing = inject(V5SharingService);

  // Signal-based state
  readonly loading = signal(false);
  readonly progress = signal<ExportProgress>({ percent: 0, status: 'idle' });
  readonly error = signal<string | null>(null);
  /** Нефатальные предупреждения последнего экспорта. */
  readonly warnings = signal<readonly ExportWarning[]>([]);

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
    this.warnings.set([]);
    this.progress.set({ percent: 0, status: 'starting' });

    const bundleVersion = options.bundleVersion ?? 'v4';

    try {
      // ── V5 path: Educational Sharing API ──────────────────────────────
      if (bundleVersion === 'v5' && format === 'json') {
        return await this.exportV5Json(entityKind, entityId, options);
      }

      if (bundleVersion === 'v5' && format === 'pdf') {
        return await this.exportV5Pdf(entityKind, entityId, options);
      }

      // 1. Получаем registry
      const registry = getRegistry();

      // 2. Загружаем все сущности для dependency closure (+ предков для v3)
      const allEntities = await this.fetchAllEntities(entityKind, entityId, options.scope);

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

      // Backend-предупреждения (course bundle) + локальная диагностика
      // трансформера (v4 warnings) должны дойти до UI вместе.
      const combinedWarnings: readonly ExportWarning[] = [
        ...this.warnings(),
        ...(result.warnings ?? []),
      ];
      if (combinedWarnings.length > 0) {
        this.warnings.set(combinedWarnings);
      }

      return { ...result, warnings: combinedWarnings };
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
   * @param version — версия CourseBundle (по умолчанию v4 — ID-less).
   */
  async exportCourseJson(
    courseId: string,
    version: ExportBundleVersion = 'v4',
  ): Promise<ExportResult> {
    return this.export('course', courseId, 'json', { bundleVersion: version });
  }

  /**
   * Экспортирует сущность в JSON (CourseBundle).
   *
   * @remarks
   * Строковый третий аргумент нормализуется в `{ bundleVersion }`.
   * По умолчанию используется node-scoped v5 (Educational Sharing API);
   * `scope` и `sourceAuthorId` пробрасываются в pipeline. Явный `v1`/`v2`/`v3`/`v4`
   * по-прежнему поддерживается для обратной совместимости.
   *
   * @param entityKind — kind сущности.
   * @param entityId — ID сущности.
   * @param options — опции экспорта или версия CourseBundle.
   */
  async exportEntityJson(
    entityKind: ExportEntityKind,
    entityId: string,
    options: ExportOptions | ExportBundleVersion = {},
  ): Promise<ExportResult> {
    const resolvedOptions: ExportOptions =
      typeof options === 'string' ? { bundleVersion: options } : { ...options };
    if (!resolvedOptions.bundleVersion) {
      resolvedOptions.bundleVersion = 'v5';
    }
    return this.export(entityKind, entityId, 'json', resolvedOptions);
  }

  /**
   * Экспортирует через Educational Sharing API v5 (JSON).
   *
   * @remarks
   * Backend сам собирает иерархию — не нужен dependency closure.
   * Возвращает Blob с v5 nested-JSON.
   *
   * @param entityKind — kind сущности.
   * @param entityId — ID сущности.
   * @param options — опции экспорта.
   * @returns ExportResult с Blob v5 JSON.
   */
  private async exportV5Json(
    entityKind: ExportEntityKind,
    entityId: string,
    options: ExportOptions,
  ): Promise<ExportResult> {
    let data: unknown;

    switch (entityKind) {
      case 'course':
        data = await this.v5Sharing.exportCourse(entityId);
        break;
      case 'program':
        data = await this.v5Sharing.exportProgram(entityId);
        break;
      case 'lesson':
        data = await this.v5Sharing.exportLesson(entityId);
        break;
      case 'scenario':
        data = await this.v5Sharing.exportScenario(entityId);
        break;
      case 'card':
        data = await this.v5Sharing.exportCard(entityId);
        break;
      default:
        throw new Error(`Неподдерживаемый kind для v5-экспорта: ${entityKind}`);
    }

    if (!data) {
      throw new Error(`Экспорт v5 вернул пустой ответ для ${entityKind}(${entityId})`);
    }

    // Парсим ответ в ObjectResponse
    const response = { data } as { data: unknown };

    const bundle = parseV5Bundle(response);

    if (!bundle) {
      // Fallback: если бэкенд вернул v4-формат (flat courses/programs),
      // сериализуем как есть с суффиксом v4
      const isV4 =
        typeof data === 'object' &&
        data !== null &&
        (Array.isArray((data as Record<string, unknown>)['courses']) ||
          Array.isArray((data as Record<string, unknown>)['programs']));

      if (isV4) {
        this.logger.info(
          `V5 export: backend returned v4 format for ${entityKind}(${entityId}), using v4 fallback`,
        );
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const scope = options.scope ?? { kind: entityKind, id: entityId, title: entityId };
        const fileName = `${scope.kind}-${scope.title || 'export'}-v4-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.json`;
        return { format: 'json', blob, fileName };
      }

      // Unknown format — fallback to raw serialization
      this.logger.warn(
        `V5 export: response is not a valid v5 bundle for ${entityKind}(${entityId})`,
      );
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const scope = options.scope ?? { kind: entityKind, id: entityId, title: entityId };
      const fileName = getV5ExportFileName(scope);
      return { format: 'json', blob, fileName };
    }

    // Сериализуем в Blob
    const blob = serializeV5Bundle(bundle);
    const scope = options.scope ?? { kind: entityKind, id: entityId, title: entityId };
    const fileName = getV5ExportFileName(scope);

    return { format: 'json', blob, fileName };
  }

  /**
   * Экспортирует через Educational Sharing API v5 (PDF).
   *
   * @remarks
   * 1. Получаем v5 JSON через Educational Sharing API
   * 2. Преобразуем v5 nested → flat entities
   * 3. Запускаем PDF-пайплайн с flat entities
   *
   * @param entityKind — kind сущности.
   * @param entityId — ID сущности.
   * @param options — опции экспорта.
   * @returns ExportResult с PDF Blob.
   */
  private async exportV5Pdf(
    entityKind: ExportEntityKind,
    entityId: string,
    options: ExportOptions,
  ): Promise<ExportResult> {
    // 1. Получаем v5 JSON через Educational Sharing API
    let data: unknown;

    switch (entityKind) {
      case 'course':
        data = await this.v5Sharing.exportCourse(entityId);
        break;
      case 'program':
        data = await this.v5Sharing.exportProgram(entityId);
        break;
      case 'lesson':
        data = await this.v5Sharing.exportLesson(entityId);
        break;
      case 'scenario':
        data = await this.v5Sharing.exportScenario(entityId);
        break;
      case 'card':
        data = await this.v5Sharing.exportCard(entityId);
        break;
      default:
        throw new Error(`Неподдерживаемый kind для v5-экспорта: ${entityKind}`);
    }

    if (!data) {
      throw new Error(`Экспорт v5 вернул пустой ответ для ${entityKind}(${entityId})`);
    }

    // 2. Парсим v5 bundle
    const response = { data } as { data: unknown };
    const bundle = parseV5Bundle(response);

    if (!bundle) {
      throw new Error(`Не удалось распознать v5-пакет для ${entityKind}(${entityId})`);
    }

    // 3. Конвертируем v5 nested → flat entities
    const flatEntities = convertV5ToFlat(bundle);

    // 4. Конвертируем domain entities → NormalizedEntity для ExportContext
    const normalizeEntity = (
      entity: unknown,
      kind: ExportEntityKind,
    ): import('../core').NormalizedEntity => ({
      id: String((entity as Record<string, unknown>)['id'] ?? ''),
      kind,
      data: entity as Record<string, unknown>,
    });

    // 5. Запускаем PDF-пайплайн с flat entities
    const registry = getRegistry();

    const context = {
      entityKind,
      entityId,
      format: 'pdf' as const,
      options,
      scope:
        options.scope ??
        this.deriveScope(
          entityKind,
          entityId,
          flatEntities as unknown as Record<string, readonly unknown[]>,
        ),
      ancestors: {},
      entities: {
        cards: flatEntities.cards.map((c) => normalizeEntity(c, 'card')),
        scenarios: flatEntities.scenarios.map((s) => normalizeEntity(s, 'scenario')),
        lessons: flatEntities.lessons.map((l) => normalizeEntity(l, 'lesson')),
        programs: flatEntities.programs.map((p) => normalizeEntity(p, 'program')),
        courses: flatEntities.courses.map((c) => normalizeEntity(c, 'course')),
      },
      enriched: {},
      progress: { percent: 50, status: 'enriching' as const },
    } as import('../core').ExportContext;

    const formatAdapter = registry.getFormat('pdf');
    if (!formatAdapter) {
      throw new Error('PDF format adapter not found');
    }

    const enrichedContext = formatAdapter.enrich(context, options);

    // 5. Генерируем PDF
    const FONT_PATH = 'assets/fonts/DejaVuSansCondensed.ttf';
    try {
      const fontUrl = `${FONT_PATH}`;
      const fontResponse = await fetch(fontUrl);
      const fontArrayBuffer = await fontResponse.arrayBuffer();
      const fontBase64 = this.arrayBufferToBase64(fontArrayBuffer);

      const result = await formatAdapter.serialize(
        {
          ...enrichedContext,
          enriched: {
            ...((enrichedContext as Record<string, unknown>)['enriched'] as
              Record<string, unknown> | undefined),
            fontData: fontBase64,
          },
        } as Record<string, unknown>,
        { fontData: fontBase64 },
      );

      return result;
    } catch {
      throw new Error('Не удалось загрузить шрифт для PDF-экспорта');
    }
  }

  /**
   * Загружает все сущности для dependency closure.
   *
   * @remarks
   * Для каждой сущности загружает поддерево:
   * Course → Programs → Lessons → Scenarios → Cards.
   * Для не-course корней дополнительно загружает цепочку предков
   * (course / program / lesson / scenario) — они попадают в тот же
   * `allEntities`, но entity-адаптеры их не включают в `ExtractedEntities`.
   *
   * @param entityKind — kind корневой сущности.
   * @param entityId — ID корневой сущности.
   * @param scope — область экспорта (fallback для ID предков).
   * @returns Record<entityKind, readonly unknown[]> для pipeline.
   */
  private async fetchAllEntities(
    entityKind: ExportEntityKind,
    entityId: string,
    scope?: ExportScope,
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
    const localCardMeta = loadCardIndexMetaOverrides();

    switch (entityKind) {
      case 'course': {
        const bundle = await this.coursesApi.getBundle(entityId);
        this.warnings.set(bundle.warnings ?? []);
        const lessons = dedupeEntitiesById(bundle.lessons);
        const bundleScenarios = this.normalizeBundleScenarios(bundle.scenarios);
        const bundleCards = this.normalizeBundleCards(bundle.cards);

        // `CourseExportBundle` (см. OpenAPI) может содержать сценарии без
        // `lessonId` (ScenarioExport) и уроки с пустым `scenarioIds`: связь
        // lesson → scenario в бандле не восстанавливается. В этом случае
        // догружаем сценарии через `GET /scenarios/by-lesson/:id` +
        // `getByIdBatch(lesson.scenarioIds)` — тот же путь, что и для
        // не-course корней.
        const lessonScenarioIds = new Set(
          lessons.flatMap((lesson) => toStringIds(lesson.scenarioIds)),
        );
        const hasLessonsWithoutScenarios = lessons.some(
          (lesson) => toStringIds(lesson.scenarioIds).length === 0,
        );
        const hasUnreferencedScenarios = bundleScenarios.some(
          (scenario) => !lessonScenarioIds.has(String(scenario.id)),
        );
        const needsScenarioFetch =
          bundleScenarios.length === 0 || hasLessonsWithoutScenarios || hasUnreferencedScenarios;

        const apiScenarios = needsScenarioFetch ? await this.fetchScenariosForLessons(lessons) : [];
        const scenarios = this.mergeScenarios(bundleScenarios, apiScenarios);

        // Карточки: бандл может не содержать `cards` или `cardSource.cardIds`.
        // Догружаем отсутствующие по `fixed`/`snapshot` cardIds; карточки,
        // найденные по `card.scenarioId`, уже приходят в бандле.
        const bundledCardIds = new Set(bundleCards.map((card) => String(card.id)));
        const referencedCardIds = scenarios.flatMap((scenario) =>
          scenario.cardSource.mode === 'fixed' || scenario.cardSource.mode === 'snapshot'
            ? toStringIds(scenario.cardSource.cardIds)
            : [],
        );
        const hasMissingCards = referencedCardIds.some(
          (cardId) => !bundledCardIds.has(String(cardId)),
        );
        const needsCardFetch = bundleCards.length === 0 || hasMissingCards;
        const apiCards = needsCardFetch ? await this.fetchCardsForScenarios(scenarios) : [];
        const cards = this.mergeCards(bundleCards, apiCards);

        result['course'] = dedupeEntitiesById(bundle.courses);
        result['program'] = dedupeEntitiesById(bundle.programs);
        result['lesson'] = lessons;
        result['scenario'] = dedupeEntitiesById(scenarios);
        result['card'] = dedupeEntitiesById(
          this.mergeCardsMeta(cards, bundle.cardIndexMeta, localCardMeta),
        );
        break;
      }

      case 'program': {
        // Program → Lessons → Scenarios → Cards
        const program = await this.programsApi.getById(entityId);
        const lessons = dedupeEntitiesById(await this.lessonsApi.getByProgramId(entityId));
        const scenarios = await this.fetchScenariosForLessons(lessons);
        const cards = await this.fetchCardsForScenarios(scenarios);

        const course = await this.loadCourseAncestor(
          program.courseId ?? scope?.ancestors?.course?.id,
        );

        result['program'] = [program];
        result['lesson'] = lessons;
        result['scenario'] = scenarios;
        result['card'] = this.mergeCardsMeta(cards, undefined, localCardMeta);
        result['course'] = course ? [course] : [];
        break;
      }

      case 'lesson': {
        // Lesson → Scenarios → Cards
        const lesson = await this.lessonsApi.getById(entityId);
        const scenarios = await this.fetchScenariosForLessons([lesson]);
        const cards = await this.fetchCardsForScenarios(scenarios);

        const program = await this.loadProgramAncestor(
          lesson.programId ?? scope?.ancestors?.program?.id,
        );
        const course = await this.loadCourseAncestor(
          program?.courseId ?? scope?.ancestors?.course?.id,
        );

        result['lesson'] = [lesson];
        result['scenario'] = scenarios;
        result['card'] = this.mergeCardsMeta(cards, undefined, localCardMeta);
        result['program'] = program ? [program] : [];
        result['course'] = course ? [course] : [];
        break;
      }

      case 'scenario': {
        // Scenario → Cards (criteria-сценарии не дают статических cardIds)
        const scenario = await this.scenariosApi.getById(entityId);
        const cards = await this.fetchCardsForScenarios([scenario]);

        const lesson = await this.loadLessonAncestor(
          scenario.lessonId ?? scope?.ancestors?.lesson?.id,
        );
        const program = await this.loadProgramAncestor(
          lesson?.programId ?? scope?.ancestors?.program?.id,
        );
        const course = await this.loadCourseAncestor(
          program?.courseId ?? scope?.ancestors?.course?.id,
        );

        result['scenario'] = [scenario];
        result['card'] = this.mergeCardsMeta(cards, undefined, localCardMeta);
        result['lesson'] = lesson ? [lesson] : [];
        result['program'] = program ? [program] : [];
        result['course'] = course ? [course] : [];
        break;
      }

      case 'card': {
        // Card — лист иерархии; предки резолвятся по card.scenarioId.
        const card = await this.cardsApi.getById(entityId);
        const scenario = await this.loadScenarioAncestor(
          card.scenarioId ?? scope?.ancestors?.scenario?.id,
        );
        const lesson = await this.loadLessonAncestor(
          scenario?.lessonId ?? scope?.ancestors?.lesson?.id,
        );
        const program = await this.loadProgramAncestor(
          lesson?.programId ?? scope?.ancestors?.program?.id,
        );
        const course = await this.loadCourseAncestor(
          program?.courseId ?? scope?.ancestors?.course?.id,
        );

        result['card'] = this.mergeCardsMeta([card], undefined, localCardMeta);
        result['scenario'] = scenario ? [scenario] : [];
        result['lesson'] = lesson ? [lesson] : [];
        result['program'] = program ? [program] : [];
        result['course'] = course ? [course] : [];
        break;
      }

      default: {
        throw new Error(`Unsupported entity kind for export: ${entityKind}`);
      }
    }

    return result;
  }

  /**
   * Загружает course-предка и убирает вложенные коллекции.
   *
   * @remarks
   * `coursesApi.getById` возвращает `CourseWithPrograms`; `programs`/`lessons`
   * удаляются, чтобы предок не дублировался как потомок в `allEntities`.
   */
  private async loadCourseAncestor(courseId: string | undefined): Promise<Course | null> {
    if (!courseId) return null;
    try {
      const course = await this.coursesApi.getById(courseId);
      return this.stripNestedCollections(course as unknown as Record<string, unknown>, [
        'programs',
        'lessons',
      ]) as unknown as Course;
    } catch {
      return null;
    }
  }

  /** Загружает program-предка без вложенных уроков. */
  private async loadProgramAncestor(programId: string | undefined): Promise<Program | null> {
    if (!programId) return null;
    try {
      const program = await this.programsApi.getById(programId);
      return this.stripNestedCollections(program as unknown as Record<string, unknown>, [
        'lessons',
      ]) as unknown as Program;
    } catch {
      return null;
    }
  }

  /** Загружает lesson-предка. */
  private async loadLessonAncestor(lessonId: string | undefined): Promise<Lesson | null> {
    if (!lessonId) return null;
    try {
      return await this.lessonsApi.getById(lessonId);
    } catch {
      return null;
    }
  }

  /** Загружает scenario-предка. */
  private async loadScenarioAncestor(scenarioId: string | undefined): Promise<Scenario | null> {
    if (!scenarioId) return null;
    try {
      return await this.scenariosApi.getById(scenarioId);
    } catch {
      return null;
    }
  }

  /** Удаляет вложенные коллекции из ancestor-сущности. */
  private stripNestedCollections<T extends object>(entity: T, keys: readonly string[]): T {
    const data = { ...(entity as Record<string, unknown>) };
    for (const key of keys) {
      delete data[key];
    }
    return data as unknown as T;
  }

  /**
   * Объединяет метаданные карточек.
   *
   * @remarks
   * Приоритет: `card.meta` > `bundle.cardIndexMeta` > локальный overlay.
   * `pinyin`/`tones` всегда присутствуют; отсутствующие значения → `null`.
   */
  private mergeCardsMeta(
    cards: readonly Card[],
    bundleMeta?: Record<string, CardIndexMetaOverride>,
    localMeta?: Record<string, CardIndexMetaOverride>,
  ): readonly Card[] {
    return cards.map((card) => {
      const merged: CardIndexMetaOverride = {
        ...(localMeta?.[card.id] ?? {}),
        ...(bundleMeta?.[card.id] ?? {}),
        ...(card.meta ?? {}),
      };
      merged.pinyin = merged.pinyin ?? null;
      merged.tones = merged.tones ?? null;
      return { ...card, meta: merged };
    });
  }

  /**
   * Нормализует сценарии из CourseBundle.
   *
   * @remarks
   * `ScenarioExport` (OpenAPI) отдаёт `cardSource` как JSON-строку и не
   * содержит `lessonId`. Приводим `cardSource` к объекту и ID к строкам,
   * чтобы адаптеры/v3-трансформер могли читать `mode`/`cardIds`, а сравнение
   * с `lesson.scenarioIds` не зависело от типа ID.
   */
  private normalizeBundleScenarios(
    rawScenarios: readonly unknown[] | undefined,
  ): readonly Scenario[] {
    if (!rawScenarios || rawScenarios.length === 0) return [];

    return rawScenarios.map((raw) => {
      const record = { ...(raw as Record<string, unknown>) };

      const parsedCardSource = this.parseCardSource(record['cardSource']);
      record['cardSource'] = parsedCardSource;

      if (record['description'] == null) {
        record['description'] = record['scenarioDescription'] ?? '';
      }
      if (record['order'] == null && record['scenario_order'] != null) {
        record['order'] = record['scenario_order'];
      }

      for (const key of ['id', 'courseId', 'programId', 'lessonId'] as const) {
        if (record[key] != null) {
          record[key] = String(record[key]);
        }
      }

      return record as unknown as Scenario;
    });
  }

  /** Парсит `cardSource` (JSON-строка, режим-строка или объект) в объект. */
  private parseCardSource(value: unknown): Record<string, unknown> {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object') {
          return this.normalizeCardSourceIds(parsed as Record<string, unknown>);
        }
        if (typeof parsed === 'string') {
          return { mode: parsed };
        }
      } catch {
        // Не JSON — возможно, backend прислал просто режим ('fixed'/'criteria').
      }

      if (trimmed === 'fixed' || trimmed === 'criteria' || trimmed === 'snapshot') {
        return { mode: trimmed };
      }

      return { mode: 'fixed', cardIds: [] };
    }

    if (value && typeof value === 'object') {
      return this.normalizeCardSourceIds(value as Record<string, unknown>);
    }

    return { mode: 'fixed', cardIds: [] };
  }

  /** Приводит `cardIds` внутри `cardSource` к строкам. */
  private normalizeCardSourceIds(source: Record<string, unknown>): Record<string, unknown> {
    if (!Array.isArray(source['cardIds'])) return source;
    return { ...source, cardIds: toStringIds(source['cardIds']) };
  }

  /**
   * Объединяет сценарии бандла и API.
   *
   * @remarks
   * Порядок бандла сохраняется; для совпадающих ID поля из API имеют
   * приоритет (там есть `lessonId` и нормализованный `cardSource`).
   * Сценарии, которых нет в бандле, дописываются в порядке API.
   */
  private mergeScenarios(
    bundleScenarios: readonly Scenario[],
    apiScenarios: readonly Scenario[],
  ): readonly Scenario[] {
    const apiById = new Map(apiScenarios.map((scenario) => [String(scenario.id), scenario]));
    const result: Scenario[] = [];
    const seen = new Set<string>();

    for (const scenario of bundleScenarios) {
      const key = String(scenario.id);
      if (seen.has(key)) continue;
      seen.add(key);
      const fromApi = apiById.get(key);
      result.push(fromApi ? { ...scenario, ...fromApi } : scenario);
    }

    for (const scenario of apiScenarios) {
      const key = String(scenario.id);
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(scenario);
    }

    return result;
  }

  /**
   * Объединяет карточки бандла и API.
   *
   * @remarks
   * Порядок бандла сохраняется; для совпадающих ID данные бандла имеют
   * приоритет, недостающие поля (например, `scenarioId`) берутся из API.
   */
  private mergeCards(bundleCards: readonly Card[], apiCards: readonly Card[]): readonly Card[] {
    const apiById = new Map(apiCards.map((card) => [String(card.id), card]));
    const result: Card[] = [];
    const seen = new Set<string>();

    for (const card of bundleCards) {
      const key = String(card.id);
      if (seen.has(key)) continue;
      seen.add(key);
      const fromApi = apiById.get(key);
      result.push(
        fromApi ? ({ ...fromApi, ...card, meta: card.meta ?? fromApi.meta } as Card) : card,
      );
    }

    for (const card of apiCards) {
      const key = String(card.id);
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(card);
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
        const lessonId = String(lesson.id);
        const scenarioIds = toStringIds(lesson.scenarioIds);
        const [byLesson, byIds] = await Promise.all([
          this.safeFetch(() => this.scenariosApi.getByLessonId(lessonId)),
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
        ? toStringIds(scenario.cardSource.cardIds)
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
   * Конвертирует ArrayBuffer в base64-строку.
   */
  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  /**
   * Выводит минимальную область экспорта из загруженных сущностей.
   *
   * @remarks
   * Название берётся у корневой сущности выбранного kind (а не у первого
   * предка), чтобы после загрузки ancestors заголовок оставался корректным.
   * Нужна для обратной совместимости: старые вызовы `export()` без `scope`
   * продолжают работать и получают корректный заголовок документа.
   */
  private deriveScope(
    entityKind: ExportEntityKind,
    entityId: string,
    allEntities: Record<string, readonly unknown[]>,
  ): ExportScope {
    const root = (allEntities[entityKind] ?? []).find(
      (entity) => String((entity as { id?: unknown }).id) === entityId,
    ) as { title?: unknown } | undefined;
    const title = typeof root?.title === 'string' ? root.title.trim() : '';
    return { kind: entityKind, id: entityId, title: title.length > 0 ? title : entityId };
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
