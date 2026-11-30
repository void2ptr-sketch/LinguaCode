/**
 * Спецификация утилит упорядочивания и нормализации ID.
 */

import { describe, expect, it } from 'vitest';

import { orderEntitiesByIds, sameEntityId, toStringIds } from './entity-ordering';

type Item = { id: string | number; order?: number };

describe('toStringIds', () => {
  it('приводит числовые ID к строкам', () => {
    expect(toStringIds([1, '2', 3])).toEqual(['1', '2', '3']);
  });

  it('разбирает comma-separated строку', () => {
    expect(toStringIds('1, 2,3')).toEqual(['1', '2', '3']);
  });

  it('разбирает JSON-строку с массивом', () => {
    expect(toStringIds('[1,"2",3]')).toEqual(['1', '2', '3']);
  });

  it('возвращает пустой массив для null/undefined/пустой строки', () => {
    expect(toStringIds(null)).toEqual([]);
    expect(toStringIds(undefined)).toEqual([]);
    expect(toStringIds('')).toEqual([]);
  });
});

describe('sameEntityId', () => {
  it('сравнивает числовые и строковые ID без учёта типа', () => {
    expect(sameEntityId(4, '4')).toBe(true);
    expect(sameEntityId('4', 4)).toBe(true);
    expect(sameEntityId(4, 5)).toBe(false);
  });
});

describe('orderEntitiesByIds', () => {
  it('ставит явные ID первыми в заданном порядке', () => {
    const entities: Item[] = [
      { id: 'a', order: 0 },
      { id: 'b', order: 1 },
      { id: 'c', order: 2 },
    ];

    expect(orderEntitiesByIds(entities, ['c', 'a']).map((item) => item.id)).toEqual([
      'c',
      'a',
      'b',
    ]);
  });

  it('дописывает extras по order, затем по исходному индексу, без дублей', () => {
    const entities: Item[] = [
      { id: 'extra-late', order: 20 },
      { id: 'explicit', order: 10 },
      { id: 'extra-early', order: 5 },
      { id: 'explicit', order: 10 },
    ];

    expect(orderEntitiesByIds(entities, ['explicit']).map((item) => item.id)).toEqual([
      'explicit',
      'extra-early',
      'extra-late',
    ]);
  });

  it('нормализует числовые ID и предпочтительные ID', () => {
    const entities: Item[] = [
      { id: 1, order: 0 },
      { id: 2, order: 1 },
    ];

    expect(orderEntitiesByIds(entities, ['2']).map((item) => item.id)).toEqual([2, 1]);
  });
});
