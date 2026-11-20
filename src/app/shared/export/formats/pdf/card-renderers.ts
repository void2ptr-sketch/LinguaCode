/**
 * Card Renderers — рендеринг каждого kind карточки в PDF.
 *
 * @remarks
 * Перенесены из CoursePdfExportService (13 функций по одной на kind, объединённых в 9 экспортируемых).
 * Каждая функция рендерит одну карточку на страницу PDF.
 */

import type { Card } from '../../../../entities/card/model';
import type { jsPDFInstance } from './jspdf.types';
import { shuffleArray, hashSeed } from '../../../../entities/card/utils/card-shuffle.util';
import {
  PDF_MARGIN as MARGIN,
  CONTENT_WIDTH,
  PAGE_WIDTH,
} from './pdf-enricher';

// -------------------------------------------------------------------------
// Утилиты
// -------------------------------------------------------------------------

/** Перемешивает массив методом Фишера-Йейтса с seed для детерминированности. */
function shuffle<T>(array: readonly T[], seed: string): T[] {
  return shuffleArray(array, hashSeed(seed)) as T[];
}

/**
 * Рендерит текст вопроса на карточку.
 *
 * @returns следующая Y-координата после вопроса.
 */
function renderQuestion(
  doc: jsPDFInstance,
  prompt: string,
  startY: number,
): number {
  let y = startY;

  doc.setFontSize(11);
  doc.setTextColor(100, 100, 100);
  doc.text('Вопрос:', MARGIN, y);
  y += 14;

  doc.setFontSize(11);
  doc.setTextColor(34, 34, 34);
  // Fallback: если promptKnown пустой, используем title карточки
  const displayPrompt = prompt || '';
  const promptLines = doc.splitTextToSize(displayPrompt, CONTENT_WIDTH);
  doc.text(promptLines, MARGIN, y);
  y += promptLines.length * 16 + 12;

  return y;
}

/**
 * Рендерит разделитель и метку "Ответы".
 *
 * @returns следующая Y-координата после метки.
 */
function renderAnswerLabel(
  doc: jsPDFInstance,
  startY: number,
): number {
  let y = startY;

  doc.setDrawColor(238, 238, 238);
  doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y);
  y += 10;

  doc.setFontSize(11);
  doc.setTextColor(100, 100, 100);
  doc.text('Ответы:', MARGIN, y);
  y += 16;

  return y;
}

/**
 * Рендерит список вариантов ответа с поддержкой подсказок.
 *
 * @returns следующая Y-координата после вариантов.
 */
function renderOptions(
  doc: jsPDFInstance,
  options: readonly string[],
  correctIndex: number,
  showHints: boolean,
  seed: string,
  startY: number,
  width?: number,
): number {
  let y = startY;
  const shuffled = shuffle(options, seed);
  const shuffledCorrectIndex = shuffled.indexOf(options[correctIndex]);

  doc.setFontSize(11);
  doc.setTextColor(68, 68, 68);

  for (let idx = 0; idx < shuffled.length; idx++) {
    const opt = shuffled[idx];
    const isCorrect = idx === shuffledCorrectIndex;
    const prefix = showHints && isCorrect ? '\u2713 ' : '  ';
    const text = `${prefix}${opt}`;
    const optLines = doc.splitTextToSize(text, (width ?? CONTENT_WIDTH) - 20);
    doc.text(optLines, MARGIN + 10, y);
    y += optLines.length * 16 + 5;
  }

  if (showHints) {
    y += 6;
    doc.setFontSize(10);
    doc.setTextColor(42, 122, 42);
    doc.text(`\u2713 Правильный ответ: ${shuffled[shuffledCorrectIndex]}`, MARGIN, y);
  }

  return y;
}

// -------------------------------------------------------------------------
// Рендереры для каждого kind
// -------------------------------------------------------------------------

/**
 * Рендерит карточку типа 'select'.
 * Ответы перемешиваются при экспорте.
 */
export function renderSelectCard(
  doc: jsPDFInstance,
  card: Card & { kind: 'select' },
  startY: number,
  showHints: boolean,
): void {
  let y = renderQuestion(doc, card.promptKnown, startY);
  y = renderAnswerLabel(doc, y);
  renderOptions(doc, card.optionsLearning, card.correctIndex, showHints, `${card.id}-pdf`, y);
}

/**
 * Рендерит карточку типа 'code-select'.
 * Ответы перемешиваются при экспорте.
 */
