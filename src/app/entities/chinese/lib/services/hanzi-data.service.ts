import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../../environments/environment';
import { AppLoggerService } from '../../../../shared/logger/app-logger.service';
import { HanziApiService, toHanziCharacterJson } from '../../api';
import {
  HANZI_ASSETS_BASE_PATH,
  HANZI_RADICAL_ASSETS_BASE_PATH,
  type HanziCharacterJson,
  type HanziLoadState,
} from '../../model';
import {
  buildHanziCharacterModel,
  type HanziCharacterModel,
} from '../../model/hanzi-character.model';

type HanziCacheEntry = {
  state: HanziLoadState;
  json: HanziCharacterJson | null;
  model: HanziCharacterModel | null;
  error: string | null;
};

/**
 * Service for loading and caching Hanzi (Chinese character) data.
 *
 * @remarks
 * Acts as a facade over the cache, in-flight de-duplication and load states.
 * Depending on `environment.useHanziApi`, the transport is either the backend
 * glyph API (`/api/v1/hanzi/glyph/**`) or the static assets in `/assets/hanzi`.
 * The public API for consumers is unchanged in both modes.
 */
@Injectable({ providedIn: 'root' })
export class HanziDataService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(HanziApiService);
  private readonly cache = new Map<string, HanziCacheEntry>();
  private readonly inflight = new Map<string, Promise<HanziCharacterModel | null>>();
  private readonly logger = inject(AppLoggerService);

  /** The last character that was successfully loaded. */
  readonly lastLoadedCharacter = signal<string | null>(null);

  /** Whether glyph data is loaded from the backend API instead of static assets. */
  private get useApi(): boolean {
    return environment.useHanziApi;
  }

  /**
   * Builds the full URL for a Hanzi character asset.
   *
   * @param character - The character string.
   * @returns The absolute URL to the asset.
   */
  assetUrl(character: string): string {
    return this.assetUrls(character)[0]!;
  }

  /**
   * Returns all possible asset URLs for a character (main + radical paths).
   *
   * @remarks
   * Only used by the static fallback mode (`useHanziApi === false`).
   *
   * @param character - The Chinese character.
   * @returns Array of asset URLs.
   */
  assetUrls(character: string): readonly string[] {
    const key = character.trim();
    return [
      `${HANZI_ASSETS_BASE_PATH}/${encodeURIComponent(key)}.json`,
      `${HANZI_RADICAL_ASSETS_BASE_PATH}/${encodeURIComponent(key)}.json`,
    ];
  }

  /**
   * Returns the load state for a character.
   *
   * @param character - The Chinese character.
   * @returns The current load state ('idle', 'loading', 'ready', 'missing', or 'error').
   */
  getLoadState(character: string): HanziLoadState {
    return this.cache.get(character.trim())?.state ?? 'idle';
  }

  /**
   * Returns the cached model for a character, if available.
   *
   * @param character - The Chinese character.
   * @returns The character model, or `null` if not cached.
   */
  getCachedModel(character: string): HanziCharacterModel | null {
    return this.cache.get(character.trim())?.model ?? null;
  }

  /**
   * Checks whether a character has cached, ready data.
   *
   * @param character - The Chinese character.
   * @returns `true` if the character model is cached and ready.
   */
  hasCachedData(character: string): boolean {
    const entry = this.cache.get(character.trim());
    return entry?.state === 'ready' && entry.model !== null;
  }

  /**
   * Loads a character model, using cache and deduplicating in-flight requests.
   *
   * @param character - The Chinese character to load.
   * @returns The character model, or `null` if not found or on error.
   */
  async loadCharacter(character: string): Promise<HanziCharacterModel | null> {
    const key = character.trim();
    if (!key) {
      return null;
    }

    const cached = this.cache.get(key);
    if (cached?.state === 'ready' && cached.model) {
      return cached.model;
    }

    if (cached?.state === 'missing') {
      return null;
    }

    const pending = this.inflight.get(key);
    if (pending) {
      return pending;
    }

    const request = this.fetchCharacter(key);
    this.inflight.set(key, request);

    try {
      return await request;
    } finally {
      this.inflight.delete(key);
    }
  }

  /**
   * Loads multiple characters, caching each result.
   *
   * @remarks
   * In API mode the uncached characters are fetched with a single
   * `POST /hanzi/glyph/batch` per chunk of up to 100 glyphs. In-flight single
   * requests are awaited and never duplicated.
   *
   * @param characters - Array of Chinese characters.
   * @returns A Map of character → model for successfully loaded characters.
   */
  async loadCharacters(characters: readonly string[]): Promise<Map<string, HanziCharacterModel>> {
    const unique = [...new Set(characters.map((character) => character.trim()).filter(Boolean))];

    if (this.useApi) {
      return this.loadCharactersViaApi(unique);
    }

    const models = await Promise.all(
      unique.map(async (character) => [character, await this.loadCharacter(character)] as const),
    );
    const result = new Map<string, HanziCharacterModel>();

    for (const [character, model] of models) {
      if (model) {
        result.set(character, model);
      }
    }

    return result;
  }

  /**
   * Clears all cached data and in-flight requests.
   *
   * @remarks
   * Resets `lastLoadedCharacter` to `null`.
   */
  clearCache(): void {
    this.cache.clear();
    this.inflight.clear();
    this.lastLoadedCharacter.set(null);
  }

  private async loadCharactersViaApi(
    unique: readonly string[],
  ): Promise<Map<string, HanziCharacterModel>> {
    const result = new Map<string, HanziCharacterModel>();
    const pending: Promise<void>[] = [];
    const toFetch: string[] = [];

    for (const character of unique) {
      const cached = this.cache.get(character);
      if (cached?.state === 'ready' && cached.model) {
        result.set(character, cached.model);
        continue;
      }

      if (cached?.state === 'missing') {
        continue;
      }

      const pendingRequest = this.inflight.get(character);
      if (pendingRequest) {
        pending.push(
          pendingRequest.then((model) => {
            if (model) {
              result.set(character, model);
            }
          }),
        );
        continue;
      }

      toFetch.push(character);
    }

    if (toFetch.length > 0) {
      await this.fetchCharactersBatch(toFetch);
      for (const character of toFetch) {
        const model = this.cache.get(character)?.model;
        if (model) {
          result.set(character, model);
        }
      }
    }

    await Promise.all(pending);
    return result;
  }

  private async fetchCharactersBatch(characters: readonly string[]): Promise<void> {
    for (const character of characters) {
      this.setCacheEntry(character, {
        state: 'loading',
        json: null,
        model: null,
        error: null,
      });
    }

    const batchPromise = this.runBatch(characters);

    for (const character of characters) {
      this.inflight.set(
        character,
        batchPromise.then(() => this.cache.get(character)?.model ?? null),
      );
    }

    try {
      await batchPromise;
    } finally {
      for (const character of characters) {
        this.inflight.delete(character);
      }
    }
  }

  private async runBatch(characters: readonly string[]): Promise<void> {
    try {
      const response = await this.api.getGlyphs(characters);

      for (const character of characters) {
        const dto = response.items[character];
        if (!dto) {
          this.setCacheEntry(character, {
            state: 'missing',
            json: null,
            model: null,
            error: null,
          });
          continue;
        }

        const json = toHanziCharacterJson(dto);
        const model = buildHanziCharacterModel(character, json);
        this.setCacheEntry(character, {
          state: 'ready',
          json,
          model,
          error: null,
        });
        this.lastLoadedCharacter.set(character);
      }
    } catch (error) {
      this.logger.warn('HanziData: failed to load hanzi batch', error);
      const message = error instanceof Error ? error.message : 'Failed to load hanzi data';

      for (const character of characters) {
        if (this.cache.get(character)?.state === 'loading') {
          this.setCacheEntry(character, {
            state: 'error',
            json: null,
            model: null,
            error: message,
          });
        }
      }
    }
  }

  private async fetchCharacter(character: string): Promise<HanziCharacterModel | null> {
    this.setCacheEntry(character, {
      state: 'loading',
      json: null,
      model: null,
      error: null,
    });

    if (this.useApi) {
      return this.fetchCharacterViaApi(character);
    }

    return this.fetchCharacterFromStatic(character);
  }

  private async fetchCharacterViaApi(character: string): Promise<HanziCharacterModel | null> {
    try {
      const dto = await this.api.getGlyph(character);
      if (!dto) {
        this.setCacheEntry(character, {
          state: 'missing',
          json: null,
          model: null,
          error: null,
        });
        return null;
      }

      const json = toHanziCharacterJson(dto);
      const model = buildHanziCharacterModel(character, json);
      this.setCacheEntry(character, {
        state: 'ready',
        json,
        model,
        error: null,
      });
      this.lastLoadedCharacter.set(character);
      return model;
    } catch (error) {
      this.logger.warn('HanziData: failed to load character via API', error);
      const message = error instanceof Error ? error.message : 'Failed to load hanzi data';
      this.setCacheEntry(character, {
        state: 'error',
        json: null,
        model: null,
        error: message,
      });
      return null;
    }
  }

  private async fetchCharacterFromStatic(character: string): Promise<HanziCharacterModel | null> {
    let lastError: unknown = null;

    for (const url of this.assetUrls(character)) {
      try {
        const json = await firstValueFrom(
          this.http.get<HanziCharacterJson>(url, {
            headers: { Accept: 'application/json' },
          }),
        );

        const model = buildHanziCharacterModel(character, json);
        this.setCacheEntry(character, {
          state: 'ready',
          json,
          model,
          error: null,
        });
        this.lastLoadedCharacter.set(character);
        return model;
      } catch (error) {
        lastError = error;
        const isMissing = error instanceof HttpErrorResponse && error.status === 404;
        if (!isMissing) {
          this.logger.warn('HanziData: failed to load character data', error);
          break;
        }
      }
    }

    const message = lastError instanceof Error ? lastError.message : 'Failed to load hanzi data';
    const isMissing = lastError instanceof HttpErrorResponse && lastError.status === 404;
    this.setCacheEntry(character, {
      state: isMissing ? 'missing' : 'error',
      json: null,
      model: null,
      error: message,
    });
    return null;
  }

  private setCacheEntry(character: string, entry: HanziCacheEntry): void {
    this.cache.set(character, entry);
  }
}
