import {
  normalizeCardDraft,
  normalizeCodeSelectCardDraft,
  normalizeDrawCardDraft,
  normalizeKeyboardCardDraft,
  normalizeMemoryCardDraft,
  normalizeReadingCardDraft,
  normalizeSelectCardDraft,
  normalizeSoundCardDraft,
  normalizeTimedCardDraft,
  cardValidationErrorMessage,
  cardDraftTabIssues,
} from './card-validation.utils';
import type { BackendCardDto, CardKind } from '../../../../entities/card/model';
import { CardBackendAdapter } from '../../../../entities/card/model';
import { emptyLexemeCardDraft, emptyMemoryPairDraft, emptyOptionLexemes } from '../../types';
import { emptyLexemeDraftFields } from '../../../../entities/chinese/lib/phonetics/lexeme-draft.utils';
import { cardToDraft } from '../draft/card-draft.utils';

describe('card-validation.utils', () => {
  const appearance = { theme: 'azure-blue', fontSize: 'md' as const };
  const lexemeDraft = emptyLexemeCardDraft();

  it('should normalize valid select card draft', () => {
    const card = normalizeSelectCardDraft(
      {
        kind: 'select',
        title: 'Тест',
        direction: 'known-to-learning',
        promptKnown: 'Вопрос?',
        optionsLearning: ['A', 'B'],
        optionsKnown: ['Answer A', 'Answer B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      },
      'card-1',
    );

    expect(card?.kind).toBe('select');
    expect(card?.title).toBe('Тест');
  });

  it('should normalize valid code-select card draft', () => {
    const card = normalizeCodeSelectCardDraft(
      {
        kind: 'code-select',
        title: 'Perl snippet',
        caption: 'Что выведет код?',
        prompt: { language: 'perl', code: 'print 1;' },
        options: [
          { language: 'perl', code: '1' },
          { language: 'perl', code: '0' },
        ],
        correctIndex: 0,
        appearance,
      },
      'code-1',
    );

    expect(card?.kind).toBe('code-select');
    expect(card?.prompt.code).toBe('print 1;');
    expect(card?.options.length).toBe(2);
  });

  it('should preserve prompt lexeme in select card', () => {
    const card = normalizeSelectCardDraft(
      {
        kind: 'select',
        title: 'Китайский',
        direction: 'known-to-learning',
        promptKnown: 'Привет',
        optionsLearning: ['你好', '谢谢'],
        optionsKnown: ['Hello', 'Thank you'],
        optionsLexemes: [
          {
            primary: '你好',
            script: 'hani',
            pinyin: 'nǐ hǎo',
            zhuyin: '',
            palladius: 'ни хао',
            ipa: '',
            audioUrl: '',
            acceptedReadings: '',
          },
          emptyLexemeDraftFields('hani'),
        ],
        correctIndex: 0,
        appearance,
        promptLexeme: {
          primary: '你好',
          script: 'hani',
          pinyin: 'nǐ hǎo',
          zhuyin: '',
          palladius: '',
          ipa: '',
          audioUrl: '',
          acceptedReadings: '',
        },
        audioUrl: '',
      },
      'card-zh',
    );

    expect(card?.promptLexeme?.primary).toBe('你好');
    expect(card?.optionsLexemes?.[0]?.palladius).toBe('ни хао');
  });

  it('should normalize memory card draft', () => {
    const pair = { ...emptyMemoryPairDraft(), known: 'A', learning: 'B' };
    const card = normalizeMemoryCardDraft(
      {
        kind: 'memory',
        title: 'Пары',
        promptKnown: 'Найдите пары',
        pairs: [pair],
        appearance,
        ...lexemeDraft,
      },
      'memory-1',
    );

    expect(card?.kind).toBe('memory');
    expect(card?.pairs.length).toBe(1);
  });

  it('should normalize keyboard card draft', () => {
    const card = normalizeKeyboardCardDraft(
      {
        kind: 'keyboard',
        title: 'Ввод',
        direction: 'known-to-learning',
        promptKnown: 'Введите ответ',
        acceptedAnswersKnown: ['hello'],
        appearance,
        ...lexemeDraft,
      },
      'keyboard-1',
    );

    expect(card?.acceptedAnswersKnown).toEqual(['hello']);
  });

  it('should reject timed card with short limit', () => {
    const card = normalizeTimedCardDraft(
      {
        kind: 'timed',
        title: 'Timer',
        direction: 'known-to-learning',
        promptKnown: 'Q?',
        optionsLearning: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        timeLimitSec: 2,
        appearance,
        ...lexemeDraft,
      },
      'timed-1',
    );

    expect(card).toBeNull();
  });

  it('should reject timed card with long limit', () => {
    const card = normalizeTimedCardDraft(
      {
        kind: 'timed',
        title: 'Timer',
        direction: 'known-to-learning',
        promptKnown: 'Q?',
        optionsLearning: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        timeLimitSec: 700,
        appearance,
        ...lexemeDraft,
      },
      'timed-1',
    );

    expect(card).toBeNull();
  });

  it('should accept timed card with valid limit', () => {
    const card = normalizeTimedCardDraft(
      {
        kind: 'timed',
        title: 'Timer',
        direction: 'known-to-learning',
        promptKnown: 'Q?',
        optionsLearning: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        timeLimitSec: 60,
        appearance,
        ...lexemeDraft,
      },
      'timed-1',
    );

    expect(card?.kind).toBe('timed');
    expect(card?.timeLimitSec).toBe(60);
  });

  it('should round time limit to nearest integer', () => {
    const card = normalizeTimedCardDraft(
      {
        kind: 'timed',
        title: 'Timer',
        direction: 'known-to-learning',
        promptKnown: 'Q?',
        optionsLearning: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        timeLimitSec: 59.6,
        appearance,
        ...lexemeDraft,
      },
      'timed-1',
    );

    expect(card?.timeLimitSec).toBe(60);
  });

  // ── Select Card rejection cases ──

  it('should reject select card with missing title', () => {
    const card = normalizeSelectCardDraft(
      {
        kind: 'select',
        title: '',
        direction: 'known-to-learning',
        promptKnown: 'Вопрос?',
        optionsLearning: ['A', 'B'],
        optionsKnown: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      },
      'card-1',
    );

    expect(card).toBeNull();
  });

  it('should reject select card with invalid correct index', () => {
    const card = normalizeSelectCardDraft(
      {
        kind: 'select',
        title: 'Тест',
        direction: 'known-to-learning',
        promptKnown: 'Вопрос?',
        optionsLearning: ['A', 'B'],
        optionsKnown: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 5,
        appearance,
        ...lexemeDraft,
      },
      'card-1',
    );

    expect(card).toBeNull();
  });

  it('should reject select card with too few options', () => {
    const card = normalizeSelectCardDraft(
      {
        kind: 'select',
        title: 'Тест',
        direction: 'known-to-learning',
        promptKnown: 'Вопрос?',
        optionsLearning: ['A'],
        optionsKnown: ['A'],
        optionsLexemes: emptyOptionLexemes(1),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      },
      'card-1',
    );

    expect(card).toBeNull();
  });

  it('should reject select card with too many options', () => {
    const card = normalizeSelectCardDraft(
      {
        kind: 'select',
        title: 'Тест',
        direction: 'known-to-learning',
        promptKnown: 'Вопрос?',
        optionsLearning: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'],
        optionsKnown: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'],
        optionsLexemes: emptyOptionLexemes(9),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      },
      'card-1',
    );

    expect(card).toBeNull();
  });

  // ── Code-Select Card rejection cases ──

  it('should reject code-select with missing title', () => {
    const card = normalizeCodeSelectCardDraft(
      {
        kind: 'code-select',
        title: '',
        caption: 'Caption',
        prompt: { language: 'perl', code: 'print 1;' },
        options: [
          { language: 'perl', code: '1' },
          { language: 'perl', code: '0' },
        ],
        correctIndex: 0,
        appearance,
      },
      'code-1',
    );

    expect(card).toBeNull();
  });

  it('should reject code-select with invalid correct index', () => {
    const card = normalizeCodeSelectCardDraft(
      {
        kind: 'code-select',
        title: 'Test',
        caption: 'Caption',
        prompt: { language: 'perl', code: 'print 1;' },
        options: [
          { language: 'perl', code: '1' },
          { language: 'perl', code: '0' },
        ],
        correctIndex: 5,
        appearance,
      },
      'code-1',
    );

    expect(card).toBeNull();
  });

  it('should reject code-select with too few code blocks', () => {
    const card = normalizeCodeSelectCardDraft(
      {
        kind: 'code-select',
        title: 'Test',
        caption: 'Caption',
        prompt: { language: 'perl', code: 'print 1;' },
        options: [{ language: 'perl', code: '1' }],
        correctIndex: 0,
        appearance,
      },
      'code-1',
    );

    expect(card).toBeNull();
  });

  it('should reject code-select with empty code block', () => {
    const card = normalizeCodeSelectCardDraft(
      {
        kind: 'code-select',
        title: 'Test',
        caption: 'Caption',
        prompt: { language: 'perl', code: 'print 1;' },
        options: [
          { language: 'perl', code: '' },
          { language: 'perl', code: '0' },
        ],
        correctIndex: 0,
        appearance,
      },
      'code-1',
    );

    expect(card).toBeNull();
  });

  // ── Memory Card rejection cases ──

  it('should reject memory card with missing title', () => {
    const card = normalizeMemoryCardDraft(
      {
        kind: 'memory',
        title: '',
        promptKnown: 'Найдите пары',
        pairs: [{ ...emptyMemoryPairDraft(), known: 'A', learning: 'B' }],
        appearance,
        ...lexemeDraft,
      },
      'memory-1',
    );

    expect(card).toBeNull();
  });

  it('should reject memory card with too few pairs', () => {
    const card = normalizeMemoryCardDraft(
      {
        kind: 'memory',
        title: 'Test',
        promptKnown: 'Pairs',
        pairs: [],
        appearance,
        ...lexemeDraft,
      },
      'memory-1',
    );

    expect(card).toBeNull();
  });

  it('should filter out empty pairs in memory card', () => {
    const card = normalizeMemoryCardDraft(
      {
        kind: 'memory',
        title: 'Test',
        promptKnown: 'Pairs',
        pairs: [
          { ...emptyMemoryPairDraft(), known: 'A', learning: 'B' },
          { ...emptyMemoryPairDraft(), known: '', learning: 'X' },
        ],
        appearance,
        ...lexemeDraft,
      },
      'memory-1',
    );

    expect(card?.pairs.length).toBe(1);
  });

  // ── Keyboard Card rejection cases ──

  it('should reject keyboard card with missing title', () => {
    const card = normalizeKeyboardCardDraft(
      {
        kind: 'keyboard',
        title: '',
        direction: 'known-to-learning',
        promptKnown: 'Введите ответ',
        acceptedAnswersKnown: ['hello'],
        appearance,
        ...lexemeDraft,
      },
      'keyboard-1',
    );

    expect(card).toBeNull();
  });

  it('should accept keyboard card with minimum answers (1)', () => {
    const card = normalizeKeyboardCardDraft(
      {
        kind: 'keyboard',
        title: 'Test',
        direction: 'known-to-learning',
        promptKnown: 'Answer',
        acceptedAnswersKnown: ['hello'],
        appearance,
        ...lexemeDraft,
      },
      'keyboard-1',
    );

    expect(card?.acceptedAnswersKnown).toEqual(['hello']);
  });

  it('should reject keyboard card with too many answers', () => {
    const card = normalizeKeyboardCardDraft(
      {
        kind: 'keyboard',
        title: 'Test',
        direction: 'known-to-learning',
        promptKnown: 'Answer',
        acceptedAnswersKnown: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'],
        appearance,
        ...lexemeDraft,
      },
      'keyboard-1',
    );

    expect(card).toBeNull();
  });

  it('should preserve non-auto answerMode in keyboard card', () => {
    const card = normalizeKeyboardCardDraft(
      {
        kind: 'keyboard',
        title: 'Test',
        direction: 'known-to-learning',
        promptKnown: 'Answer',
        acceptedAnswersKnown: ['hello', 'world'],
        answerMode: 'pinyin',
        appearance,
        ...lexemeDraft,
      },
      'keyboard-1',
    );

    expect(card?.answerMode).toBe('pinyin');
  });

  it('should not include answerMode when it is auto', () => {
    const card = normalizeKeyboardCardDraft(
      {
        kind: 'keyboard',
        title: 'Test',
        direction: 'known-to-learning',
        promptKnown: 'Answer',
        acceptedAnswersKnown: ['hello', 'world'],
        answerMode: 'auto',
        appearance,
        ...lexemeDraft,
      },
      'keyboard-1',
    );

    expect(card?.answerMode).toBeUndefined();
  });

  it('should preserve audioUrl in keyboard card when provided', () => {
    const card = normalizeKeyboardCardDraft(
      {
        kind: 'keyboard',
        title: 'Test',
        direction: 'known-to-learning',
        promptKnown: 'Answer',
        acceptedAnswersKnown: ['hello', 'world'],
        appearance,
        ...lexemeDraft,
        audioUrl: 'https://example.com/audio.mp3',
      },
      'keyboard-1',
    );

    expect(card?.audioUrl).toBe('https://example.com/audio.mp3');
  });

  // ── normalizeCardDraft dispatcher ──

  it('should route to correct normalizer based on kind', () => {
    const card = normalizeCardDraft(
      {
        kind: 'select',
        title: 'Test',
        direction: 'known-to-learning',
        promptKnown: 'Q?',
        optionsLearning: ['A', 'B'],
        optionsKnown: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      },
      'card-1',
    );

    expect(card?.kind).toBe('select');
  });

  it('should return null for invalid select draft via dispatcher', () => {
    const card = normalizeCardDraft(
      {
        kind: 'select',
        title: '',
        direction: 'known-to-learning',
        promptKnown: 'Q?',
        optionsLearning: ['A', 'B'],
        optionsKnown: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      },
      'card-1',
    );

    expect(card).toBeNull();
  });

  // ── cardValidationErrorMessage ──

  it('should return error message for each card kind', () => {
    const kinds: CardKind[] = [
      'memory',
      'keyboard',
      'draw',
      'timed',
      'sound',
      'symbol',
      'select',
      'code-select',
      'reading',
      'tone',
      'flip',
      'cloze',
      'code-trace',
    ];

    kinds.forEach((kind) => {
      const message = cardValidationErrorMessage(kind);
      expect(message).toBeTruthy();
      expect(typeof message).toBe('string');
      expect(message.length).toBeGreaterThan(0);
    });
  });

  it('should return specific message for memory card', () => {
    expect(cardValidationErrorMessage('memory')).toBe(
      'Проверьте название, подсказку и пары (минимум одна пара)',
    );
  });

  it('should return specific message for timed card', () => {
    expect(cardValidationErrorMessage('timed')).toContain('5–600 сек');
  });

  // ── Edge cases ──

  it('should handle courseId/lessonId/scenarioId as undefined when falsy', () => {
    const card = normalizeSelectCardDraft(
      {
        kind: 'select',
        title: 'Test',
        direction: 'known-to-learning',
        promptKnown: 'Q?',
        optionsLearning: ['A', 'B'],
        optionsKnown: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
        courseId: undefined,
        lessonId: undefined,
        scenarioId: '',
      },
      'card-1',
    );

    expect(card?.courseId).toBeUndefined();
    expect(card?.lessonId).toBeUndefined();
    expect(card?.scenarioId).toBeUndefined();
  });

  it('should include courseId/lessonId/scenarioId when provided', () => {
    const card = normalizeSelectCardDraft(
      {
        kind: 'select',
        title: 'Test',
        direction: 'known-to-learning',
        promptKnown: 'Q?',
        optionsLearning: ['A', 'B'],
        optionsKnown: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
        courseId: 'course-1',
        lessonId: 'lesson-1',
        scenarioId: 'scenario-1',
      },
      'card-1',
    );

    expect(card?.courseId).toBe('course-1');
    expect(card?.lessonId).toBe('lesson-1');
    expect(card?.scenarioId).toBe('scenario-1');
  });

  // ── Draw Card ──

  it('should normalize valid draw card draft', () => {
    const card = normalizeDrawCardDraft(
      {
        kind: 'draw',
        title: 'Draw',
        promptKnown: 'Draw it',
        targetCharacter: '水',
        referenceHintKnown: '参考提示',
        radicalHint: '',
        strokeGuides: [],
        appearance,
        ...lexemeDraft,
      },
      'draw-1',
    );

    expect(card?.kind).toBe('draw');
    expect(card?.targetCharacter).toBe('水');
  });

  it('should reject draw card with missing title', () => {
    const card = normalizeDrawCardDraft(
      {
        kind: 'draw',
        title: '',
        promptKnown: 'Draw it',
        targetCharacter: '水',
        referenceHintKnown: '参考提示',
        radicalHint: '',
        strokeGuides: [],
        appearance,
        ...lexemeDraft,
      },
      'draw-1',
    );

    expect(card).toBeNull();
  });

  it('should accept draw card without character target', () => {
    const card = normalizeDrawCardDraft(
      {
        kind: 'draw',
        title: 'Test',
        promptKnown: 'Draw it',
        targetCharacter: '',
        referenceHintKnown: '参考提示',
        radicalHint: '',
        strokeGuides: [],
        appearance,
        ...lexemeDraft,
      },
      'draw-1',
    );

    expect(card?.kind).toBe('draw');
  });

  it('should normalize draw card with character targets', () => {
    const card = normalizeDrawCardDraft(
      {
        kind: 'draw',
        title: 'Multi',
        promptKnown: 'Draw',
        targetCharacter: '水',
        referenceHintKnown: '参考提示',
        radicalHint: '',
        strokeGuides: [],
        characterTargets: [
          { character: '水', pinyin: 'shui' },
          { character: '火', pinyin: 'huo' },
        ],
        appearance,
        ...lexemeDraft,
      },
      'draw-1',
    );

    expect(card?.kind).toBe('draw');
    expect(card?.characterTargets).toHaveLength(2);
  });

  it('should normalize draw card with hints practice mode', () => {
    const card = normalizeDrawCardDraft(
      {
        kind: 'draw',
        title: 'Hints',
        promptKnown: 'Draw with hints',
        targetCharacter: '大',
        referenceHintKnown: '参考提示',
        radicalHint: '',
        strokeGuides: [],
        practiceMode: 'hints',
        appearance,
        ...lexemeDraft,
      },
      'draw-1',
    );

    expect(card?.practiceMode).toBe('hints');
  });

  it('should preserve audioUrl in memory card when provided', () => {
    const pair = { ...emptyMemoryPairDraft(), known: 'A', learning: 'B' };
    const card = normalizeMemoryCardDraft(
      {
        kind: 'memory',
        title: 'Пары',
        promptKnown: 'Найдите пары',
        pairs: [pair],
        appearance,
        ...lexemeDraft,
        audioUrl: 'https://example.com/audio.mp3',
      },
      'memory-1',
    );

    expect(card?.audioUrl).toBe('https://example.com/audio.mp3');
  });

  it('should normalize draw card with stroke-order practice mode', () => {
    const card = normalizeDrawCardDraft(
      {
        kind: 'draw',
        title: 'Stroke order',
        promptKnown: 'Draw stroke order',
        targetCharacter: '一',
        referenceHintKnown: 'Reference',
        radicalHint: '',
        strokeGuides: [],
        practiceMode: 'stroke-order',
        appearance,
        ...lexemeDraft,
      },
      'draw-stroke',
    );

    expect(card?.practiceMode).toBe('stroke-order');
  });

  it('should normalize draw card with radicals practice mode', () => {
    const card = normalizeDrawCardDraft(
      {
        kind: 'draw',
        title: 'Radicals',
        promptKnown: 'Draw radicals',
        targetCharacter: '好',
        referenceHintKnown: 'Reference',
        radicalHint: '',
        strokeGuides: [],
        practiceMode: 'radicals',
        appearance,
        ...lexemeDraft,
      },
      'draw-radicals',
    );

    expect(card?.practiceMode).toBe('radicals');
  });

  it('should normalize draw card with tracing practice mode', () => {
    const card = normalizeDrawCardDraft(
      {
        kind: 'draw',
        title: 'Tracing',
        promptKnown: 'Draw tracing',
        targetCharacter: '大',
        referenceHintKnown: 'Reference',
        radicalHint: '',
        strokeGuides: [],
        practiceMode: 'tracing',
        appearance,
        ...lexemeDraft,
      },
      'draw-tracing',
    );

    expect(card?.practiceMode).toBe('tracing');
  });

  it('should normalize draw card with memory practice mode', () => {
    const card = normalizeDrawCardDraft(
      {
        kind: 'draw',
        title: 'Memory mode',
        promptKnown: 'Draw memory',
        targetCharacter: '人',
        referenceHintKnown: 'Reference',
        radicalHint: '',
        strokeGuides: [],
        practiceMode: 'memory',
        appearance,
        ...lexemeDraft,
      },
      'draw-memory',
    );

    expect(card?.practiceMode).toBe('memory');
  });

  // ── Sound Card ──

  it('should normalize valid sound card draft', () => {
    const card = normalizeSoundCardDraft(
      {
        kind: 'sound',
        title: 'Sound',
        direction: 'known-to-learning',
        promptKnown: 'Listen',
        audioLabelLearning: 'play',
        audioLabelLexeme: emptyLexemeDraftFields('hani'),
        optionsKnown: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      },
      'sound-1',
    );

    expect(card?.kind).toBe('sound');
  });

  it('should reject sound card with missing title', () => {
    const card = normalizeSoundCardDraft(
      {
        kind: 'sound',
        title: '',
        direction: 'known-to-learning',
        promptKnown: 'Listen',
        audioLabelLearning: 'play',
        audioLabelLexeme: emptyLexemeDraftFields('hani'),
        optionsKnown: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      },
      'sound-1',
    );

    expect(card).toBeNull();
  });

  it('should reject sound card with too few options', () => {
    const card = normalizeSoundCardDraft(
      {
        kind: 'sound',
        title: 'Test',
        direction: 'known-to-learning',
        promptKnown: 'Listen',
        audioLabelLearning: 'play',
        audioLabelLexeme: emptyLexemeDraftFields('hani'),
        optionsKnown: ['A'],
        optionsLexemes: emptyOptionLexemes(1),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      },
      'sound-1',
    );

    expect(card).toBeNull();
  });

  // ── Reading Card ──

  it('should normalize valid reading card draft', () => {
    const card = normalizeReadingCardDraft(
      {
        kind: 'reading',
        title: 'Reading',
        direction: 'known-to-learning',
        promptKnown: 'Read this',
        optionsLearning: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      },
      'reading-1',
    );

    expect(card?.kind).toBe('reading');
  });

  it('should reject reading card with missing title', () => {
    const card = normalizeReadingCardDraft(
      {
        kind: 'reading',
        title: '',
        direction: 'known-to-learning',
        promptKnown: 'Read',
        optionsLearning: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      },
      'reading-1',
    );

    expect(card).toBeNull();
  });

  it('should reject reading card with too few options', () => {
    const card = normalizeReadingCardDraft(
      {
        kind: 'reading',
        title: 'Test',
        direction: 'known-to-learning',
        promptKnown: 'Read',
        optionsLearning: ['A'],
        optionsLexemes: emptyOptionLexemes(1),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      },
      'reading-1',
    );

    expect(card).toBeNull();
  });

  it('should reject reading card with invalid correct index', () => {
    const card = normalizeReadingCardDraft(
      {
        kind: 'reading',
        title: 'Test',
        direction: 'known-to-learning',
        promptKnown: 'Read',
        optionsLearning: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 5,
        appearance,
        ...lexemeDraft,
      },
      'reading-1',
    );

    expect(card).toBeNull();
  });

  // ── Dispatcher for all kinds ──

  it('should route draw kind to draw normalizer', () => {
    const card = normalizeCardDraft(
      {
        kind: 'draw',
        title: 'Draw',
        promptKnown: 'Draw it',
        targetCharacter: '一',
        referenceHintKnown: '参考提示',
        radicalHint: '',
        strokeGuides: [],
        practiceMode: 'freehand',
        appearance,
        ...lexemeDraft,
      },
      'draw-dispatch',
    );

    expect(card?.kind).toBe('draw');
  });

  it('should route sound kind to sound normalizer', () => {
    const card = normalizeCardDraft(
      {
        kind: 'sound',
        title: 'Sound',
        direction: 'known-to-learning',
        promptKnown: 'Listen',
        audioLabelLearning: 'play',
        audioLabelLexeme: emptyLexemeDraftFields('hani'),
        optionsKnown: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      },
      'sound-dispatch',
    );

    expect(card?.kind).toBe('sound');
  });

  it('should route reading kind to reading normalizer', () => {
    const card = normalizeCardDraft(
      {
        kind: 'reading',
        title: 'Reading',
        direction: 'known-to-learning',
        promptKnown: 'Read',
        optionsLearning: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      },
      'reading-dispatch',
    );

    expect(card?.kind).toBe('reading');
  });

  it('should route flip kind to flip normalizer', () => {
    const card = normalizeCardDraft(
      {
        kind: 'flip',
        title: 'Flip',
        front: 'Привет',
        back: 'Hello',
        audioUrl: '',
        appearance,
      },
      'flip-dispatch',
    );

    expect(card?.kind).toBe('flip');
  });

  it('should route cloze kind to cloze normalizer', () => {
    const card = normalizeCardDraft(
      {
        kind: 'cloze',
        title: 'Cloze',
        promptKnown: 'I ___ coffee.',
        options: [],
        acceptedAnswers: ['10'],
        correctAnswer: 'ten',
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      },
      'cloze-dispatch',
    );

    expect(card?.kind).toBe('cloze');
  });

  it('should route code-trace kind to code-trace normalizer', () => {
    const card = normalizeCardDraft(
      {
        kind: 'code-trace',
        title: 'Trace',
        caption: '',
        question: 'Что выведет?',
        code: { code: 'int main() {}', language: 'cpp' },
        outputOptions: ['0', '1'],
        correctIndex: 0,
        appearance,
      },
      'code-trace-dispatch',
    );

    expect(card?.kind).toBe('code-trace');
  });

  it('should include programId when provided via dispatcher', () => {
    const card = normalizeCardDraft(
      {
        kind: 'select',
        title: 'Test',
        direction: 'known-to-learning',
        promptKnown: 'Q?',
        optionsLearning: ['A', 'B'],
        optionsKnown: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
        programId: 'prog-1',
      },
      'card-prog',
    );

    expect(card?.programId).toBe('prog-1');
  });

  it('should include authoringIdea when provided via dispatcher', () => {
    const card = normalizeCardDraft(
      {
        kind: 'select',
        title: 'Test',
        direction: 'known-to-learning',
        promptKnown: 'Q?',
        optionsLearning: ['A', 'B'],
        optionsKnown: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
        authoringIdea: '# Card idea',
      },
      'card-idea',
    );

    expect(card?.authoringIdea).toBe('# Card idea');
  });

  // ── new kinds: flip, cloze, code-trace ──

  it('should normalize a flip draft', () => {
    const card = normalizeCardDraft(
      {
        kind: 'flip',
        title: 'Flip',
        front: 'Привет',
        back: 'Hello',
        audioUrl: '',
        appearance,
      },
      'flip-1',
    );

    expect(card).toMatchObject({ kind: 'flip', front: 'Привет', back: 'Hello' });
    expect(card?.appearance).toEqual(appearance);
  });

  it('should return null for invalid flip draft', () => {
    const card = normalizeCardDraft(
      {
        kind: 'flip',
        title: '',
        front: 'Привет',
        back: 'Hello',
        audioUrl: '',
        appearance,
      },
      'flip-empty',
    );

    expect(card).toBeNull();
  });

  it('should normalize a cloze draft in select mode', () => {
    const card = normalizeCardDraft(
      {
        kind: 'cloze',
        title: 'Cloze',
        promptKnown: 'I ___ coffee.',
        options: ['drinks', 'drink'],
        acceptedAnswers: [],
        correctAnswer: 'drink',
        correctIndex: 1,
        appearance,
        ...lexemeDraft,
      },
      'cloze-select',
    );

    expect(card).toMatchObject({
      kind: 'cloze',
      options: ['drinks', 'drink'],
      correctIndex: 1,
      correctAnswer: 'drink',
    });
  });

  it('should normalize a cloze draft in input mode', () => {
    const card = normalizeCardDraft(
      {
        kind: 'cloze',
        title: 'Cloze',
        promptKnown: 'Five + five = ___',
        options: [],
        acceptedAnswers: ['10'],
        correctAnswer: 'ten',
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      },
      'cloze-input',
    );

    expect(card).toMatchObject({
      kind: 'cloze',
      acceptedAnswers: ['10'],
      correctAnswer: 'ten',
    });
    expect('options' in (card ?? {})).toBe(false);
  });

  it('should return null for cloze draft without correct answer', () => {
    const card = normalizeCardDraft(
      {
        kind: 'cloze',
        title: 'Cloze',
        promptKnown: 'I ___ coffee.',
        options: [],
        acceptedAnswers: [],
        correctAnswer: '',
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      },
      'cloze-invalid',
    );

    expect(card).toBeNull();
  });

  it('should normalize a code-trace draft', () => {
    const card = normalizeCardDraft(
      {
        kind: 'code-trace',
        title: 'Trace',
        caption: '',
        question: 'Что выведет?',
        code: { code: 'int main() {}', language: 'cpp' },
        outputOptions: ['0', '1'],
        correctIndex: 0,
        appearance,
      },
      'trace-1',
    );

    expect(card).toMatchObject({
      kind: 'code-trace',
      outputOptions: ['0', '1'],
      correctIndex: 0,
    });
  });

  it('should return null for code-trace draft with empty options', () => {
    const card = normalizeCardDraft(
      {
        kind: 'code-trace',
        title: 'Trace',
        caption: '',
        question: '',
        code: { code: 'int main() {}', language: 'cpp' },
        outputOptions: [],
        correctIndex: 0,
        appearance,
      },
      'trace-invalid',
    );

    expect(card).toBeNull();
  });

  describe('cardDraftTabIssues', () => {
    const selectDraft = (overrides: Record<string, unknown> = {}) => ({
      kind: 'select' as const,
      title: 'Тест',
      direction: 'known-to-learning' as const,
      promptKnown: 'Вопрос?',
      optionsLearning: ['A', 'B'],
      optionsKnown: ['Ответ A', 'Ответ B'],
      optionsLexemes: emptyOptionLexemes(2),
      correctIndex: 0,
      appearance,
      ...lexemeDraft,
      ...overrides,
    });

    it('should report no issues for a valid select draft', () => {
      expect(cardDraftTabIssues(selectDraft())).toEqual({ content: 0, answers: 0 });
    });

    it('should count missing title and prompt on the content tab', () => {
      const issues = cardDraftTabIssues(selectDraft({ title: '', promptKnown: '' }));
      expect(issues).toEqual({ content: 2, answers: 0 });
    });

    it('should count missing options on the answers tab', () => {
      const issues = cardDraftTabIssues(selectDraft({ optionsLearning: [] }));
      expect(issues).toEqual({ content: 0, answers: 1 });
    });

    it('should count an out-of-range correct index on the answers tab', () => {
      const issues = cardDraftTabIssues(selectDraft({ correctIndex: 5 }));
      expect(issues).toEqual({ content: 0, answers: 1 });
    });

    it('should count an invalid time limit on the answers tab for timed cards', () => {
      const issues = cardDraftTabIssues(selectDraft({ kind: 'timed', timeLimitSec: 1 }));
      expect(issues).toEqual({ content: 0, answers: 1 });
    });

    it('should count missing accepted answers on the answers tab for keyboard cards', () => {
      const issues = cardDraftTabIssues({
        kind: 'keyboard',
        title: 'Keyboard',
        direction: 'known-to-learning',
        promptKnown: 'Type',
        acceptedAnswersKnown: [],
        appearance,
        ...lexemeDraft,
      });
      expect(issues).toEqual({ content: 0, answers: 1 });
    });

    it('should count a missing flip side on the content tab', () => {
      const issues = cardDraftTabIssues({
        kind: 'flip',
        title: 'Flip',
        front: 'Front',
        back: '',
        audioUrl: '',
        appearance,
      });
      expect(issues).toEqual({ content: 1, answers: 0 });
    });

    it('should count a missing correct answer on the answers tab for cloze cards', () => {
      const issues = cardDraftTabIssues({
        kind: 'cloze',
        title: 'Cloze',
        promptKnown: 'I ___ coffee.',
        options: [],
        acceptedAnswers: [],
        correctAnswer: '',
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      });
      expect(issues).toEqual({ content: 0, answers: 1 });
    });

    it('should count issues for draw card with missing reference hint', () => {
      const issues = cardDraftTabIssues({
        kind: 'draw',
        title: 'Draw',
        promptKnown: 'Draw',
        referenceHintKnown: '',
        targetCharacter: '水',
        radicalHint: '',
        strokeGuides: [],
        appearance,
        ...lexemeDraft,
      });
      expect(issues).toEqual({ content: 1, answers: 0 });
    });

    it('should count issues for tone card with missing tone options', () => {
      const issues = cardDraftTabIssues({
        kind: 'tone',
        title: 'Tone',
        direction: 'known-to-learning',
        promptKnown: 'Tone',
        syllableBase: 'ma',
        toneOptions: [] as const,
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      });
      expect(issues).toEqual({ content: 0, answers: 1 });
    });

    it('should count issues for code-trace with empty code', () => {
      const issues = cardDraftTabIssues({
        kind: 'code-trace',
        title: 'Trace',
        caption: '',
        question: '',
        code: { code: '', language: 'cpp' },
        outputOptions: ['0', '1'],
        correctIndex: 0,
        appearance,
      });
      expect(issues).toEqual({ content: 1, answers: 0 });
    });

    it('should count issues for code-trace with missing output options', () => {
      const issues = cardDraftTabIssues({
        kind: 'code-trace',
        title: 'Trace',
        caption: '',
        question: '',
        code: { code: 'int main() {}', language: 'cpp' },
        outputOptions: [],
        correctIndex: 0,
        appearance,
      });
      expect(issues).toEqual({ content: 0, answers: 1 });
    });

    it('should count issues for memory card with missing prompt', () => {
      const issues = cardDraftTabIssues({
        kind: 'memory',
        title: 'Memory',
        promptKnown: '',
        pairs: [{ ...emptyMemoryPairDraft(), known: 'A', learning: 'B' }],
        appearance,
        ...lexemeDraft,
      });
      expect(issues).toEqual({ content: 1, answers: 0 });
    });

    it('should count issues for sound card with missing audio label', () => {
      const issues = cardDraftTabIssues({
        kind: 'sound',
        title: 'Sound',
        direction: 'known-to-learning',
        promptKnown: 'Listen',
        audioLabelLearning: '',
        audioLabelLexeme: emptyLexemeDraftFields('latn'),
        optionsKnown: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      });
      expect(issues).toEqual({ content: 0, answers: 1 });
    });

    it('should count issues for tone card with missing tone options', () => {
      const issues = cardDraftTabIssues({
        kind: 'tone',
        title: 'Tone',
        direction: 'known-to-learning',
        promptKnown: 'Tone',
        syllableBase: 'ma',
        toneOptions: [] as const,
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      });
      expect(issues).toEqual({ content: 0, answers: 1 });
    });

    it('should count issues for symbol card with missing prompt', () => {
      const issues = cardDraftTabIssues({
        kind: 'symbol',
        title: 'Symbol',
        direction: 'known-to-learning',
        promptKnown: '',
        symbols: ['α', 'β'],
        symbolLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      });
      expect(issues).toEqual({ content: 1, answers: 0 });
    });

    it('should count issues for code-select with empty prompt code', () => {
      const issues = cardDraftTabIssues({
        kind: 'code-select',
        title: 'Code',
        caption: '',
        prompt: { language: 'perl', code: '' },
        options: [
          { language: 'perl', code: '1' },
          { language: 'perl', code: '0' },
        ],
        correctIndex: 0,
        appearance,
      });
      expect(issues).toEqual({ content: 1, answers: 0 });
    });

    it('should report no issues for valid draw card draft', () => {
      const issues = cardDraftTabIssues({
        kind: 'draw',
        title: 'Draw',
        promptKnown: 'Draw it',
        referenceHintKnown: 'Reference',
        targetCharacter: '水',
        radicalHint: '',
        strokeGuides: [],
        appearance,
        ...lexemeDraft,
      });
      expect(issues).toEqual({ content: 0, answers: 0 });
    });

    it('should report no issues for valid memory card draft', () => {
      const issues = cardDraftTabIssues({
        kind: 'memory',
        title: 'Memory',
        promptKnown: 'Pairs',
        pairs: [{ ...emptyMemoryPairDraft(), known: 'A', learning: 'B' }],
        appearance,
        ...lexemeDraft,
      });
      expect(issues).toEqual({ content: 0, answers: 0 });
    });

    it('should report no issues for valid sound card draft', () => {
      const issues = cardDraftTabIssues({
        kind: 'sound',
        title: 'Sound',
        direction: 'known-to-learning',
        promptKnown: 'Listen',
        audioLabelLearning: 'play',
        audioLabelLexeme: emptyLexemeDraftFields('latn'),
        optionsKnown: ['A', 'B'],
        optionsLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      });
      expect(issues).toEqual({ content: 0, answers: 0 });
    });

    it('should report no issues for valid tone card draft', () => {
      const issues = cardDraftTabIssues({
        kind: 'tone',
        title: 'Tone',
        direction: 'known-to-learning',
        promptKnown: 'Tone',
        syllableBase: 'ma',
        toneOptions: [1, 2, 3, 4] as const,
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      });
      expect(issues).toEqual({ content: 0, answers: 0 });
    });

    it('should report no issues for valid symbol card draft', () => {
      const issues = cardDraftTabIssues({
        kind: 'symbol',
        title: 'Symbol',
        direction: 'known-to-learning',
        promptKnown: 'Match',
        symbols: ['α', 'β'],
        symbolLexemes: emptyOptionLexemes(2),
        correctIndex: 0,
        appearance,
        ...lexemeDraft,
      });
      expect(issues).toEqual({ content: 0, answers: 0 });
    });

    it('should report no issues for valid code-select card draft', () => {
      const issues = cardDraftTabIssues({
        kind: 'code-select',
        title: 'Code',
        caption: '',
        prompt: { language: 'perl', code: 'print 1;' },
        options: [
          { language: 'perl', code: '1' },
          { language: 'perl', code: '0' },
        ],
        correctIndex: 0,
        appearance,
      });
      expect(issues).toEqual({ content: 0, answers: 0 });
    });

    it('should count issues for code-select with invalid correct index', () => {
      const issues = cardDraftTabIssues({
        kind: 'code-select',
        title: 'Code',
        caption: '',
        prompt: { language: 'perl', code: 'print 1;' },
        options: [
          { language: 'perl', code: '1' },
          { language: 'perl', code: '0' },
        ],
        correctIndex: 5,
        appearance,
      });
      expect(issues).toEqual({ content: 0, answers: 1 });
    });
  });

  describe('backend round-trip', () => {
    const backendDto = (
      kind: BackendCardDto['kind'],
      dataJson: Record<string, unknown>,
    ): BackendCardDto =>
      ({
        id: 1,
        title: 'Card',
        kind,
        slug: 'card',
        authorId: 1,
        dataJson: JSON.stringify(dataJson),
        tags: '[]',
        difficulty: 'BEGINNER',
        requiredTier: 'FREE',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }) as BackendCardDto;

    it('should keep a TONE card editable after loading it from the backend', () => {
      const card = CardBackendAdapter.toCard(
        backendDto('TONE', {
          promptKnown: 'Какой тон у «妈»?',
          syllableBase: 'ma',
          toneOptions: [1, 2, 3, 4],
          correctIndex: 0,
        }),
      );

      expect(normalizeCardDraft(cardToDraft(card), card.id)).not.toBeNull();
    });

    it('should keep a KEYBOARD card editable when content uses acceptedAnswersKnown', () => {
      const card = CardBackendAdapter.toCard(
        backendDto('KEYBOARD', {
          promptKnown: 'Введите перевод',
          acceptedAnswersKnown: ['Привет', 'привет'],
        }),
      );

      expect(normalizeCardDraft(cardToDraft(card), card.id)).not.toBeNull();
    });
  });
});