export function renderCodeSelectCard(
  doc: jsPDFInstance,
  card: Card & { kind: 'code-select' },
  startY: number,
  showHints: boolean,
): void {
  let y = startY;

  // Caption
  if (card.caption) {
    doc.setFontSize(11);
    doc.setTextColor(34, 34, 34);
    const captionLines = doc.splitTextToSize(card.caption, CONTENT_WIDTH);
    doc.text(captionLines, MARGIN, y);
    y += captionLines.length * 16 + 10;
  }

  // Код с фоном
  doc.setFontSize(10);
  doc.setTextColor(26, 26, 26);
  const codeLines = doc.splitTextToSize(card.prompt.code, CONTENT_WIDTH - 20);
  const codeBlockHeight = codeLines.length * 14 + 14;

  doc.setFillColor(245, 245, 245);
  doc.rect(MARGIN, y, CONTENT_WIDTH, codeBlockHeight, 'F');
  doc.setTextColor(26, 26, 26);
  doc.setFontSize(10);
  doc.text(codeLines, MARGIN + 8, y + 10);
  y += codeBlockHeight + 12;

  // Разделитель
  doc.setDrawColor(238, 238, 238);
  doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y);
  y += 10;

  // Метка "Ответы"
  doc.setFontSize(11);
  doc.setTextColor(100, 100, 100);
  doc.text('Ответы:', MARGIN, y);
  y += 16;

  // Перемешиваем варианты ответов
  const shuffledOptions = shuffle(card.options, `${card.id}-pdf`);
  const originalCorrectOption = card.options[card.correctIndex];
  const shuffledCorrectIndex = shuffledOptions.indexOf(originalCorrectOption);

  // Варианты ответов
  doc.setFontSize(11);
  doc.setTextColor(68, 68, 68);
  for (let idx = 0; idx < shuffledOptions.length; idx++) {
    const opt = shuffledOptions[idx];
    const isCorrect = idx === shuffledCorrectIndex;
    const prefix = showHints && isCorrect ? '\u2713 ' : '  ';
    const langLabel = opt.language === 'plain' ? '' : `${opt.language}: `;
    const optText = `${prefix}${langLabel}${opt.code}`;
    const optLines = doc.splitTextToSize(optText, CONTENT_WIDTH - 20);
    doc.text(optLines, MARGIN + 10, y);
    y += optLines.length * 16 + 5;
  }

  if (showHints) {
    y += 6;
    doc.setFontSize(10);
    doc.setTextColor(42, 122, 42);
    const correctOpt = shuffledOptions[shuffledCorrectIndex];
    const correctLang = correctOpt.language === 'plain' ? '' : `${correctOpt.language}: `;
    doc.text(`\u2713 Правильный ответ: ${correctLang}${correctOpt.code}`, MARGIN, y);
  }
}

/**
 * Рендерит карточку типа 'memory'.
 */
export function renderMemoryCard(
  doc: jsPDFInstance,
  card: Card & { kind: 'memory' },
  startY: number,
): void {
  let y = startY;

  doc.setFontSize(11);
  doc.setTextColor(34, 34, 34);
  const displayPrompt = card.promptKnown || '';
  const promptLines = doc.splitTextToSize(displayPrompt, CONTENT_WIDTH);
  doc.text(promptLines, MARGIN, y);
  y += promptLines.length * 16 + 12;

  doc.setFontSize(11);
  doc.setTextColor(100, 100, 100);
  doc.text('Пары:', MARGIN, y);
  y += 16;

  doc.setFontSize(11);
  doc.setTextColor(68, 68, 68);
  for (let idx = 0; idx < card.pairs.length; idx++) {
    const pair = card.pairs[idx];
    const text = `${idx + 1}. ${pair.known} \u2194 ${pair.learning}`;
    const pairLines = doc.splitTextToSize(text, CONTENT_WIDTH - 20);
    doc.text(pairLines, MARGIN + 10, y);
    y += pairLines.length * 16 + 5;
  }
}

/**
 * Рендерит карточку типа 'symbol'.
 * Ответы перемешиваются при экспорте.
 */
export function renderSymbolCard(
  doc: jsPDFInstance,
  card: Card & { kind: 'symbol' },
  startY: number,
  showHints: boolean,
): void {
  let y = renderQuestion(doc, card.promptKnown, startY);

  doc.setFontSize(11);
  doc.setTextColor(100, 100, 100);
  doc.text('Символы:', MARGIN, y);
  y += 16;

  // Перемешиваем варианты ответов
  const shuffledSymbols = shuffle(card.symbols, `${card.id}-pdf`);
  const originalCorrectSymbol = card.symbols[card.correctIndex];
  const shuffledCorrectIndex = shuffledSymbols.indexOf(originalCorrectSymbol);

  doc.setFontSize(11);
  doc.setTextColor(68, 68, 68);
  for (let idx = 0; idx < shuffledSymbols.length; idx++) {
    const sym = shuffledSymbols[idx];
    const isCorrect = idx === shuffledCorrectIndex;
    const prefix = showHints && isCorrect ? '\u2713 ' : '  ';
    const text = `${prefix}${sym}`;
    const symLines = doc.splitTextToSize(text, CONTENT_WIDTH - 20);
    doc.text(symLines, MARGIN + 10, y);
    y += symLines.length * 16 + 5;
  }

  if (showHints) {
    y += 6;
    doc.setFontSize(10);
    doc.setTextColor(42, 122, 42);
    doc.text(`\u2713 Правильный ответ: ${shuffledSymbols[shuffledCorrectIndex]}`, MARGIN, y);
  }
}

