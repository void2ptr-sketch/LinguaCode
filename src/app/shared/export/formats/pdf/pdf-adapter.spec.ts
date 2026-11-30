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
import { buildPdfGenerationRequest, sanitizePdfFileName } from './pdf-adapter';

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

  it('возвращает "export" для пустого заголовка файла', () => {
    expect(sanitizePdfFileName('')).toBe('export');
  });

  it('возвращает "export" для строки с только недопустимыми символами', () => {
    expect(sanitizePdfFileName('\\/:*?"<>|')).toBe('export');
  });

  it('фильтрует невалидные карточки (null)', () => {
    const enriched = makeEnriched({});
    const cards = enriched['cards'] as Record<string, unknown>[];
    cards.push(null as unknown as Record<string, unknown>);
    cards.push(undefined as unknown as Record<string, unknown>);
    cards.push('not-an-object' as unknown as Record<string, unknown>);

    const request = buildPdfGenerationRequest(enriched, { fontData: 'Zm9v' });
    expect(request.cardEntries).toHaveLength(1);
  });

  it('фильтрует карточки без поля kind', () => {
    const enriched = makeEnriched({});
    const cards = enriched['cards'] as Record<string, unknown>[];
    cards.push({ id: 'no-kind', title: 'No kind' });

    const request = buildPdfGenerationRequest(enriched, { fontData: 'Zm9v' });
    expect(request.cardEntries).toHaveLength(1);
  });

  it('извлекает вопрос из title когда promptKnown пустой', () => {
    const enriched = makeEnriched({});
    const cards = enriched['cards'] as Record<string, unknown>[];
    cards[0]['promptKnown'] = '';

    const request = buildPdfGenerationRequest(enriched, { fontData: 'Zm9v' });
    expect(request.cardEntries[0].cardTitle).toBe('Вопрос');
  });

  it('использует title целиком когда нет паттерна (X/Y)', () => {
    const enriched = makeEnriched({});
    const cards = enriched['cards'] as Record<string, unknown>[];
    cards[0]['promptKnown'] = '';
    cards[0]['title'] = 'Просто вопрос без номера';

    const request = buildPdfGenerationRequest(enriched, { fontData: 'Zm9v' });
    expect(request.cardEntries[0].cardTitle).toBe('Просто вопрос без номера');
  });

  it('использует documentTitle из enriched когда он задан', () => {
    const request = buildPdfGenerationRequest(
      {
        ...makeEnriched({}),
        documentTitle: 'Явный заголовок',
      },
      { fontData: 'Zm9v' },
    );
    expect(request.documentTitle).toBe('Явный заголовок');
  });

  it('использует fallback cardId когда id пустая строка', () => {
    const enriched = makeEnriched({});
    const cards = enriched['cards'] as Record<string, unknown>[];
    cards[0]['id'] = '';

    const request = buildPdfGenerationRequest(enriched, { fontData: 'Zm9v' });
    expect(request.cardEntries[0].cardId).toBe('card-0');
  });

  it('использует promptKnown когда он задан', () => {
    const enriched = makeEnriched({});
    const cards = enriched['cards'] as Record<string, unknown>[];
    cards[0]['promptKnown'] = 'Мой вопрос';

    const request = buildPdfGenerationRequest(enriched, { fontData: 'Zm9v' });
    expect(request.cardEntries[0].cardTitle).toBe('Мой вопрос');
  });

  it('использует scope ancestors.lesson.title как fallback', () => {
    const request = buildPdfGenerationRequest(
      {
        rootKind: 'lesson',
        scope: {
          kind: 'lesson',
          id: 'lesson-1',
          title: 'Урок из scope',
          ancestors: { scenario: { id: 's1', title: 'Сценарий из scope' } },
        },
        stages: [],
        lessons: [],
        scenarios: [],
        cards: [
          {
            id: 'card-1',
            kind: 'flip',
            title: 'Card',
            promptKnown: 'Card',
          },
        ],
        options: {},
      },
      { fontData: 'Zm9v' },
    );
    expect(request.cardEntries[0].lessonTitle).toBe('Урок из scope');
    expect(request.cardEntries[0].scenarioTitle).toBe('Сценарий из scope');
  });

  it('использует root title когда нет documentTitle и scope', () => {
    const request = buildPdfGenerationRequest(
      {
        rootKind: 'course',
        root: { title: 'Root Title' },
        stages: [],
        lessons: [],
        scenarios: [],
        cards: [],
        options: {},
      },
      { fontData: 'Zm9v' },
    );
    expect(request.documentTitle).toBe('Root Title');
  });
});
