import { Injectable, inject } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';

import { IpaNotationService } from '../../../shared/api/generated/ipa-notation';
import type {
  IpaCheckRow,
  IpaConsonantGridRow,
  IpaConsonantPivotRow,
  IpaCoverageRow,
  IpaGlyphRow,
  IpaListResult,
  IpaNonpulmonicRow,
  IpaOrphanRow,
  IpaOrthographyReportRow,
  IpaOtherSymbolRow,
  IpaPhonemeRow,
  IpaSegmentRow,
  IpaSuprasegmentalRow,
  IpaVowelGridRow,
  IpaVowelPivotRow,
} from '../model';
import {
  adaptCheckRow,
  adaptConsonantGridRow,
  adaptConsonantPivotRow,
  adaptCoverageRow,
  adaptGlyphRow,
  adaptNonpulmonicRow,
  adaptOrphanRow,
  adaptOrthographyReportRow,
  adaptOtherSymbolRow,
  adaptPhonemeRow,
  adaptSegmentRow,
  adaptSuprasegmentalRow,
  adaptVowelGridRow,
  adaptVowelPivotRow,
  unwrapIpaList,
  type IpaListEnvelope,
} from './ipa-dto.adapter';

/** Таймаут одного запроса к IPA API (мс). */
const IPA_REQUEST_TIMEOUT_MS = 10_000;

/** Заголовки, запрещающие кэширование диагностических ответов. */
const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-cache',
  Pragma: 'no-cache',
};

/** Список DTO → доменный список. */
const mapList = <TDTO, TRow>(
  response: IpaListEnvelope<TDTO>,
  adapt: (dto: TDTO) => TRow,
): IpaListResult<TRow> => {
  const { items, total } = unwrapIpaList(response);
  return { items: items.map(adapt), total };
};

/**
 * Обёртка над сгенерированным `IpaNotationService`.
 *
 * @remarks
 * Отвечает только за транспорт: таймауты, разворачивание конверта
 * `{ data?, total? }` и маппинг DTO в доменные строки. Кэш и состояния
 * загрузки живут в `IpaDictionaryStore`. Для `check*` запросы идут с
 * заголовками, отключающими кэш; пустая строка сегментации не отправляется.
 */
@Injectable({ providedIn: 'root' })
export class IpaNotationApiService {
  private readonly api = inject(IpaNotationService);

  /** Гласные: настенная таблица. */
  async listVowelPivot(): Promise<IpaListResult<IpaVowelPivotRow>> {
    const response = await firstValueFrom(
      this.api.listIpaVowelPivot().pipe(timeout(IPA_REQUEST_TIMEOUT_MS)),
    );
    return mapList(response, adaptVowelPivotRow);
  }

  /** Гласные: сетка. */
  async listVowelGrid(): Promise<IpaListResult<IpaVowelGridRow>> {
    const response = await firstValueFrom(
      this.api.listIpaVowelGrid().pipe(timeout(IPA_REQUEST_TIMEOUT_MS)),
    );
    return mapList(response, adaptVowelGridRow);
  }

  /** Согласные: настенная таблица. */
  async listConsonantPivot(): Promise<IpaListResult<IpaConsonantPivotRow>> {
    const response = await firstValueFrom(
      this.api.listIpaConsonantPivot().pipe(timeout(IPA_REQUEST_TIMEOUT_MS)),
    );
    return mapList(response, adaptConsonantPivotRow);
  }

  /** Согласные: сетка. */
  async listConsonantGrid(): Promise<IpaListResult<IpaConsonantGridRow>> {
    const response = await firstValueFrom(
      this.api.listIpaConsonantGrid().pipe(timeout(IPA_REQUEST_TIMEOUT_MS)),
    );
    return mapList(response, adaptConsonantGridRow);
  }

  /** Прочие знаки. */
  async listOtherSymbols(): Promise<IpaListResult<IpaOtherSymbolRow>> {
    const response = await firstValueFrom(
      this.api.listIpaOtherSymbols().pipe(timeout(IPA_REQUEST_TIMEOUT_MS)),
    );
    return mapList(response, adaptOtherSymbolRow);
  }

  /** Непульмонические согласные. */
  async listNonpulmonic(): Promise<IpaListResult<IpaNonpulmonicRow>> {
    const response = await firstValueFrom(
      this.api.listIpaNonpulmonic().pipe(timeout(IPA_REQUEST_TIMEOUT_MS)),
    );
    return mapList(response, adaptNonpulmonicRow);
  }

  /** Тоны и супрасегменталы. */
  async listSuprasegmental(): Promise<IpaListResult<IpaSuprasegmentalRow>> {
    const response = await firstValueFrom(
      this.api.listIpaSuprasegmental().pipe(timeout(IPA_REQUEST_TIMEOUT_MS)),
    );
    return mapList(response, adaptSuprasegmentalRow);
  }

  /** Каталог всех фонем. */
  async listPhonemes(): Promise<IpaListResult<IpaPhonemeRow>> {
    const response = await firstValueFrom(
      this.api.listIpaPhonemes().pipe(timeout(IPA_REQUEST_TIMEOUT_MS)),
    );
    return mapList(response, adaptPhonemeRow);
  }

  /** Инвентарь глифов. */
  async listInventory(): Promise<IpaListResult<IpaGlyphRow>> {
    const response = await firstValueFrom(
      this.api.listIpaInventory().pipe(timeout(IPA_REQUEST_TIMEOUT_MS)),
    );
    return mapList(response, adaptGlyphRow);
  }

  /**
   * Сегментирует IPA-строку.
   *
   * @param ipa - Входная строка; пустая строка не отправляется на backend.
   */
  async segment(ipa: string): Promise<IpaListResult<IpaSegmentRow>> {
    const input = ipa.trim();
    if (!input) {
      return { items: [], total: 0 };
    }
    const response = await firstValueFrom(
      this.api.segmentIpa({ ipa: input }).pipe(timeout(IPA_REQUEST_TIMEOUT_MS)),
    );
    return mapList(response, adaptSegmentRow);
  }

  /** Диагностика: сверка фонем. */
  async listChecks(): Promise<IpaListResult<IpaCheckRow>> {
    const response = await firstValueFrom(
      this.api.listIpaChecks({ headers: NO_CACHE_HEADERS }).pipe(timeout(IPA_REQUEST_TIMEOUT_MS)),
    );
    return mapList(response, adaptCheckRow);
  }

  /** Диагностика: сводка по языкам. */
  async getCheckSummary(): Promise<IpaListResult<IpaOrthographyReportRow>> {
    const response = await firstValueFrom(
      this.api
        .getIpaCheckSummary({ headers: NO_CACHE_HEADERS })
        .pipe(timeout(IPA_REQUEST_TIMEOUT_MS)),
    );
    return mapList(response, adaptOrthographyReportRow);
  }

  /** Диагностика: символы вне инвентаря. */
  async listOrphans(): Promise<IpaListResult<IpaOrphanRow>> {
    const response = await firstValueFrom(
      this.api.listIpaOrphans({ headers: NO_CACHE_HEADERS }).pipe(timeout(IPA_REQUEST_TIMEOUT_MS)),
    );
    return mapList(response, adaptOrphanRow);
  }

  /** Диагностика: покрытие глифов. */
  async listCoverage(): Promise<IpaListResult<IpaCoverageRow>> {
    const response = await firstValueFrom(
      this.api.listIpaCoverage({ headers: NO_CACHE_HEADERS }).pipe(timeout(IPA_REQUEST_TIMEOUT_MS)),
    );
    return mapList(response, adaptCoverageRow);
  }
}
