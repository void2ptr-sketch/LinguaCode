import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import type { ScormExportBundle } from './mock/scorm-export.types';
import type { ApiResponse } from '../../../shared/api/api.types';
import { buildApiUrl } from '../../../shared/api/api-url';

/** Формат SCORM-пакета, поддерживаемый backend. */
export type ScormExportFormat = 'json' | 'json-v2' | 'zip';

/**
 * HTTP API service for SCORM export operations.
 *
 * @remarks
 * Wraps the backend SCORM export endpoint with Promise-based methods.
 *
 * Backend поддерживает три формата (`format` query-параметр):
 * - `json` — legacy JSON-пакет ({@link export});
 * - `json-v2` — JSON со сценариями как вложенными узлами;
 * - `zip` — валидный SCORM-пакет в ZIP-архиве ({@link exportZip}).
 *
 * Для UI-выгрузки (Проводник контента и диалоги редактирования) используется
 * {@link exportZip} — он отдаёт готовый ZIP-Blob для сохранения.
 */
@Injectable({ providedIn: 'root' })
export class ScormExportService {
  private readonly http = inject(HttpClient);

  /**
   * Exports a course in legacy SCORM/xAPI JSON format.
   *
   * @param courseId - The course ID.
   * @returns The `ScormExportBundle`.
   *
   * @example
   * ```ts
   * const bundle = await scormExportService.export('course-123');
   * ```
   */
  export(courseId: string): Promise<ScormExportBundle> {
    return firstValueFrom(
      this.http.get<ApiResponse<ScormExportBundle>>(
        buildApiUrl(`/scorm/export/courses/${courseId}`),
      ),
    ).then((response) => response.data);
  }

  /**
   * Exports a course as a valid SCORM ZIP package.
   *
   * @param courseId - The course ID.
   * @returns ZIP archive as a `Blob` (`application/zip`).
   *
   * @remarks
   * Запрашивает backend с `format=zip`. Тело ответа — бинарный архив,
   * поэтому используется `responseType: 'blob'`.
   *
   * @example
   * ```ts
   * const zip = await scormExportService.exportZip('course-123');
   * ```
   */
  exportZip(courseId: string): Promise<Blob> {
    return firstValueFrom(
      this.http.get(buildApiUrl(`/scorm/export/courses/${courseId}`), {
        params: { format: 'zip' },
        responseType: 'blob',
      }),
    );
  }
}
