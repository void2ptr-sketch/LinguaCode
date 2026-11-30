/**
 * V5SharingService — обёртка над EducationalSharingService.
 *
 * @remarks
 * Предоставляет типизированный интерфейс для Educational Sharing API v5:
 * - Экспорт: GET /api/v1/{entity}/{id}/export?format=v5
 * - Импорт: POST /api/v1/{entity}/{id}/import
 *
 * Использует Signal-based state:
 * - `loading()` — процесс экспорта/импорта
 * - `error()` — сообщение об ошибке
 *
 * Ошибки маппятся в доменные:
 * - 400 → UNSUPPORTED_FORMAT_VERSION / BAD_REQUEST
 * - 401 → AUTH_REQUIRED
 * - 403 → ACCESS_DENIED
 * - 404 → NOT_FOUND
 * - 413 → PAYLOAD_TOO_LARGE
 * - 422 → VALIDATION_FAILED
 */

import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { EducationalSharingService } from '../../api/generated/educational-sharing';
import { ContentAccessService } from '../../api/generated/content-access';
import type { ContentSharingImportResponse, LongList } from '../../api/generated/models';
import { ContentAccessAccessiblePermission } from '../../api/generated/models';
import type { ExportEntityKind } from '../types/export.types';
import type { ImportTarget } from '../types/import.types';
import type { V5ImportRequest, V5ImportResponse, V5ImportWarning } from '../formats/v5/v5.types';
import { AppLoggerService } from '../../logger/app-logger.service';
import { ErrorToastService } from '../../ui/error-toast/error-toast.service';
import { getApiErrorMessage } from '../../api/api-error.utils';

/** Сервис Educational Sharing v5. */
@Injectable({ providedIn: 'root' })
export class V5SharingService {
  private readonly logger = inject(AppLoggerService);
  private readonly errorToast = inject(ErrorToastService);
  private readonly educationalSharing = inject(EducationalSharingService);
  private readonly contentAccess = inject(ContentAccessService);

  /** Процесс экспорта/импорта. */
  readonly loading = signal(false);
  /** Последняя ошибка. */
  readonly error = signal<string | null>(null);

  // ──────────────────────────────────────────────
  // Экспорт
  // ──────────────────────────────────────────────

