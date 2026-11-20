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
});
