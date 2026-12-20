import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { buildApiUrl } from '../../../shared/api/api-url';
import type { ApiResponse } from '../../../shared/api/api.types';
import type { ScormImportResponse } from '../../../shared/api/generated/models';

/** Опции SCORM-импорта. */
export type ScormImportOptions = {
  /**
   * Автор импортируемого курса.
   *
   * @remarks
   * По умолчанию backend использует авторизованного пользователя.
   * Передача чужого `authorId` требует прав ADMIN.
   */
  authorId?: number;
  /** Необязательный override названия курса. */
  title?: string;
};

/**
 * HTTP API service для импорта SCORM-пакета.
 *
 * @remarks
 * Оборачивает `POST /scorm/import` (`multipart/form-data`, поле `file`).
 * Backend создаёт полную иерархию `Course → Program → Lesson → Scenario → Card`
 * и возвращает сводку импорта. Импорт всегда создаёт **новый курс**, поэтому
 * действие имеет смысл только в course-контексте.
 */
@Injectable({ providedIn: 'root' })
export class ScormImportService {
  private readonly http = inject(HttpClient);

  /**
   * Импортирует курс из SCORM ZIP-пакета.
   *
   * @param file — ZIP-архив SCORM-пакета.
   * @param options — необязательные `authorId` / `title`.
   * @returns Сводка импорта (`courseId`, счётчики узлов).
   *
   * @example
   * ```ts
   * const result = await scormImportService.import(file);
   * ```
   */
  import(file: File, options: ScormImportOptions = {}): Promise<ScormImportResponse> {
    const form = new FormData();
    form.append('file', file, file.name);

    const params: Record<string, string> = {};
    if (options.authorId !== undefined) {
      params['authorId'] = String(options.authorId);
    }
    if (options.title) {
      params['title'] = options.title;
    }

    return firstValueFrom(
      this.http.post<ApiResponse<ScormImportResponse>>(buildApiUrl('/scorm/import'), form, {
        params,
      }),
    ).then((response) => response.data);
  }
}
