import { normalizePalladiusAnswer } from '../../../entities/chinese';
import {
  applyToneToPinyinSyllable,
  stripPinyinTones,
} from '../../../entities/chinese/lib/tone-marks';
import type { ToneMark } from '../../../entities/phonetic/model';
import type { DictionaryScript, DictionarySearchMode } from '../types/dictionary-search.types';

const HANZI_PATTERN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u;
const LATIN_PATTERN = /[a-zü]/iu;
const CYRILLIC_PATTERN = /[а-яё]/iu;
const PINYIN_NUMBERED_SYLLABLE = /^([a-züv]+)([1-5])$/i;

/** Определяет письменность введённой строки. */
export const detectScript = (value: string): DictionaryScript => {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'empty';
  }
  if (HANZI_PATTERN.test(trimmed)) {
    return 'hanzi';
  }
  if (LATIN_PATTERN.test(trimmed)) {
    return 'latin';
  }
  if (CYRILLIC_PATTERN.test(trimmed)) {
    return 'cyrillic';
  }
  return 'other';
};

/** Возвращает количество графем-иероглифов в строке. */
export const countHanziGraphemes = (value: string): number =>
  Array.from(value.trim()).filter((char) => HANZI_PATTERN.test(char)).length;

/**
 * Нормализует пиньинь: NFC, нижний регистр, `ma1` → `mā`, `v` → `ü`.
 *
 * @remarks
 * Не изменяет строки, которые не похожи на пиньинь, — возвращает их как есть.
 */
export const normalizePinyinInput = (value: string): string =>
  value
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .split(/\s+/u)
    .filter(Boolean)
    .map((syllable) => {
      const match = PINYIN_NUMBERED_SYLLABLE.exec(syllable);
      if (!match) {
        return syllable.replace(/v/g, 'ü');
      }
      return applyToneToPinyinSyllable(match[1], Number(match[2]) as ToneMark);
    })
    .join(' ');

/**
 * Строит набор запросов для поиска.
 *
 * @remarks
 * Для пиньиня отправляем и тонированную форму, и форму без тонов, чтобы
 * покрыть оба варианта индекса; результаты дедуплицируются в store.
 * Для кириллицы (система Палладия) отправляем один нормализованный запрос —
 * бэкенд сам ищет подстроку по сохранённым palladius-чтениям, игнорируя
 * регистр, `ё` и пробелы. Остальные не-пиньиньские сценарии запросов не дают.
 */
export const buildSearchQueries = (
  value: string,
  mode: DictionarySearchMode,
): { script: DictionaryScript; queries: string[] } => {
  const trimmed = value.normalize('NFC').trim();
  const script = detectScript(trimmed);

  if (!trimmed) {
    return { script, queries: [] };
  }

  if (mode === 'glyph' || mode === 'definition') {
    if (mode === 'glyph' && script === 'cyrillic') {
      return { script, queries: [] };
    }
    return { script, queries: [trimmed] };
  }

  if (script === 'cyrillic') {
    if (mode === 'auto' || mode === 'pinyin') {
      return { script, queries: [normalizePalladiusAnswer(trimmed)] };
    }
    return { script, queries: [] };
  }

  const isPinyin = mode === 'pinyin' || (mode === 'auto' && script === 'latin');

  if (!isPinyin) {
    if (script === 'hanzi') {
      return { script, queries: [trimmed] };
    }
    return { script, queries: [] };
  }

  const withTones = normalizePinyinInput(trimmed);
  const withoutTones = stripPinyinTones(withTones);
  const queries = Array.from(new Set([withTones, withoutTones].filter(Boolean)));

  return { script, queries };
};
