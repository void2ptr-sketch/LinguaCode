/**
 * ImportService — единый движок импорта CourseBundle v4.
 *
 * @remarks
 * Pipeline:
 * 1. `parseCourseBundleFile` → `CourseBundleV4`.
 * 2. `validateCourseBundle` (ID-less контракт).
 * 3. Проверка `root.kind === target.kind` и правил attach.
 * 4. Разрешение `languagePair {known, learning}` → `languagePairId`.
 * 5. `buildContentImportRequest` → плоский `ContentImportRequest`.
 * 6. `dryRun=true` для preview; `dryRun=false` для записи.
 * 7. `POST /api/v1/content/import` (атомарно на backend).
 *
 * Overlay/CRUD-оркестрация больше не используется: parent-связи и
 * `content_hierarchy` обновляет backend.
 */

import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ContentAccessService } from '../../api/generated/content-access';
import type {
  ContentImportCreatedDto,
  ContentImportStatsDto,
  ContentImportWarningDto,
  LongList,
} from '../../api/generated/models';
import { ContentAccessAccessiblePermission } from '../../api/generated/models';
import { getApiErrorMessage } from '../../api/api-error.utils';
import { LanguagePairsApiService } from '../../../entities/language-pair/api/language-pairs-api.service';
import type {
  CourseBundleTyped,
  CourseBundleV4,
} from '../../../entities/course/utils/course-bundle.types';
import { validateCourseBundle } from '../../../entities/course/utils/course-bundle.utils';
import { AppLoggerService } from '../../logger/app-logger.service';
import { ErrorToastService } from '../../ui/error-toast/error-toast.service';
import { buildContentImportRequest } from '../formats/json/content-import-adapter';
import { parseCourseBundleFile } from '../formats/json/json-serializers';
import { V5SharingService } from './v5-sharing.service';
import { parseV5Raw, generateV5Warnings, resolveV5RootKind } from '../formats/v5';
import type { CourseBundleV5 } from '../formats/v5';
import type {
  ExportEntityKind,
  ImportCreated,
  ImportPreview,
  ImportResult,
  ImportStats,
  ImportTarget,
  ImportWarning,
} from '../types';
import { ContentImportApiService } from './content-import-api.service';

/** Ожидающий подтверждения импорт. */
type PendingImport = {
  bundle: CourseBundleV4;
  target?: ImportTarget;
  languagePairId?: number;
  criteriaPolicy?: string;
  preview: ImportPreview;
};

/** Ожидающий подтверждения v5-импорт. */
type PendingV5Import = {
  bundle: unknown; // raw v5 document
  target?: ImportTarget;
  preview: ImportPreview;
};

/** Сервис импорта CourseBundle v4. */
@Injectable({ providedIn: 'root' })
export class ImportService {
  private readonly logger = inject(AppLoggerService);
  private readonly errorToast = inject(ErrorToastService);
  private readonly contentImportApi = inject(ContentImportApiService);
  private readonly languagePairsApi = inject(LanguagePairsApiService);
  private readonly contentAccess = inject(ContentAccessService);
  private readonly v5Sharing = inject(V5SharingService);

  /** Процесс импорта/превью. */
  readonly loading = signal(false);
  /** Последнее превью. */
  readonly previewState = signal<ImportPreview | null>(null);
  /** Последняя ошибка. */
  readonly error = signal<string | null>(null);

  /** Подтверждённый preview и данные для повторного вызова с `dryRun=false`. */
  private pending: PendingImport | null = null;

  /** Подтверждённый preview и данные для v5-импорта. */
  private pendingV5: PendingV5Import | null = null;

