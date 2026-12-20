import type {
  IpaCheckView,
  IpaConsonantGridView,
  IpaConsonantPivotView,
  IpaCoverageView,
  IpaGlyphView,
  IpaNonpulmonicView,
  IpaOrphanView,
  IpaOrthographyReportView,
  IpaOtherSymbolsView,
  IpaPhonemeView,
  IpaSegmentView,
  IpaSuprasegmentalView,
  IpaVowelGridView,
  IpaVowelPivotView,
} from '../../../shared/api/generated/models';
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

/**
 * Нормализует строковое поле DTO.
 *
 * @remarks
 * Обрезает только краевые пробелы и приводит `null`/`undefined` к пустой
 * строке. Unicode-нормализация намеренно не выполняется: она может изменить
 * представление combining marks в IPA-глифах.
 */
export const ipaText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** Нормализует числовое поле DTO: невалидные значения → `null`. */
export const ipaNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/** Нормализует булево поле DTO. */
export const ipaBoolean = (value: unknown): boolean => value === true;

/** Конверт ответа списка, как его отдаёт backend. */
export type IpaListEnvelope<T> = {
  readonly data?: readonly T[] | null;
  readonly total?: number | null;
};

/** Разворачивает `{ data?, total? }` в `{ items, total }`. */
export const unwrapIpaList = <T>(response?: IpaListEnvelope<T> | null): IpaListResult<T> => {
  const items = Array.isArray(response?.data) ? response.data : [];
  const total = typeof response?.total === 'number' ? response.total : items.length;
  return { items, total };
};

export const adaptVowelPivotRow = (dto: IpaVowelPivotView): IpaVowelPivotRow => ({
  rowOrder: ipaNumber(dto.rowOrder) ?? 0,
  height: ipaText(dto.height),
  frontUnr: ipaText(dto.frontUnr),
  frontRnd: ipaText(dto.frontRnd),
  nearfrontUnr: ipaText(dto.nearfrontUnr),
  nearfrontRnd: ipaText(dto.nearfrontRnd),
  centralUnr: ipaText(dto.centralUnr),
  centralRnd: ipaText(dto.centralRnd),
  nearbackUnr: ipaText(dto.nearbackUnr),
  nearbackRnd: ipaText(dto.nearbackRnd),
  backUnr: ipaText(dto.backUnr),
  backRnd: ipaText(dto.backRnd),
});

export const adaptVowelGridRow = (dto: IpaVowelGridView): IpaVowelGridRow => ({
  ipa: ipaText(dto.ipa),
  ipaNumber: ipaNumber(dto.ipaNumber),
  xsampa: ipaText(dto.xsampa),
  height: ipaText(dto.height),
  backness: ipaText(dto.backness),
  roundedness: ipaText(dto.roundedness),
  nasalization: ipaText(dto.nasalization),
  length: ipaText(dto.length),
  phoneticNotes: ipaText(dto.phoneticNotes),
});

export const adaptConsonantPivotRow = (dto: IpaConsonantPivotView): IpaConsonantPivotRow => ({
  rowOrder: ipaNumber(dto.rowOrder) ?? 0,
  manner: ipaText(dto.manner),
  bilabialVl: ipaText(dto.bilabialVl),
  bilabialVd: ipaText(dto.bilabialVd),
  labiodentalVl: ipaText(dto.labiodentalVl),
  labiodentalVd: ipaText(dto.labiodentalVd),
  dentalVl: ipaText(dto.dentalVl),
  dentalVd: ipaText(dto.dentalVd),
  alveolarVl: ipaText(dto.alveolarVl),
  alveolarVd: ipaText(dto.alveolarVd),
  postalveolarVl: ipaText(dto.postalveolarVl),
  postalveolarVd: ipaText(dto.postalveolarVd),
  retroflexVl: ipaText(dto.retroflexVl),
  retroflexVd: ipaText(dto.retroflexVd),
  palatalVl: ipaText(dto.palatalVl),
  palatalVd: ipaText(dto.palatalVd),
  velarVl: ipaText(dto.velarVl),
  velarVd: ipaText(dto.velarVd),
  uvularVl: ipaText(dto.uvularVl),
  uvularVd: ipaText(dto.uvularVd),
  pharyngealVl: ipaText(dto.pharyngealVl),
  pharyngealVd: ipaText(dto.pharyngealVd),
  glottalVl: ipaText(dto.glottalVl),
  glottalVd: ipaText(dto.glottalVd),
});

