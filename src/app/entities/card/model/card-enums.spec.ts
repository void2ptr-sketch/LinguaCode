import { describe, expect, it } from 'vitest';
import {
  isCardKind,
  isCardDifficulty,
  normalizeCardKind,
  normalizeCardDifficulty,
} from './card-enums';

describe('card-enums', () => {
  describe('isCardKind', () => {
    it('should recognize valid card kinds', () => {
      expect(isCardKind('select')).toBe(true);
      expect(isCardKind('code-select')).toBe(true);
      expect(isCardKind('memory')).toBe(true);
      expect(isCardKind('draw')).toBe(true);
      expect(isCardKind('code-trace')).toBe(true);
    });

    it('should reject invalid card kinds', () => {
      expect(isCardKind('')).toBe(false);
      expect(isCardKind('invalid')).toBe(false);
      expect(isCardKind(123 as never)).toBe(false);
      expect(isCardKind(null as never)).toBe(false);
      expect(isCardKind(undefined as never)).toBe(false);
    });
  });

  describe('isCardDifficulty', () => {
    it('should recognize valid difficulties', () => {
      expect(isCardDifficulty('beginner')).toBe(true);
      expect(isCardDifficulty('intermediate')).toBe(true);
      expect(isCardDifficulty('advanced')).toBe(true);
      expect(isCardDifficulty('expert')).toBe(true);
    });

    it('should reject invalid difficulties', () => {
      expect(isCardDifficulty('')).toBe(false);
      expect(isCardDifficulty('hard')).toBe(false);
      expect(isCardDifficulty(123 as never)).toBe(false);
    });
  });

  describe('normalizeCardKind', () => {
    it('should normalize backend UPPER_CASE to lowercase', () => {
      expect(normalizeCardKind('SELECT')).toBe('select');
      expect(normalizeCardKind('CODE_SELECT')).toBe('code-select');
      expect(normalizeCardKind('MEMORY')).toBe('memory');
      expect(normalizeCardKind('CODE_TRACE')).toBe('code-trace');
    });

    it('should pass through already-normalized values', () => {
      expect(normalizeCardKind('select')).toBe('select');
      expect(normalizeCardKind('draw')).toBe('draw');
    });

    it('should handle values with underscores', () => {
      expect(normalizeCardKind('code_select')).toBe('code-select');
    });

    it('should handle values with extra whitespace', () => {
      expect(normalizeCardKind('  select  ')).toBe('select');
    });

    it('should return undefined for unknown values', () => {
      expect(normalizeCardKind('unknown')).toBe(undefined);
      expect(normalizeCardKind('')).toBe(undefined);
    });

    it('should return undefined for non-string values', () => {
      expect(normalizeCardKind(123 as never)).toBe(undefined);
      expect(normalizeCardKind(null as never)).toBe(undefined);
      expect(normalizeCardKind(undefined as never)).toBe(undefined);
    });
  });

  describe('normalizeCardDifficulty', () => {
    it('should normalize backend UPPER_CASE to lowercase', () => {
      expect(normalizeCardDifficulty('BEGINNER')).toBe('beginner');
      expect(normalizeCardDifficulty('EXPERT')).toBe('expert');
    });

    it('should pass through already-normalized values', () => {
      expect(normalizeCardDifficulty('beginner')).toBe('beginner');
    });

    it('should return undefined for unknown values', () => {
      expect(normalizeCardDifficulty('unknown')).toBe(undefined);
    });

    it('should return undefined for non-string values', () => {
      expect(normalizeCardDifficulty(123 as never)).toBe(undefined);
      expect(normalizeCardDifficulty(null as never)).toBe(undefined);
    });
  });
});
