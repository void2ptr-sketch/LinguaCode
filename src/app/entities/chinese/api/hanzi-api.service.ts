import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';

import { buildApiUrl } from '../../../shared/api/api-url';
import type { ApiResponse } from '../../../shared/api/api.types';
import {
  HANZI_GLYPH_API_PATH,
  HANZI_GLYPH_BATCH_LIMIT,
  type HanziGlyphBatchResponse,
  type HanziGlyphDto,
  type HanziGlyphManifestDto,
  type HanziGlyphManifestParams,
} from '../model';

/** Per-request timeout (ms) so a slow backend does not hang the canvas. */
const HANZI_REQUEST_TIMEOUT_MS = 10_000;

/** Backend cap for `GET /hanzi/glyph/manifest` page size. */
const HANZI_MANIFEST_MAX_PAGE_SIZE = 300;

/** Normalises a glyph to trimmed NFC, or returns an empty string. */
const normalizeGlyph = (glyph: string): string => glyph.normalize('NFC').trim();

/** Trims, NFC-normalises, de-duplicates and drops empty glyphs. */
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

/**
 * Transport service for the backend glyph context (`/api/v1/hanzi/glyph/**`).
 *
 * @remarks
 * This service is intentionally **stateless**: it performs no caching and keeps
 * no load states. `HanziDataService` remains the single source of truth for the
 * cache and in-flight de-duplication. `404 Not Modified`/`Not Found` are mapped
 * to `null` for a single glyph; transport/`5xx` errors are re-thrown so the
 * caller can translate them into an `error` state.
 */
@Injectable({ providedIn: 'root' })
export class HanziApiService {
  private readonly http = inject(HttpClient);

  /**
   * Loads a single glyph model.
   *
   * @param glyph - The glyph (trimmed, NFC-normalised internally).
   * @param checksum - Optional glyph checksum used for immutable caching (`?v=`).
   * @returns The glyph DTO, or `null` when the glyph is missing (`404`/`304`).
   */
  async getGlyph(glyph: string, checksum?: string): Promise<HanziGlyphDto | null> {
    const normalized = normalizeGlyph(glyph);
    if (!normalized) {
      return null;
    }

    let params = new HttpParams();
    if (checksum) {
      params = params.set('v', checksum);
    }

    try {
      const response = await firstValueFrom(
        this.http
          .get<ApiResponse<HanziGlyphDto>>(
            buildApiUrl(`${HANZI_GLYPH_API_PATH}/${encodeURIComponent(normalized)}`),
            { headers: { Accept: 'application/json' }, params },
          )
          .pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
      );

      return response.data ?? null;
    } catch (error) {
      if (error instanceof HttpErrorResponse && (error.status === 404 || error.status === 304)) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Loads glyph models in batches of {@link HANZI_GLYPH_BATCH_LIMIT}.
   *
   * @param glyphs - Glyphs to load (trimmed, NFC-normalised, de-duplicated internally).
   * @returns Aggregated `items` (keyed by glyph), `order` and `missing`.
   */
  async getGlyphs(glyphs: readonly string[]): Promise<HanziGlyphBatchResponse> {
    const normalized = normalizeGlyphs(glyphs);
    const items: Record<string, HanziGlyphDto> = {};
    const order: string[] = [];
    const missing: string[] = [];

    for (let index = 0; index < normalized.length; index += HANZI_GLYPH_BATCH_LIMIT) {
      const chunk = normalized.slice(index, index + HANZI_GLYPH_BATCH_LIMIT);
      const response = await firstValueFrom(
        this.http
          .post<ApiResponse<HanziGlyphBatchResponse>>(
            buildApiUrl(`${HANZI_GLYPH_API_PATH}/batch`),
            { glyphs: chunk },
            { headers: { Accept: 'application/json' } },
          )
          .pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
      );

      const data = response.data;
      for (const glyph of chunk) {
        const dto = data?.items?.[glyph];
        if (dto) {
          items[glyph] = dto;
          order.push(glyph);
        } else {
          missing.push(glyph);
        }
      }
    }

    return { items, order, missing };
  }

  /**
   * Loads the glyph manifest (paged).
   *
   * @param params - Pagination/sort parameters; `page` is 0-based.
   * @returns The manifest DTO with an object `glyphs[]` array.
   */
  async getManifest(params: HanziGlyphManifestParams = {}): Promise<HanziGlyphManifestDto> {
    let httpParams = new HttpParams()
      .set('page', String(params.page ?? 0))
      .set('pageSize', String(params.pageSize ?? HANZI_MANIFEST_MAX_PAGE_SIZE));

    if (params.sort) {
      httpParams = httpParams.set('sort', params.sort);
    }

    const response = await firstValueFrom(
      this.http
        .get<ApiResponse<HanziGlyphManifestDto>>(buildApiUrl(`${HANZI_GLYPH_API_PATH}/manifest`), {
          headers: { Accept: 'application/json' },
          params: httpParams,
        })
        .pipe(timeout(HANZI_REQUEST_TIMEOUT_MS)),
    );

    return response.data;
  }
}