export const adaptConsonantGridRow = (dto: IpaConsonantGridView): IpaConsonantGridRow => ({
  ipa: ipaText(dto.ipa),
  ipaNumber: ipaNumber(dto.ipaNumber),
  xsampa: ipaText(dto.xsampa),
  manner: ipaText(dto.manner),
  place: ipaText(dto.place),
  voicing: ipaText(dto.voicing),
  phoneticNotes: ipaText(dto.phoneticNotes),
});

export const adaptOtherSymbolRow = (dto: IpaOtherSymbolsView): IpaOtherSymbolRow => ({
  ipa: ipaText(dto.ipa),
  ipaNumber: ipaNumber(dto.ipaNumber),
  xsampa: ipaText(dto.xsampa),
  manner: ipaText(dto.manner),
  place: ipaText(dto.place),
  voicing: ipaText(dto.voicing),
  phoneticNotes: ipaText(dto.phoneticNotes),
});

export const adaptNonpulmonicRow = (dto: IpaNonpulmonicView): IpaNonpulmonicRow => ({
  ipa: ipaText(dto.ipa),
  ipaNumber: ipaNumber(dto.ipaNumber),
  xsampa: ipaText(dto.xsampa),
  manner: ipaText(dto.manner),
  place: ipaText(dto.place),
  voicing: ipaText(dto.voicing),
  phoneticNotes: ipaText(dto.phoneticNotes),
});

export const adaptSuprasegmentalRow = (dto: IpaSuprasegmentalView): IpaSuprasegmentalRow => ({
  ipa: ipaText(dto.ipa),
  ipaNumber: ipaNumber(dto.ipaNumber),
  xsampa: ipaText(dto.xsampa),
  phonemeType: ipaText(dto.phonemeType),
  tonalValue: ipaText(dto.tonalValue),
  phoneticNotes: ipaText(dto.phoneticNotes),
});

export const adaptPhonemeRow = (dto: IpaPhonemeView): IpaPhonemeRow => ({
  ipa: ipaText(dto.ipa),
  ipaNumber: ipaNumber(dto.ipaNumber),
  xsampa: ipaText(dto.xsampa),
  phonemeType: ipaText(dto.phonemeType),
  manner: ipaText(dto.manner),
  place: ipaText(dto.place),
  voicing: ipaText(dto.voicing),
  nasalization: ipaText(dto.nasalization),
  length: ipaText(dto.length),
  tonalValue: ipaText(dto.tonalValue),
  phoneticNotes: ipaText(dto.phoneticNotes),
});

export const adaptGlyphRow = (dto: IpaGlyphView): IpaGlyphRow => ({
  glyph: ipaText(dto.glyph),
  letterClass: ipaText(dto.letterClass),
});

export const adaptSegmentRow = (dto: IpaSegmentView): IpaSegmentRow => ({
  seq: ipaNumber(dto.seq) ?? 0,
  symbol: ipaText(dto.symbol),
  inInventory: ipaBoolean(dto.inInventory),
});

export const adaptCheckRow = (dto: IpaCheckView): IpaCheckRow => ({
  langBcp47: ipaText(dto.langBcp47),
  phonemeId: ipaNumber(dto.phonemeId),
  ipa: ipaText(dto.ipa),
  tier: ipaText(dto.tier),
  analysis: ipaText(dto.analysis),
});

export const adaptOrthographyReportRow = (
  dto: IpaOrthographyReportView,
): IpaOrthographyReportRow => ({
  langBcp47: ipaText(dto.langBcp47),
  total: ipaNumber(dto.total) ?? 0,
  exact: ipaNumber(dto.exact) ?? 0,
  composite: ipaNumber(dto.composite) ?? 0,
  orphan: ipaNumber(dto.orphan) ?? 0,
  wellFormedPct: ipaNumber(dto.wellFormedPct) ?? 0,
});

export const adaptOrphanRow = (dto: IpaOrphanView): IpaOrphanRow => ({
  langBcp47: ipaText(dto.langBcp47),
  phonemeId: ipaNumber(dto.phonemeId),
  ipa: ipaText(dto.ipa),
  unknownSymbols: ipaText(dto.unknownSymbols),
  decomposition: ipaText(dto.decomposition),
});

export const adaptCoverageRow = (dto: IpaCoverageView): IpaCoverageRow => ({
  glyph: ipaText(dto.glyph),
  letterClass: ipaText(dto.letterClass),
  usedTimes: ipaNumber(dto.usedTimes) ?? 0,
});
