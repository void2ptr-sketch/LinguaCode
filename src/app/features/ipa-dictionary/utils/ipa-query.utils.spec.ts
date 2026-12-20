import type { ParamMap } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { readIpaListParam, readIpaStringParam, toggleIpaValue } from './ipa-query.utils';

const createParamMap = (params: Record<string, string | string[]>): ParamMap => {
  const get = (key: string): string | null => {
    const value = params[key];
    if (Array.isArray(value)) return value[0] ?? null;
    return value ?? null;
  };
  const getAll = (key: string): string[] => {
    const value = params[key];
    if (Array.isArray(value)) return value;
    return value ? [value] : [];
  };
  return { get, getAll } as ParamMap;
};

describe('ipa-query.utils', () => {
  describe('readIpaStringParam', () => {
    it('returns trimmed value when param exists', () => {
      const map = createParamMap({ q: '  hello  ' });
      expect(readIpaStringParam(map, 'q')).toBe('hello');
    });

    it('returns empty string when param is missing', () => {
      const map = createParamMap({});
      expect(readIpaStringParam(map, 'q')).toBe('');
    });

    it('returns empty string for null param value', () => {
      const map = createParamMap({ q: '' });
      expect(readIpaStringParam(map, 'q')).toBe('');
    });
  });

  describe('readIpaListParam', () => {
    it('returns values from repeated keys', () => {
      const map = createParamMap({ height: ['a', 'b'] });
      expect(readIpaListParam(map, 'height')).toEqual(['a', 'b']);
    });

    it('returns values from comma-separated key', () => {
      const map = createParamMap({ height: 'a,b,c' });
      expect(readIpaListParam(map, 'height')).toEqual(['a', 'b', 'c']);
    });

    it('combines repeated and comma-separated values', () => {
      const map = createParamMap({ height: ['a,b', 'c'] });
      expect(readIpaListParam(map, 'height')).toEqual(['a', 'b', 'c']);
    });

    it('trims and filters empty values', () => {
      const map = createParamMap({ height: [' a ', '', ' b ', '  '] });
      expect(readIpaListParam(map, 'height')).toEqual(['a', 'b']);
    });

    it('returns empty array when param is missing', () => {
      const map = createParamMap({});
      expect(readIpaListParam(map, 'height')).toEqual([]);
    });
  });

  describe('toggleIpaValue', () => {
    it('adds a value when not present', () => {
      const result = toggleIpaValue(['a', 'b'], 'c');
      expect(result).toEqual(['a', 'b', 'c']);
    });

    it('removes a value when present', () => {
      const result = toggleIpaValue(['a', 'b', 'c'], 'b');
      expect(result).toEqual(['a', 'c']);
    });

    it('returns a new array (immutable)', () => {
      const input = ['a', 'b'];
      const result = toggleIpaValue(input, 'c');
      expect(result).not.toBe(input);
      expect(input).toEqual(['a', 'b']);
    });

    it('works with empty array', () => {
      const result = toggleIpaValue([], 'a');
      expect(result).toEqual(['a']);
    });
  });
});
