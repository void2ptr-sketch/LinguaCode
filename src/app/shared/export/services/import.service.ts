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

/** Сервис импорта CourseBundle v4. */
@Injectable({ providedIn: 'root' })
export class ImportService {
  private readonly logger = inject(AppLoggerService);
  private readonly errorToast = inject(ErrorToastService);
  private readonly contentImportApi = inject(ContentImportApiService);
  private readonly languagePairsApi = inject(LanguagePairsApiService);
  private readonly contentAccess = inject(ContentAccessService);

  /** Процесс импорта/превью. */
  readonly loading = signal(false);
  /** Последнее превью. */
  readonly previewState = signal<ImportPreview | null>(null);
  /** Последняя ошибка. */
  readonly error = signal<string | null>(null);

  /** Подтверждённый preview и данные для повторного вызова с `dryRun=false`. */
  private pending: PendingImport | null = null;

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
   * Выполняет подтверждённый импорт (`dryRun=false`).
   *
   * @param preview — превью, полученное из `preview()`.
   * @returns Результат с созданными узлами и статистикой.
   * @throws Если превью устарело или backend вернул ошибку.
   */
  async confirmImport(preview: ImportPreview): Promise<ImportResult> {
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
