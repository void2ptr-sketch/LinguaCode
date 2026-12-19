import { describe, expect, it } from 'vitest';

import { matchesIpaFilter, uniqueIpaValues } from './ipa-filter.utils';

type TestRow = {
  height: string;
  backness: string;
  roundedness: string;
};

const rows: TestRow[] = [
  { height: 'Верхний', backness: 'Передний', roundedness: 'Огубленный' },
  { height: 'Верхний', backness: 'Передний', roundedness: 'Неогубленный' },
  { height: 'Средний', backness: 'Средний', roundedness: 'Неогубленный' },
  { height: 'Нижний', backness: 'Задний', roundedness: 'Огубленный' },
  { height: '', backness: 'Задний', roundedness: '' },
];

describe('ipa-filter.utils', () => {
  describe('uniqueIpaValues', () => {
    it('returns sorted unique non-empty values for a field', () => {
      const heights = uniqueIpaValues(rows, (r) => r.height);
      expect(heights).toEqual(['Верхний', 'Нижний', 'Средний']);
    });

    it('excludes empty values', () => {
      const roundedness = uniqueIpaValues(rows, (r) => r.roundedness);
      expect(roundedness).not.toContain('');
      expect(roundedness).toEqual(['Неогубленный', 'Огубленный']);
    });

    it('deduplicates identical values', () => {
      const backness = uniqueIpaValues(rows, (r) => r.backness);
      expect(backness).toEqual(['Задний', 'Передний', 'Средний']);
    });

    it('returns an empty array for empty items', () => {
      type EmptyRow = { height: string };
      expect(uniqueIpaValues<EmptyRow>([], (r) => r.height)).toEqual([]);
    });

    it('trims whitespace before deduplication', () => {
      const items = [{ label: ' A ' }, { label: 'A' }, { label: ' B ' }] as { label: string }[];
      const result = uniqueIpaValues(items, (i) => i.label);
      expect(result).toEqual(['A', 'B']);
    });
  });

  describe('matchesIpaFilter', () => {
    it('returns true when selected array is empty', () => {
      expect(matchesIpaFilter('Верхний', [])).toBe(true);
      expect(matchesIpaFilter('', [])).toBe(true);
    });

    it('returns true when value is in the selected set', () => {
      expect(matchesIpaFilter('Верхний', ['Верхний', 'Нижний'])).toBe(true);
    });

    it('returns false when value is not in the selected set', () => {
      expect(matchesIpaFilter('Средний', ['Верхний', 'Нижний'])).toBe(false);
    });

    it('is case-sensitive', () => {
      expect(matchesIpaFilter('Верхний', ['верхний'])).toBe(false);
    });
  });
});
