/**
 * Promise-обёртка над сгенерированным `ContentImportService`.
 *
 * @remarks
 * Единственная точка вызова `POST /api/v1/content/import`. Сервис не знает
 * о доменных моделях и не выполняет маппинг — это делает
 * `buildContentImportRequest()` в `formats/json/content-import-adapter.ts`.
 */

import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ContentImportService } from '../../api/generated/content-import';
import type { ContentImportRequest, ContentImportResponse } from '../../api/generated/models';

@Injectable({ providedIn: 'root' })
export class ContentImportApiService {
  private readonly api = inject(ContentImportService);

  /**
   * Выполняет импорт пакета.
   *
   * @param request — плоский `ContentImportRequest` (dryRun=true для preview).
   * @returns Ответ backend с созданными узлами, warnings и stats.
   */
  import(request: ContentImportRequest): Promise<ContentImportResponse> {
    return firstValueFrom(this.api.contentImport(request));
  }
}
