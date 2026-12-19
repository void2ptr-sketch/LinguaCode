import { describe, expect, it } from 'vitest';
import { buildRoute, getEntityLabel } from './entity-route.mapper';

describe('entity-route.mapper', () => {
  describe('buildRoute', () => {
    it('should build CARD route', () => {
      expect(buildRoute('CARD', '42')).toBe('/learn/card/42');
    });

    it('should build SCENARIO route', () => {
      expect(buildRoute('SCENARIO', 'abc')).toBe('/learn/scenario/abc');
    });

    it('should build LESSON route', () => {
      expect(buildRoute('LESSON', 123)).toBe('/learn/lesson/123');
    });

    it('should build COURSE route', () => {
      expect(buildRoute('COURSE', 'xyz')).toBe('/learn/course/xyz');
    });

    it('should build PROGRAM route', () => {
      expect(buildRoute('PROGRAM', 'prog-1')).toBe('/learn/program/prog-1');
    });

    it('should return null for unknown entity type', () => {
      expect(buildRoute('UNKNOWN', '42')).toBe(null);
    });

    it('should return null for null entityId', () => {
      expect(buildRoute('CARD', null)).toBe(null);
    });

    it('should return null for empty entityId', () => {
      expect(buildRoute('CARD', '')).toBe(null);
    });

    it('should return null for zero entityId', () => {
      expect(buildRoute('CARD', 0 as never)).toBe(null);
    });
  });

  describe('getEntityLabel', () => {
    it('should return known labels', () => {
      expect(getEntityLabel('CARD')).toBe('Карточка');
      expect(getEntityLabel('SCENARIO')).toBe('Сценарий');
      expect(getEntityLabel('LESSON')).toBe('Урок');
      expect(getEntityLabel('COURSE')).toBe('Курс');
      expect(getEntityLabel('PROGRAM')).toBe('Программа');
    });

    it('should return entityType for unknown types', () => {
      expect(getEntityLabel('UNKNOWN')).toBe('UNKNOWN');
      expect(getEntityLabel('APP')).toBe('APP');
    });
  });
});