  /**
   * Превью импорта: парсинг, валидация, `dryRun=true`.
   *
   * @param file — JSON-файл CourseBundle v4.
   * @param target — целевой узел attach-импорта; `null` — создать новый курс.
   * @returns Превью или `null` при ошибке (текст в `error()`).
   */
  async preview(
    file: File | Blob,
    target: ImportTarget | null = null,
  ): Promise<ImportPreview | null> {
    this.loading.set(true);
    this.error.set(null);
    this.pending = null;

    try {
      const parsed = await parseCourseBundleFile(file);
      if (!parsed) {
        return this.fail('Не удалось распознать формат файла. Ожидается CourseBundle JSON.');
      }

      // ── V5 path ───────────────────────────────────────────────────────
      if ('formatVersion' in parsed && (parsed as Record<string, unknown>)['formatVersion'] === 5) {
        // parsed уже содержит распарсенный v5-документ — не нужно читать file.text() повторно
        return await this.previewV5Raw(parsed as Record<string, unknown>, target);
      }

      if (parsed.formatVersion !== 4) {
        return this.fail(
          `Поддерживается только CourseBundle v4. Версия файла: ${parsed.formatVersion}.`,
        );
      }

      const bundle = parsed as CourseBundleV4;
      const validation = validateCourseBundle(bundle as CourseBundleTyped);
      if (!validation.valid) {
        return this.fail(`Пакет v4 не прошёл валидацию:\n${validation.errors.join('\n')}`);
      }

      const targetError = validateTarget(bundle, target);
      if (targetError) {
        return this.fail(targetError);
      }

      const languagePairId = await this.resolveLanguagePairId(bundle);
      const localWarnings: ImportWarning[] = [];
      if (!languagePairId) {
        localWarnings.push({
          code: 'LANGUAGE_PAIR_UNRESOLVED',
          message: `Языковая пара ${bundle.course.languagePair.known}→${bundle.course.languagePair.learning} не найдена в справочнике.`,
        });
      }

      const build = buildContentImportRequest(bundle, {
        target,
        dryRun: true,
        languagePairId,
      });

      const response = await this.contentImportApi.import(build.request);
      const warnings = [...localWarnings, ...build.warnings, ...mapWarnings(response.warnings)];
      const stats = mapStats(response.stats);
      const entityCounts = toEntityCounts(stats);
      const totalEntities = stats?.totalNodes ?? sumCounts(entityCounts);

      const preview: ImportPreview = {
        format: 'json',
        entityCounts,
        conflicts: [],
        totalEntities,
        version: response.version ?? 4,
        rootKind: bundle.root.kind,
        rootTitle: bundle.root.title,
        target: build.target,
        mode: build.mode,
        warnings,
        stats,
        dryRun: true,
        detached: bundle.root.detached ?? false,
        fileSize: file instanceof File ? file.size : undefined,
      };

      this.pending = {
        bundle,
        target: build.target,
        languagePairId,
        criteriaPolicy: build.request.criteriaPolicy,
        preview,
      };
      this.previewState.set(preview);
      this.logger.info(
        `Import preview (dryRun): root=${bundle.root.kind}(${bundle.root.ref}), nodes=${totalEntities}`,
      );

      return preview;
    } catch (error) {
      return this.fail(this.describeError(error), error);
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Превью v5-импорта: парсинг, валидация, `canImport`.
   *
   * @param file — JSON-файл v5.
   * @param target — целевой узел attach-импорта.
   * @returns Превью или `null` при ошибке.
   */
  private async previewV5(
    file: File | Blob,
    target: ImportTarget | null,
  ): Promise<ImportPreview | null> {
    const parsed = parseV5Raw(await file.text());
    if (!parsed) {
      return this.fail(
        'Не удалось распознать формат v5. Ожидается CourseBundle с formatVersion: 5.',
      );
    }

    return await this.doPreviewV5(parsed, target, file instanceof File ? file.size : undefined);
  }

  /**
   * Превью v5-импорта из уже распарсенного объекта.
   *
   * @param parsed — распарсенный v5-документ.
   * @param target — целевой узел attach-импорта.
   * @param fileSize — размер файла в байтах.
   * @returns Превью или `null` при ошибке.
   */
  private async previewV5Raw(
    parsed: Record<string, unknown>,
    target: ImportTarget | null,
    fileSize?: number,
  ): Promise<ImportPreview | null> {
    const bundle = parseV5Raw(parsed);
    if (!bundle) {
      return this.fail(
        'Не удалось распознать формат v5. Ожидается CourseBundle с formatVersion: 5.',
      );
    }

    return await this.doPreviewV5(bundle, target, fileSize);
  }

  /**
   * Общая логика v5-превью.
   */
  private async doPreviewV5(
    bundle: CourseBundleV5,
    target: ImportTarget | null,
    fileSize?: number,
  ): Promise<ImportPreview | null> {
    // Бэкенд может не возвращать root.kind — дефолтим к 'course'
    const rootKind = (bundle.root as Record<string, unknown>)['kind'] ?? 'course';
    const typedRoot = { ...bundle.root, kind: rootKind } as typeof bundle.root;
    const safeBundle = { ...bundle, root: typedRoot } as CourseBundleV5;

    // Проверка совместимости root и target
    const targetError = this.validateTargetV5(safeBundle, target);
    if (targetError) {
      return this.fail(targetError);
    }

    // Проверка прав
    const canImport = await this.v5Sharing.canImport(target);
    if (!canImport) {
      return this.fail('Недостаточно прав для импорта в выбранный узел.');
    }

    // Генерация локальных предупреждений
    const localWarnings = generateV5Warnings(safeBundle);
    const finalRootKind = resolveV5RootKind(safeBundle);
    const rootTitle = safeBundle.root.title ?? safeBundle.root.ref;

    // Считаем сущности по каждому типу
    const counts = this.countV5EntitiesByKind(safeBundle);
    const totalEntities =
      counts.course + counts.program + counts.lesson + counts.scenario + counts.card;

    const preview: ImportPreview = {
      format: 'json',
      entityCounts: counts,
      conflicts: [],
      totalEntities,
      version: 5,
      rootKind: finalRootKind as ExportEntityKind,
      rootTitle,
      target: this.buildV5Target(target),
      mode: target ? 'attach' : 'create-new-course',
      warnings: localWarnings,
      dryRun: true,
      detached: safeBundle.root.detached ?? false,
      fileSize,
    };

    this.pendingV5 = {
      bundle: safeBundle,
      target: this.buildV5Target(target),
      preview,
    };
    this.previewState.set(preview);
    this.logger.info(
      `V5 import preview: root=${safeBundle.root.kind}(${safeBundle.root.ref}), nodes=${totalEntities}`,
    );

    return preview;
  }

  /**
   * Проверяет совпадение root и target для v5.
   */
  private validateTargetV5(bundle: unknown, target: ImportTarget | null): string | null {
    const record = bundle as Record<string, unknown>;
    const root = record['root'] as Record<string, unknown> | undefined;
    const rootKind = root?.['kind'] as string | undefined;

    if (!target || target.kind === 'course') {
      if (rootKind !== 'course') {
        return `Для импорта «${rootKind}» выберите целевой узел в дереве.`;
      }
      return null;
    }

    if (rootKind !== target.kind) {
      return `Файл содержит «${rootKind}», а выбран узел «${target.kind}». Импорт отменён.`;
    }

    return null;
  }

  /**
   * Строит ImportTarget из target для v5.
   */
  private buildV5Target(target: ImportTarget | null | undefined): ImportTarget | undefined {
    if (!target) return undefined;
    return { ...target };
  }

  /**
   * Считает общее количество сущностей в v5-документе.
   */
  private countV5Entities(bundle: unknown): number {
    if (!bundle || typeof bundle !== 'object') return 0;
    const course = (bundle as Record<string, unknown>)['course'] as
      Record<string, unknown> | undefined;
    if (!course) return 0;

    const programs = (course['programs'] as unknown[] | undefined) ?? [];
    let count = 0;

    for (const program of programs) {
      const lessons =
        ((program as Record<string, unknown>)['lessons'] as unknown[] | undefined) ?? [];
      count += lessons.length;

      for (const lesson of lessons) {
        const scenarios =
          ((lesson as Record<string, unknown>)['scenarios'] as unknown[] | undefined) ?? [];
        count += scenarios.length;

        for (const scenario of scenarios) {
          const cards =
            ((scenario as Record<string, unknown>)['cards'] as unknown[] | undefined) ?? [];
          count += cards.length;
        }
      }
    }

    return count;
  }

  /**
   * Считает общее количество сущностей v5 по каждому типу.
   */
  private countV5EntitiesByKind(bundle: CourseBundleV5): Record<ExportEntityKind, number> {
    const course = bundle.course;
    const programs = course.programs ?? [];

    let lessonCount = 0;
    let scenarioCount = 0;
    let cardCount = 0;

    for (const program of programs) {
      const lessons = program.lessons ?? [];
      lessonCount += lessons.length;

      for (const lesson of lessons) {
        const scenarios = lesson.scenarios ?? [];
        scenarioCount += scenarios.length;

        for (const scenario of scenarios) {
          const cards = scenario.cards ?? [];
          cardCount += cards.length;
        }
      }
    }

    return {
      course: 1,
      program: programs.length,
      lesson: lessonCount,
      scenario: scenarioCount,
      card: cardCount,
    };
  }

  /**
   * Выполняет подтверждённый импорт (`dryRun=false`).
   *
   * @param preview — превью, полученное из `preview()`.
   * @returns Результат с созданными узлами и статистикой.
   * @throws Если превью устарело или backend вернул ошибку.
   */
  async confirmImport(preview: ImportPreview): Promise<ImportResult> {
    // ── V5 path ───────────────────────────────────────────────────────
    if (preview.version === 5) {
      return await this.confirmImportV5(preview);
    }

    const pending = this.pending;
    if (!pending || pending.preview !== preview) {
      throw new Error('Превью устарело. Повторите выбор файла.');
    }

    this.loading.set(true);
    this.error.set(null);

    try {
      if (preview.detached) {
        const result: ImportResult = {
          successCount: 0,
          skippedCount: 0,
          errors: [],
          warnings: preview.warnings,
          stats: preview.stats,
          dryRun: false,
        };
        this.clearPending();
        return result;
      }

      const build = buildContentImportRequest(pending.bundle, {
        target: pending.target,
        dryRun: false,
        languagePairId: pending.languagePairId,
        criteriaPolicy: pending.criteriaPolicy,
      });

      const response = await this.contentImportApi.import(build.request);
      const stats = mapStats(response.stats);
      const created = mapCreated(response.created);
      const warnings = [...build.warnings, ...mapWarnings(response.warnings)];
      const successCount = stats?.totalNodes ?? sumCounts(toEntityCounts(stats));
      const skippedCount = (stats?.detachedSkipped ?? 0) + (stats?.detachedCardsSkipped ?? 0);

      const result: ImportResult = {
        successCount,
        skippedCount,
        errors: [],
        rootId: response.rootId,
        rootType: response.rootType,
        created,
        warnings,
        stats,
        dryRun: false,
      };

      this.logger.info(
        `Import completed: root=${response.rootType}(${response.rootId}), nodes=${successCount}`,
      );
      this.clearPending();
      return result;
    } catch (error) {
      const message = this.describeError(error);
      this.error.set(message);
      this.errorToast.show(error, message);
      this.logger.error('Import failed:', error);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Проверяет право на импорт в целевой узел.
   *
   * @remarks
   * Для `course` проверка не выполняется — создание курса валидирует backend.
   * Для остальных уровней требуется `CREATE_CHILD` на родителе.
   * Ошибка проверки не блокирует импорт (fail-open): backend всё равно вернёт 403.
   */
  async canImport(target: ImportTarget | null): Promise<boolean> {
    if (!target || target.kind === 'course') {
      return true;
    }

    const parent = resolveParent(target);
    if (!parent) {
      return true;
    }

    const numericId = Number(parent.id);
    if (!Number.isFinite(numericId)) {
      // Mock/dev slug-ID: ACL-эндпоинт ожидает numeric ID.
      return true;
    }

    try {
      const accessible = await firstValueFrom(
        this.contentAccess.contentAccessAccessible(parent.entityType, {
          permission: ContentAccessAccessiblePermission.CREATE_CHILD,
          page: 0,
          size: 1000,
        }),
      );
      return (accessible as LongList).data?.includes(numericId) ?? false;
    } catch (error) {
      this.logger.warn(
        'ImportService: ACL check failed, allowing request (backend enforces)',
        error,
      );
      return true;
    }
  }

  /** Разрешает `languagePair {known, learning}` в numeric ID справочника. */
  private async resolveLanguagePairId(bundle: CourseBundleV4): Promise<number | undefined> {
    try {
      const pairs = await this.languagePairsApi.listAll();
      const { known, learning } = bundle.course.languagePair;
      return pairs.find((pair) => pair.knownCode === known && pair.learningCode === learning)?.id;
    } catch (error) {
      this.logger.warn('ImportService: failed to resolve language pair', error);
      return undefined;
    }
  }

  /** Сохраняет ошибку и показывает toast. */
  private fail(message: string, error?: unknown): null {
    this.error.set(message);
    this.errorToast.show(error ?? null, message);
    this.logger.error('Import preview failed:', error ?? message);
    return null;
  }

  /** Очищает состояние после успешного импорта. */
  private clearPending(): void {
    this.pending = null;
    this.previewState.set(null);
  }

  /** Очищает состояние v5 после успешного импорта. */
  private clearPendingV5(): void {
    this.pendingV5 = null;
    this.previewState.set(null);
  }

  /**
   * Подтверждённый v5-импорт.
   */
  private async confirmImportV5(preview: ImportPreview): Promise<ImportResult> {
    const pending = this.pendingV5;
    if (!pending || pending.preview !== preview) {
      throw new Error('V5 Превью устарело. Повторите выбор файла.');
    }

    this.loading.set(true);
    this.error.set(null);

    try {
      const rootKind = pending.preview.rootKind ?? 'course';

      // Detached root — импорт пропускается
      if (preview.detached) {
        const result: ImportResult = {
          successCount: 0,
          skippedCount: 0,
          errors: [],
          warnings: preview.warnings,
          dryRun: false,
        };
        this.clearPendingV5();
        return result;
      }

      // Определяем target ID
      const target = pending.target;
      let targetId: string | null = null;

      if (target) {
        switch (target.kind) {
          case 'course':
            targetId = target.id ?? null;
            break;
          case 'program':
            targetId = target.programId ?? null;
            break;
          case 'lesson':
            targetId = target.lessonId ?? null;
            break;
          case 'scenario':
            targetId = target.scenarioId ?? null;
            break;
          case 'card':
            targetId = target.scenarioId ?? null;
            break;
        }
      }

      // Выполняем импорт
      let response: Awaited<ReturnType<typeof this.v5Sharing.importCourse>>;
      const v5Bundle = pending.bundle as CourseBundleV5;

      switch (rootKind) {
        case 'course':
          response = await this.v5Sharing.importCourse(targetId, v5Bundle);
          break;
        case 'program':
          response = await this.v5Sharing.importProgram(targetId!, v5Bundle);
          break;
        case 'lesson':
          response = await this.v5Sharing.importLesson(targetId!, v5Bundle);
          break;
        case 'scenario':
          response = await this.v5Sharing.importScenario(targetId!, v5Bundle);
          break;
        case 'card':
          response = await this.v5Sharing.importCard(targetId!, v5Bundle);
          break;
        default:
          throw new Error(`Неподдерживаемый root kind для v5-импорта: ${rootKind}`);
      }

      const successCount = this.countV5Entities(v5Bundle);
      const v5Warnings = response.warnings ?? [];
      const mappedV5Warnings: ImportWarning[] = v5Warnings.map((w) => ({
        code: w.code ?? 'V5_WARNING',
        message: w.message ?? w.code ?? 'Предупреждение импорта',
        path: w.path,
        nodeKey: w.nodeId ? String(w.nodeId) : undefined,
      }));
      const warnings = [...(preview.warnings ?? []), ...mappedV5Warnings];

      const result: ImportResult = {
        successCount,
        skippedCount: 0,
        errors: [],
        rootId: response.rootId,
        rootType: response.rootType,
        warnings,
        dryRun: false,
      };

      this.logger.info(
        `V5 import completed: root=${response.rootType}(${response.rootId}), nodes=${successCount}`,
      );
      this.clearPendingV5();
      return result;
    } catch (error) {
      const message = this.describeError(error);
      this.error.set(message);
      this.errorToast.show(error, message);
      this.logger.error('V5 import failed:', error);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  /** Преобразует ошибку в понятное пользователю сообщение. */
  private describeError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      switch (error.status) {
        case 400:
          return 'Пакет не прошёл валидацию.';
        case 401:
          return 'Требуется авторизация.';
        case 403:
          return 'Недостаточно прав для импорта в выбранный узел.';
        case 404:
          return 'Целевой узел или пользователь не найден.';
        case 413:
          return 'Пакет слишком большой.';
        case 422:
          return 'Политика criteria отклонена backend.';
        default:
          return getApiErrorMessage(error, 'Ошибка импорта');
      }
    }
    return getApiErrorMessage(error, 'Ошибка импорта');
  }
}

/** Проверяет совпадение root и target. */
function validateTarget(bundle: CourseBundleV4, target: ImportTarget | null): string | null {
  if (!target || target.kind === 'course') {
    if (bundle.root.kind !== 'course') {
      return `Для импорта «${bundle.root.kind}» выберите целевой узел в дереве.`;
    }
    return null;
  }

  if (bundle.root.kind !== target.kind) {
    return `Файл содержит «${bundle.root.kind}», а выбран узел «${target.kind}». Импорт отменён.`;
  }

  return null;
}

/** Возвращает родительский узел для ACL-проверки. */
function resolveParent(target: ImportTarget): { entityType: string; id?: string } | null {
  switch (target.kind) {
    case 'program':
      return { entityType: 'COURSE', id: target.courseId };
    case 'lesson':
      return { entityType: 'PROGRAM', id: target.programId };
    case 'scenario':
      return { entityType: 'LESSON', id: target.lessonId };
    case 'card':
      return { entityType: 'SCENARIO', id: target.scenarioId };
    default:
      return null;
  }
}

/** Маппит warnings backend в доменный тип. */
function mapWarnings(warnings?: ContentImportWarningDto[]): ImportWarning[] {
  return (warnings ?? []).map((warning) => {
    const code = warning.code ?? 'IMPORT_WARNING';
    return {
      code,
      // Код — fallback, чтобы `AUTHOR_UNRESOLVED` и подобные предупреждения
      // не терялись в UI, даже если backend не прислал текст.
      message: warning.message || code,
      path: warning.path,
      nodeKey: warning.nodeKey,
    };
  });
}

/** Маппит stats backend в доменный тип. */
function mapStats(stats?: ContentImportStatsDto): ImportStats | undefined {
  return stats ? { ...stats } : undefined;
}

/** Маппит created backend в доменный тип. */
function mapCreated(created?: ContentImportCreatedDto): ImportCreated | undefined {
  return created ? { ...created } : undefined;
}

/** Считает сущности по kind из stats. */
function toEntityCounts(stats?: ImportStats): Record<ExportEntityKind, number> {
  return {
    course: stats?.courses ?? 0,
    program: stats?.programs ?? 0,
    lesson: stats?.lessons ?? 0,
    scenario: stats?.scenarios ?? 0,
    card: stats?.cards ?? 0,
  };
}

/** Суммирует counts. */
function sumCounts(counts: Record<ExportEntityKind, number>): number {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}
