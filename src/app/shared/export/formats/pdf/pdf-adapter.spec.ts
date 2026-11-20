/**
 * Спецификация PdfFormatAdapter.
 *
 * @remarks
 * Проверяет контракт сериализации без реальной генерации PDF. Мокать jsPDF
 * слишком тяжело (шрифты, canvas, реальный файл), поэтому логика сборки
 * аргументов вынесена в чистую функцию {@link buildPdfGenerationRequest}.
 * `serialize()` передаёт её поля в `generatePdf()` без изменений, так что тест
 * фиксирует именно те аргументы, которые получает генератор:
 * - `CardEntry.cardId` (UUID или детерминированный fallback);
 * - `showHints`, полученный из `includeHints`.
 */

import { describe, expect, it } from 'vitest';
import { buildPdfGenerationRequest } from './pdf-adapter';

/** Собирает минимальный набор обогащённых данных для serialize(). */
function makeEnriched(options: Record<string, unknown>): Record<string, unknown> {
  return {
    course: { id: 'course-1', title: 'Тестовый курс', authoring: { idea: '' } },
    stages: [],
    lessons: [{ id: 'lesson-1', title: 'Урок 1' }],
    scenarios: [{ id: 'scenario-1', title: 'Сценарий 1' }],
    cards: [
      {
        id: 'card-uuid-1',
        kind: 'select',
        title: 'Вопрос (1/2)',
        promptKnown: 'Вопрос?',
        optionsLearning: ['a', 'b'],
        correctIndex: 0,
        lessonId: 'lesson-1',
        scenarioId: 'scenario-1',
      },
    ],
    options,
  };
}

describe('buildPdfGenerationRequest', () => {
  it('передаёт cardId карточки в CardEntry', () => {
    const request = buildPdfGenerationRequest(makeEnriched({}), { fontData: 'Zm9v' });

    expect(request.cardEntries).toHaveLength(1);
    expect(request.cardEntries[0].cardId).toBe('card-uuid-1');
  });

  it('использует детерминированный fallback cardId, если id отсутствует', () => {
    const enriched = makeEnriched({});
    const cards = enriched['cards'] as Record<string, unknown>[];
    delete cards[0]['id'];

    const request = buildPdfGenerationRequest(enriched, { fontData: 'Zm9v' });

    expect(request.cardEntries[0].cardId).toBe('card-0');
  });

  it('пробрасывает includeHints: true как showHints: true', () => {
    const request = buildPdfGenerationRequest(makeEnriched({ includeHints: true }), {
      fontData: 'Zm9v',
    });

    expect(request.options).toEqual({ fontData: 'Zm9v', showHints: true });
  });

  it('выключает showHints при includeHints: false', () => {
    const request = buildPdfGenerationRequest(makeEnriched({ includeHints: false }), {
      fontData: 'Zm9v',
    });

    expect(request.options).toEqual({ fontData: 'Zm9v', showHints: false });
  });

  it('работает без курса: заголовок и имя файла берутся из scope (program)', () => {
    const request = buildPdfGenerationRequest(
      {
        rootKind: 'program',
        scope: { kind: 'program', id: 'program-1', title: 'Программа «Основы»' },
        stages: [],
        lessons: [{ id: 'lesson-1', title: 'Урок 1' }],
        scenarios: [{ id: 'scenario-1', title: 'Сценарий 1' }],
        cards: [
          {
            id: 'card-uuid-1',
            kind: 'select',
            title: 'Вопрос (1/2)',
            promptKnown: 'Вопрос?',
            lessonId: 'lesson-1',
            scenarioId: 'scenario-1',
          },
        ],
        options: {},
      },
      { fontData: 'Zm9v' },
    );

    expect(request.documentTitle).toBe('Программа «Основы»');
    expect(request.fileName).toBe('Программа «Основы».pdf');
    expect(request.rootKind).toBe('program');
    expect(request.cardEntries).toHaveLength(1);
    expect(request.sections).toHaveLength(1);
    expect(request.sections[0].title).toBe('Урок 1');
    expect(request.sections[0].scenarios[0].title).toBe('Сценарий 1');
  });

  it('строит TOC для scenario-корня без курса', () => {
    const request = buildPdfGenerationRequest(
      {
        rootKind: 'scenario',
        scope: {
          kind: 'scenario',
          id: 'scenario-1',
          title: 'Сценарий-корень',
          ancestors: { lesson: { id: 'lesson-1', title: 'Урок-предок' } },
        },
        stages: [],
        lessons: [],
        scenarios: [{ id: 'scenario-1', title: 'Сценарий-корень' }],
        cards: [
          {
            id: 'card-uuid-1',
            kind: 'flip',
            title: 'Карточка 1',
            promptKnown: 'Карточка 1',
          },
        ],
        options: {},
      },
      { fontData: 'Zm9v' },
    );

    expect(request.documentTitle).toBe('Сценарий-корень');
    expect(request.cardEntries).toHaveLength(1);
    expect(request.cardEntries[0].lessonTitle).toBe('Урок-предок');
    expect(request.cardEntries[0].scenarioTitle).toBe('Сценарий-корень');
    expect(request.sections).toHaveLength(1);
    expect(request.sections[0].scenarios[0].anchorKey).toBe('scenario:scenario-1');
  });

  it('не теряет карточку без lessonId/scenarioId и использует предков из scope', () => {
    const request = buildPdfGenerationRequest(
      {
        rootKind: 'card',
        scope: {
          kind: 'card',
          id: 'card-1',
          title: 'Одинокая карточка',
          ancestors: {
            lesson: { id: 'lesson-1', title: 'Урок-предок' },
            scenario: { id: 'scenario-1', title: 'Сценарий-предок' },
          },
        },
        stages: [],
        lessons: [],
        scenarios: [],
        cards: [
          {
            id: 'card-1',
            kind: 'flip',
            title: 'Одинокая карточка',
            promptKnown: 'Одинокая карточка',
          },
        ],
        options: {},
      },
      { fontData: 'Zm9v' },
    );

    expect(request.cardEntries).toHaveLength(1);
    expect(request.cardEntries[0].lessonTitle).toBe('Урок-предок');
    expect(request.cardEntries[0].scenarioTitle).toBe('Сценарий-предок');
    expect(request.sections).toHaveLength(1);
    expect(request.sections[0].scenarios[0].cards).toHaveLength(1);
  });

  it('генерирует TOC с хотя бы одной строкой для scenario-корня без карточек (criteria)', () => {
    const request = buildPdfGenerationRequest(
      {
        rootKind: 'scenario',
        scope: { kind: 'scenario', id: 'scenario-1', title: 'Criteria-сценарий' },
        stages: [],
        lessons: [],
        scenarios: [{ id: 'scenario-1', title: 'Criteria-сценарий' }],
        cards: [],
        options: {},
      },
      { fontData: 'Zm9v' },
    );

    expect(request.cardEntries).toHaveLength(0);
    expect(request.sections).toHaveLength(1);
    expect(request.sections[0].scenarios).toHaveLength(1);
    expect(request.sections[0].scenarios[0].title).toBe('Criteria-сценарий');
  });

  it('санитизирует имя файла из заголовка документа', () => {
    const request = buildPdfGenerationRequest(
      {
        rootKind: 'lesson',
        documentTitle: 'Урок 1/2: "Введение?"',
        stages: [],
        lessons: [],
        scenarios: [],
        cards: [],
        options: {},
      },
      { fontData: 'Zm9v' },
    );

    expect(request.fileName).toBe('Урок 1 2 Введение.pdf');
  });
});