  /**
   * Экспортирует курс в v5 формат.
   *
   * @param courseId — ID курса.
   * @returns ObjectResponse с v5 nested-документом.
   */
  async exportCourse(courseId: string): Promise<unknown> {
    const numericId = this.toNumericId(courseId, 'course');
    if (!numericId) return null;

    this.loading.set(true);
    this.error.set(null);

    try {
      const response = await firstValueFrom(
        this.educationalSharing.shareExportCourse(numericId, { format: 'v5' }, { observe: 'body' }),
      );
      return response?.data;
    } catch (error) {
      this.handleExportError('Экспорт курса v5', courseId, error);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Экспортирует программу в v5 формат.
   *
   * @param programId — ID программы.
   * @returns ObjectResponse с v5 nested-документом.
   */
  async exportProgram(programId: string): Promise<unknown> {
    const numericId = this.toNumericId(programId, 'program');
    if (!numericId) return null;

    this.loading.set(true);
    this.error.set(null);

    try {
      const response = await firstValueFrom(
        this.educationalSharing.shareExportProgram(
          numericId,
          { format: 'v5' },
          { observe: 'body' },
        ),
      );
      return response?.data;
    } catch (error) {
      this.handleExportError('Экспорт программы v5', programId, error);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Экспортирует урок в v5 формат.
   *
   * @param lessonId — ID урока.
   * @returns ObjectResponse с v5 nested-документом.
   */
  async exportLesson(lessonId: string): Promise<unknown> {
    const numericId = this.toNumericId(lessonId, 'lesson');
    if (!numericId) return null;

    this.loading.set(true);
    this.error.set(null);

    try {
      const response = await firstValueFrom(
        this.educationalSharing.shareExportLesson(numericId, { format: 'v5' }, { observe: 'body' }),
      );
      return response?.data;
    } catch (error) {
      this.handleExportError('Экспорт урока v5', lessonId, error);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Экспортирует сценарий в v5 формат.
   *
   * @param scenarioId — ID сценария.
   * @returns ObjectResponse с v5 nested-документом.
   */
  async exportScenario(scenarioId: string): Promise<unknown> {
    const numericId = this.toNumericId(scenarioId, 'scenario');
    if (!numericId) return null;

    this.loading.set(true);
    this.error.set(null);

    try {
      const response = await firstValueFrom(
        this.educationalSharing.shareExportScenario(
          numericId,
          { format: 'v5' },
          { observe: 'body' },
        ),
      );
      return response?.data;
    } catch (error) {
      this.handleExportError('Экспорт сценария v5', scenarioId, error);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Экспортирует карточку в v5 формат.
   *
   * @param cardId — ID карточки.
   * @returns ObjectResponse с v5 nested-документом.
   */
  async exportCard(cardId: string): Promise<unknown> {
    const numericId = this.toNumericId(cardId, 'card');
    if (!numericId) return null;

    this.loading.set(true);
    this.error.set(null);

    try {
      const response = await firstValueFrom(
        this.educationalSharing.shareExportCard(numericId, { format: 'v5' }, { observe: 'body' }),
      );
      return response?.data;
    } catch (error) {
      this.handleExportError('Экспорт карточки v5', cardId, error);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  // ──────────────────────────────────────────────
  // Импорт
  // ──────────────────────────────────────────────

  /**
   * Импортирует курс v5.
   *
   * @param targetCourseId — ID целевого курса (для attach) или null для создания нового.
   * @param bundle — v5 nested-документ.
   * @returns Ответ backend с rootId, rootType, warnings.
   */
  async importCourse(
    targetCourseId: string | null,
    bundle: Record<string, unknown>,
  ): Promise<V5ImportResponse> {
    return this.doImport('course', targetCourseId, bundle);
  }

  /**
   * Импортирует программу v5.
   *
   * @param targetProgramId — ID целевой программы.
   * @param bundle — v5 nested-документ.
   */
  async importProgram(
    targetProgramId: string,
    bundle: Record<string, unknown>,
  ): Promise<V5ImportResponse> {
    return this.doImport('program', targetProgramId, bundle);
  }

  /**
   * Импортирует урок v5.
   *
   * @param targetLessonId — ID целевого урока.
   * @param bundle — v5 nested-документ.
   */
  async importLesson(
    targetLessonId: string,
    bundle: Record<string, unknown>,
  ): Promise<V5ImportResponse> {
    return this.doImport('lesson', targetLessonId, bundle);
  }

  /**
   * Импортирует сценарий v5.
   *
   * @param targetScenarioId — ID целевого сценария.
   * @param bundle — v5 nested-документ.
   */
  async importScenario(
    targetScenarioId: string,
    bundle: Record<string, unknown>,
  ): Promise<V5ImportResponse> {
    return this.doImport('scenario', targetScenarioId, bundle);
  }

  /**
   * Импортирует карточку v5.
   *
   * @param targetCardId — ID целевой карточки.
   * @param bundle — v5 nested-документ.
   */
  async importCard(
    targetCardId: string,
    bundle: Record<string, unknown>,
  ): Promise<V5ImportResponse> {
    return this.doImport('card', targetCardId, bundle);
  }

  /**
   * Проверяет право на импорт в целевой узел.
   *
   * @remarks
   * Для `course` проверка не выполняется — создание курса валидирует backend.
   * Для остальных уровней требуется `CREATE_CHILD` на родителе.
   */
  async canImport(target: ImportTarget | null): Promise<boolean> {
    if (!target || target.kind === 'course') {
      return true;
    }

    const parent = this.resolveParent(target);
    if (!parent) {
      return true;
    }

    const numericId = Number(parent.id);
    if (!Number.isFinite(numericId)) {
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
        'V5SharingService: ACL check failed, allowing request (backend enforces)',
        error,
      );
      return true;
    }
  }

  // ──────────────────────────────────────────────
  // Helpers
  // ──────────────────────────────────────────────

  /** Конвертирует ID в numeric для API. */
  private toNumericId(id: string, kind: ExportEntityKind): number | null {
    const numeric = Number(id);
    if (Number.isFinite(numeric)) return numeric;
    this.logger.warn(`V5SharingService: non-numeric ID for ${kind}: ${id}`);
    return null;
  }

  /** Общий пайплайн импорта. */
  private async doImport(
    kind: ExportEntityKind,
    targetId: string | null,
    bundle: Record<string, unknown>,
  ): Promise<V5ImportResponse> {
    // Для create-new-course (kind=course, targetId=null) backend сам создаст курс
    if (!targetId && kind !== 'course') {
      throw new Error(
        `Для v5-импорта «${kind}» требуется целевой узел. Create-new-course не поддерживается.`,
      );
    }
    if (!targetId) {
      return { warnings: [] };
    }

    const numericId = this.toNumericId(targetId, kind);
    if (!numericId) return { warnings: [] };

    this.loading.set(true);
    this.error.set(null);

    try {
      const body: V5ImportRequest = { ...bundle, formatVersion: 5 };
      const bodyJson = JSON.stringify(body);

      let response: ContentSharingImportResponse;

      switch (kind) {
        case 'course':
          response = await firstValueFrom(
            this.educationalSharing.shareImportCourse(numericId, bodyJson, { observe: 'body' }),
          );
          break;
        case 'program':
          response = await firstValueFrom(
            this.educationalSharing.shareImportProgram(numericId, bodyJson, { observe: 'body' }),
          );
          break;
        case 'lesson':
          response = await firstValueFrom(
            this.educationalSharing.shareImportLesson(numericId, bodyJson, { observe: 'body' }),
          );
          break;
        case 'scenario':
          response = await firstValueFrom(
            this.educationalSharing.shareImportScenario(numericId, bodyJson, { observe: 'body' }),
          );
          break;
        case 'card':
          response = await firstValueFrom(
            this.educationalSharing.shareImportCard(numericId, bodyJson, { observe: 'body' }),
          );
          break;
        default:
          throw new Error(`Неподдерживаемый kind для импорта: ${kind}`);
      }

      return this.mapImportResponse(response);
    } catch (error) {
      this.handleImportError(kind, targetId ?? 'new', error);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  /** Маппит ContentSharingImportResponse в V5ImportResponse. */
  private mapImportResponse(response: ContentSharingImportResponse): V5ImportResponse {
    return {
      rootId: response.rootId,
      rootType: response.rootType,
      warnings: (response.warnings ?? []).map(this.mapWarning),
    };
  }

  /** Маппит单个警告. */
  private mapWarning = (
    w: NonNullable<ContentSharingImportResponse['warnings']>[number],
  ): V5ImportWarning => ({
    code: w.code ?? 'IMPORT_WARNING',
    message: w.message,
    path: w.path,
    nodeId: w.nodeId,
  });

  /** Маппит родительский узел для ACL. */
  private resolveParent(target: ImportTarget): { entityType: string; id?: string } | null {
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

  /** Обрабатывает ошибки экспорта. */
  private handleExportError(context: string, id: string, error: unknown): void {
    const message = this.describeError(error);
    this.error.set(message);
    this.errorToast.show(error, message);
    this.logger.error(`${context}(${id}) failed:`, error);
  }

  /** Обрабатывает ошибки импорта. */
  private handleImportError(kind: ExportEntityKind, target: string, error: unknown): void {
    const message = this.describeError(error);
    this.error.set(message);
    this.errorToast.show(error, message);
    this.logger.error(`V5 import ${kind}(${target}) failed:`, error);
  }

  /** Извлекает сообщение об ошибке. */
  private describeError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      switch (error.status) {
        case 400:
          return 'Неподдерживаемый формат или некорректный запрос.';
        case 401:
          return 'Требуется авторизация.';
        case 403:
          return 'Недостаточно прав.';
        case 404:
          return 'Узел не найден.';
        case 413:
          return 'Пакет слишком большой.';
        case 422:
          return 'Пакет не прошёл валидацию.';
        default:
          return getApiErrorMessage(error, 'Ошибка Educational Sharing');
      }
    }
    if (error instanceof Error) {
      return error.message;
    }
    return 'Произошла ошибка';
  }
}
