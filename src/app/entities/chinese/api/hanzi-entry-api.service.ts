import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';

import { HanziAudioService } from '../../../shared/api/generated/hanzi-audio';
import { HanziComponentService } from '../../../shared/api/generated/hanzi-component';
import { HanziEntryService } from '../../../shared/api/generated/hanzi-entry';
import { HanziGlyphLicenseService } from '../../../shared/api/generated/hanzi-glyph-license';
import { HanziLicenseService } from '../../../shared/api/generated/hanzi-license';
import { HanziManifestService } from '../../../shared/api/generated/hanzi-manifest';
import type { HanziEntryManifestParams } from '../../../shared/api/generated/models';
import { AppLoggerService } from '../../../shared/logger/app-logger.service';
import {
  HANZI_ENTRY_BATCH_LIMIT,
  type HanziAudioDto,
  type HanziComponentDto,
  type HanziEntryBatchResult,
  type HanziEntryDto,
  type HanziEntryManifestDto,
  type HanziLicenseDto,
  type HanziRelationDto,
  type HanziVariantDto,
} from '../model/hanzi-lexicon.types';
import {
  normalizeEntryBatchResponse,
  toAudio,
  toComponents,
  toLicenses,
  toRelations,
  toVariants,
  unwrapData,
} from './hanzi-dto.adapter';

/** Таймаут одного запроса (мс), как в `HanziApiService`. */
const HANZI_REQUEST_TIMEOUT_MS = 10_000;

type ApiErrorBody = { code?: string; message?: string };

const normalizeGlyph = (glyph: string): string => glyph.normalize('NFC').trim();

const normalizeGlyphs = (glyphs: readonly string[]): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of glyphs) {
    const glyph = normalizeGlyph(raw);
    if (!glyph || seen.has(glyph)) {
      continue;
    }
    seen.add(glyph);
    result.push(glyph);
  }

  return result;
};

const errorBody = (error: unknown): ApiErrorBody | null => {
  if (!(error instanceof HttpErrorResponse) || !error.error || typeof error.error !== 'object') {
    return null;
  }
  return error.error as ApiErrorBody;
};

const hasStatus = (error: unknown, status: number): boolean =>
  error instanceof HttpErrorResponse && error.status === status;

const hasCode = (error: unknown, code: string): boolean => errorBody(error)?.code === code;

/**
 * Read-only транспорт статей словаря Hanzi.
 *
 * @remarks
 * Разворачивает все формы ответов (`{data}`, `{data,total}`, `{items}`) в
 * нормализованные view-типы. `404`/`HANZI_ENTRY_NOT_FOUND` и
 * `400 HANZI_INVALID_GLYPH` отображаются в `null`; `5xx`/сетевые ошибки
 * пробрасываются, чтобы store мог показать состояние `error`.
 */
@Injectable({ providedIn: 'root' })
export class HanziEntryApiService {
  private readonly entryService = inject(HanziEntryService);
  private readonly componentService = inject(HanziComponentService);
  private readonly audioService = inject(HanziAudioService);
  private readonly manifestService = inject(HanziManifestService);
  private readonly licenseService = inject(HanziLicenseService);
  private readonly glyphLicenseService = inject(HanziGlyphLicenseService);
  private readonly logger = inject(AppLoggerService);

  /** Загружает полный агрегат иероглифа; `null` — не найден/невалиден. */
  async getEntry(glyph: string): Promise<HanziEntryDto | null> {
    const normalized = normalizeGlyph(glyph);
    if (!normalized) {
      return null;
    }

    try {
      const response = await firstValueFrom(
        this.entryService.hanziEntryGet(normalized).pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
      );
      return unwrapData(response);
    } catch (error) {
      if (hasStatus(error, 404) || hasCode(error, 'HANZI_ENTRY_NOT_FOUND')) {
        return null;
      }
      if (hasStatus(error, 400) && hasCode(error, 'HANZI_INVALID_GLYPH')) {
        this.logger.warn('Hanzi dictionary: invalid glyph', normalized);
        return null;
      }
      throw error;
    }
  }

  /** Загружает статьи батчами не более {@link HANZI_ENTRY_BATCH_LIMIT}. */
  async getEntriesBatch(
    glyphs: readonly string[],
    include?: readonly string[],
  ): Promise<HanziEntryBatchResult> {
    const normalized = normalizeGlyphs(glyphs);
    const items: Record<string, HanziEntryDto> = {};
    const order: string[] = [];
    const missing: string[] = [];

    for (let index = 0; index < normalized.length; index += HANZI_ENTRY_BATCH_LIMIT) {
      const chunk = normalized.slice(index, index + HANZI_ENTRY_BATCH_LIMIT);
      const response = await firstValueFrom(
        this.entryService
          .hanziEntryBatch({
            glyphs: chunk,
            ...(include?.length ? { include: [...include] } : {}),
          })
          .pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
      );

      const normalizedResponse = normalizeEntryBatchResponse(response);
      for (const glyph of chunk) {
        const entry = normalizedResponse.items[glyph];
        if (entry) {
          items[glyph] = entry;
          order.push(glyph);
        } else {
          missing.push(glyph);
        }
      }
    }

    return { items, order, missing };
  }

  /** Состав иероглифа (`depth <= 3`, по умолчанию 2). */
  async getComponents(glyph: string, depth = 2): Promise<HanziComponentDto[]> {
    const normalized = normalizeGlyph(glyph);
    if (!normalized) {
      return [];
    }

    const response = await firstValueFrom(
      this.componentService
        .hanziEntryComponents(normalized, { depth })
        .pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
    );
    return toComponents(response);
  }

  /** Варианты начертания иероглифа. */
  async getVariants(glyph: string): Promise<HanziVariantDto[]> {
    const normalized = normalizeGlyph(glyph);
    if (!normalized) {
      return [];
    }

    const response = await firstValueFrom(
      this.componentService.hanziEntryVariants(normalized).pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
    );
    return toVariants(response);
  }

  /** Связи иероглифа, опционально по типу. */
  async getRelations(glyph: string, type?: string): Promise<HanziRelationDto[]> {
    const normalized = normalizeGlyph(glyph);
    if (!normalized) {
      return [];
    }

    const response = await firstValueFrom(
      this.componentService
        .hanziEntryRelations(normalized, type ? { type } : undefined)
        .pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
    );
    return toRelations(response);
  }

  /** Аудио иероглифа и его чтений. */
  async getAudio(glyph: string): Promise<HanziAudioDto[]> {
    const normalized = normalizeGlyph(glyph);
    if (!normalized) {
      return [];
    }

    const response = await firstValueFrom(
      this.audioService.hanziEntryAudio(normalized).pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
    );
    return toAudio(response);
  }

  /** Манифест датасета: версия, счётчики, источники. */
  async getManifest(params: HanziEntryManifestParams = {}): Promise<HanziEntryManifestDto> {
    return firstValueFrom(
      this.manifestService.hanziEntryManifest(params).pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
    );
  }

  /** Каталог лицензий словаря. */
  async getLicenses(): Promise<HanziLicenseDto[]> {
    const response = await firstValueFrom(
      this.licenseService.hanziEntryLicenseList().pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
    );
    return toLicenses(response);
  }

  /** Каталог лицензий графики. */
  async getGlyphLicenses(): Promise<HanziLicenseDto[]> {
    const response = await firstValueFrom(
      this.glyphLicenseService.hanziGlyphLicenseList().pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
    );
    return toLicenses(response);
  }
}
