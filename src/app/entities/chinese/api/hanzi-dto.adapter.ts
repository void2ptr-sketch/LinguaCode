import type {
  HanziEntryBatchResponse,
  HanziItemsResponseHanziAudioResponse,
  HanziItemsResponseHanziComponentResponse,
  HanziItemsResponseHanziReadingResponse,
  HanziItemsResponseHanziRelationResponse,
  HanziItemsResponseHanziVariantResponse,
  HanziLexemeSearch,
  HanziLicenseResponseList,
  HanziRadicalResponseList,
  HanziSearchResponse,
  HanziTokenizeResponse,
} from '../../../shared/api/generated/models';
import type {
  HanziAudioDto,
  HanziComponentDto,
  HanziEntryBatchResult,
  HanziLexemeSearchResult,
  HanziLicenseDto,
  HanziRadicalDto,
  HanziReadingDto,
  HanziReferenceSystemDto,
  HanziRelationDto,
  HanziSearchResult,
  HanziTokenizeResult,
  HanziVariantDto,
} from '../model/hanzi-lexicon.types';

/** Обёртка одиночного ресурса `{ data: T }`. */
export type DataEnvelope<T> = { data?: T };

/** Обёртка списка `{ data: T[], total }`. */
export type DataListEnvelope<T> = { data?: T[]; total?: number };

/** Обёртка списка `{ items: T[] }`. */
export type ItemsEnvelope<T> = { items?: T[] };

/** Обёртка справочника систем `{ systems: T[] }`. */
export type SystemsEnvelope<T> = { systems?: T[] };

/**
 * Ответ справочника систем: плоский `{ systems }` либо конверт
 * `{ data: { systems } }` — backend оборачивает ответ в общий `ApiResponse`.
 */
export type SystemsResponse<T> = SystemsEnvelope<T> & DataEnvelope<SystemsEnvelope<T>>;

/** Разворачивает `{ data: T }`; отсутствующее значение — `null`. */
export const unwrapData = <T>(response: DataEnvelope<T> | null | undefined): T | null =>
  response?.data ?? null;

/** Разворачивает `{ data: T[] }`; отсутствующее значение — пустой массив. */
export const unwrapDataList = <T>(response: DataListEnvelope<T> | null | undefined): T[] =>
  response?.data ?? [];

/** Разворачивает `{ items: T[] }`; отсутствующее значение — пустой массив. */
export const unwrapItems = <T>(response: ItemsEnvelope<T> | null | undefined): T[] =>
  response?.items ?? [];

/** Разворачивает `{ systems }` или `{ data: { systems } }`; иначе — пустой массив. */
export const unwrapSystems = <T>(response: SystemsResponse<T> | null | undefined): T[] =>
  response?.systems ?? response?.data?.systems ?? [];

/**
 * Достаёт полезную нагрузку `/hanzi/search` из плоского ответа или обёртки `{ data }`.
 *
 * @remarks
 * Контракт описывает плоский ответ, но backend может возвращать его в общем
 * конверте `ApiResponse` — поддерживаем обе формы.
 */
const resolveSearchPayload = (
  response: HanziSearchResponse | DataEnvelope<HanziSearchResponse> | null | undefined,
): HanziSearchResponse | null | undefined => {
  if (!response) {
    return response;
  }
  return (response as DataEnvelope<HanziSearchResponse>).data ?? (response as HanziSearchResponse);
};

/** Нормализует ответ `/hanzi/search` (плоский или обёрнутый в `{ data }`). */
export const normalizeSearchResponse = (
  response: HanziSearchResponse | DataEnvelope<HanziSearchResponse> | null | undefined,
): HanziSearchResult => {
  const payload = resolveSearchPayload(response);
  return {
    items: payload?.items ?? [],
    page: payload?.page ?? 0,
    pageSize: payload?.pageSize ?? 0,
    total: payload?.total ?? 0,
    sort: payload?.sort ?? null,
  };
};

/** Нормализует ответ `/hanzi/lexeme` (`{ data, total, page, pageSize, sort }`). */
export const normalizeLexemeSearchResponse = (
  response: HanziLexemeSearch | null | undefined,
): HanziLexemeSearchResult => ({
  items: response?.data ?? [],
  total: response?.total ?? 0,
  page: response?.page ?? 0,
  pageSize: response?.pageSize ?? 0,
  sort: response?.sort ?? null,
});

/** Нормализует ответ `/hanzi/entry/batch` (`{ data: { items, order, missing } }`). */
export const normalizeEntryBatchResponse = (
  response: HanziEntryBatchResponse | null | undefined,
): HanziEntryBatchResult => ({
  items: response?.data?.items ?? {},
  order: response?.data?.order ?? [],
  missing: response?.data?.missing ?? [],
});

/** Нормализует ответ `/hanzi/tokenize` (`{ tokens }`). */
export const normalizeTokenizeResponse = (
  response: HanziTokenizeResponse | null | undefined,
): HanziTokenizeResult => ({
  tokens: response?.tokens ?? [],
});

/** Разворачивает список компонентов `{ items }`. */
export const toComponents = (
  response: HanziItemsResponseHanziComponentResponse | null | undefined,
): HanziComponentDto[] => unwrapItems(response);

/** Разворачивает список вариантов `{ items }`. */
export const toVariants = (
  response: HanziItemsResponseHanziVariantResponse | null | undefined,
): HanziVariantDto[] => unwrapItems(response);

/** Разворачивает список связей `{ items }`. */
export const toRelations = (
  response: HanziItemsResponseHanziRelationResponse | null | undefined,
): HanziRelationDto[] => unwrapItems(response);

/** Разворачивает список аудио `{ items }`. */
export const toAudio = (
  response: HanziItemsResponseHanziAudioResponse | null | undefined,
): HanziAudioDto[] => unwrapItems(response);

/** Разворачивает список чтений `{ items }`. */
export const toReadings = (
  response: HanziItemsResponseHanziReadingResponse | null | undefined,
): HanziReadingDto[] => unwrapItems(response);

/** Разворачивает каталог лицензий `{ data, total }`. */
export const toLicenses = (
  response: HanziLicenseResponseList | null | undefined,
): HanziLicenseDto[] => unwrapDataList(response);

/** Разворачивает каталог радикалов `{ data, total }`. */
export const toRadicals = (
  response: HanziRadicalResponseList | null | undefined,
): HanziRadicalDto[] => unwrapDataList(response);

/** Разворачивает справочник систем `{ systems }` или `{ data: { systems } }`. */
export const toReferenceSystems = (
  response: SystemsResponse<HanziReferenceSystemDto> | null | undefined,
): HanziReferenceSystemDto[] => unwrapSystems(response);
