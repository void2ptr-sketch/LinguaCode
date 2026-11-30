/**
 * Спецификация node-scoped имени JSON-файла.
 */

import { describe, expect, it } from 'vitest';

import { getExportFileName, getScopedJsonFileName, slugifyFileName } from './json-serializers';

const DATE = new Date('2026-11-20T12:00:00.000Z');

describe('getScopedJsonFileName', () => {
  it('использует slug корневой сущности в приоритете', () => {
    const name = getScopedJsonFileName(
      { kind: 'course', id: 'course-1', title: 'Курс ZH A1' },
      { id: 'course-1', slug: 'course-zh-a1', title: 'Курс ZH A1' },
      DATE,
    );

    expect(name).toBe('course-course-zh-a1-20261120.json');
  });

  it('строит ASCII-slug из title, если slug отсутствует', () => {
    const name = getScopedJsonFileName(
      { kind: 'lesson', id: 'lesson-1', title: 'Lesson ZH Greetings' },
      { id: 'lesson-1', title: 'Lesson ZH Greetings' },
      DATE,
    );

    expect(name).toBe('lesson-lesson-zh-greetings-20261120.json');
  });

  it('использует санитизированный id, если slug и ASCII-title пусты', () => {
    const name = getScopedJsonFileName(
      { kind: 'scenario', id: 'Scenario_1', title: 'Сценарий' },
      { id: 'Scenario_1', title: 'Сценарий' },
      DATE,
    );

    expect(name).toBe('scenario-scenario-1-20261120.json');
  });

  it('fallback export, если всё пусто', () => {
    const name = getScopedJsonFileName(
      { kind: 'card', id: '', title: '' },
      { id: '', title: '' },
      DATE,
    );

    expect(name).toBe('card-export-20261120.json');
  });

  it('поддерживает v4 scope с ref вместо id', () => {
    const name = getScopedJsonFileName(
      { kind: 'program', ref: 'p0', title: 'Program' },
      { ref: 'p0', title: 'Program' },
      DATE,
    );

    expect(name).toBe('program-program-20261120.json');
  });

  it('форматирует дату как YYYYMMDD в UTC', () => {
    const name = getScopedJsonFileName(
      { kind: 'program', id: 'program-1', title: 'Program' },
      { id: 'program-1', slug: 'program-1' },
      new Date('2026-01-02T23:59:59.000Z'),
    );

    expect(name).toBe('program-program-1-20260102.json');
  });
});

describe('slugifyFileName', () => {
  it('lowercase, [a-z0-9-], схлопывает дефисы и обрезает до 48 символов', () => {
    expect(slugifyFileName('  Course ZH A1  ')).toBe('course-zh-a1');
    expect(slugifyFileName('a'.repeat(60))).toHaveLength(48);
    expect(slugifyFileName('Курс')).toBe('');
  });
});

describe('getExportFileName (v1/v2/v3/v4)', () => {
  it('сохраняет прежнее поведение', () => {
    expect(getExportFileName('v1', 'export')).toMatch(/^export-v1-\d{8}\.json$/);
    expect(getExportFileName('v2', 'export')).toMatch(/^export-\d{8}\.json$/);
    expect(getExportFileName('v3', 'export')).toMatch(/^export-\d{8}\.json$/);
    expect(getExportFileName('v4', 'export')).toMatch(/^export-\d{8}\.json$/);
  });
});