/**
 * Рендерит карточки типов 'sound', 'timed', 'reading'.
 * Ответы перемешиваются при экспорте.
 */
export function renderOptionCard(
  doc: jsPDFInstance,
  card: Card & { kind: 'sound' | 'timed' | 'reading' },
  startY: number,
  showHints: boolean,
): void {
  let y = renderQuestion(doc, card.promptKnown, startY);
  y = renderAnswerLabel(doc, y);

  const options: readonly string[] =
    'optionsLearning' in card
      ? (card.optionsLearning ?? [])
      : 'optionsKnown' in card
        ? (card.optionsKnown ?? [])
        : [];

  // Перемешиваем варианты ответов
  const shuffledOptions = shuffle(options, `${card.id}-pdf`);
  const originalCorrectOption = options[card.correctIndex];
  const shuffledCorrectIndex = shuffledOptions.indexOf(originalCorrectOption);

  doc.setFontSize(11);
  doc.setTextColor(68, 68, 68);
  for (let idx = 0; idx < shuffledOptions.length; idx++) {
    const opt = shuffledOptions[idx];
    const isCorrect = idx === shuffledCorrectIndex;
    const prefix = showHints && isCorrect ? '\u2713 ' : '  ';
    const text = `${prefix}${opt}`;
    const optLines = doc.splitTextToSize(text, CONTENT_WIDTH - 20);
    doc.text(optLines, MARGIN + 10, y);
    y += optLines.length * 16 + 5;
  }

  if (showHints) {
    y += 6;
    doc.setFontSize(10);
    doc.setTextColor(42, 122, 42);
    const correctText = shuffledOptions[shuffledCorrectIndex];
    if (correctText) {
      doc.text(`\u2713 Правильный ответ: ${correctText}`, MARGIN, y);
    }
  }
}

/**
 * Рендерит карточку типа 'keyboard'.
 */
export function renderKeyboardCard(
  doc: jsPDFInstance,
  card: Card & { kind: 'keyboard' },
  startY: number,
): void {
  let y = renderQuestion(doc, card.promptKnown, startY);

  doc.setFontSize(11);
  doc.setTextColor(100, 100, 100);
  doc.text('Допустимые ответы:', MARGIN, y);
  y += 16;

  const answers = card.acceptedAnswersLearning ?? card.acceptedAnswersKnown ?? [];
  doc.setFontSize(11);
  doc.setTextColor(68, 68, 68);
  for (const ans of answers) {
    const text = `  \u2022 ${ans}`;
    const ansLines = doc.splitTextToSize(text, CONTENT_WIDTH - 20);
    doc.text(ansLines, MARGIN + 10, y);
    y += ansLines.length * 16 + 5;
  }
}

/**
 * Рендерит карточку типа 'draw'.
 */
export function renderDrawCard(
  doc: jsPDFInstance,
  card: Card & { kind: 'draw' },
  startY: number,
): void {
  let y = renderQuestion(doc, card.promptKnown, startY);

  doc.setFontSize(11);
  doc.setTextColor(68, 68, 68);
  doc.text(`Подсказка: ${card.referenceHintKnown}`, MARGIN, y);
  if (card.meaningKnown) {
    y += 16;
    doc.text(`Значение: ${card.meaningKnown}`, MARGIN, y);
  }
}

/**
 * Рендерит карточку типа 'tone'.
 * Ответы перемешиваются при экспорте.
 */
export function renderToneCard(
  doc: jsPDFInstance,
  card: Card & { kind: 'tone' },
  startY: number,
  showHints: boolean,
): void {
  let y = renderQuestion(doc, card.promptKnown, startY);

  doc.setFontSize(11);
  doc.setTextColor(68, 68, 68);
  doc.text(`Слог: ${card.syllableBase}`, MARGIN, y);
  y += 16;

  // Перемешиваем варианты ответов
  const shuffledTones = shuffle(card.toneOptions, `${card.id}-pdf`);
  const originalCorrectTone = card.toneOptions[card.correctIndex];
  const shuffledCorrectIndex = shuffledTones.indexOf(originalCorrectTone);

  for (let idx = 0; idx < shuffledTones.length; idx++) {
    const tone = shuffledTones[idx];
    const isCorrect = idx === shuffledCorrectIndex;
    const prefix = showHints && isCorrect ? '\u2713 ' : '  ';
    const toneStr = String(tone);
    const text = `${prefix}${toneStr}`;
    const toneLines = doc.splitTextToSize(text, CONTENT_WIDTH - 20);
    doc.text(toneLines, MARGIN + 10, y);
    y += toneLines.length * 16 + 5;
  }
}
