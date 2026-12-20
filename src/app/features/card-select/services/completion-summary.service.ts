import { Injectable, inject } from '@angular/core';
import type { CardKind } from '../../../entities/card/model';
import { LearningResultsStore } from '../../../entities/learning/model/learning-results.store';
import { ScenarioSearchService } from '../../../entities/scenario';
import { AppLoggerService } from '../../../shared/logger/app-logger.service';
import type {
  AttentionItem,
  CompletionLevel,
  CompletionLevelBlock,
  CompletionNextAction,
  CompletionSummary,
} from '../types';
import {
  findNextLessonInProgram,
  findNextProgram,
  findProgramByLesson,
  maxCompletionLevel,
} from '../utils/completion-levels.utils';
import { CardSelectFlowService } from './card-select-flow.service';
import { CardSelectStore } from './card-select.store';

/** Human-readable labels for card kinds used in "pay attention" hints. */
const CARD_KIND_LABELS: Record<CardKind, string> = {
  select: 'выбор варианта',
  'code-select': 'выбор варианта кода',
  memory: 'память',
  symbol: 'символы',
  sound: 'аудио',
  timed: 'на время',
  keyboard: 'ввод с клавиатуры',
  draw: 'написание',
  tone: 'тоны',
  reading: 'чтение',
  flip: 'карточки-перевёртыши',
  cloze: 'заполнение пропусков',
  'code-trace': 'трассировка кода',
};

/** Accuracy threshold below which a scenario is considered weak. */
const WEAK_ACCURACY_PERCENT = 70;

/** Aggregated stats for a set of scenarios. */
type ScenarioSetStats = {
  scenarioCount: number;
  completedScenarios: number;
  answered: number;
  correct: number;
  accuracyPercent: number;
  progressPercent: number;
};

/**
 * Builds the motivational completion summary for the current practice session.
 *
 * @remarks
 * Combines session-scoped state (`CardSelectStore.sessionAnswers`) with
 * historical aggregates from `LearningResultsStore` to determine which
 * hierarchy levels were completed, compute per-level result blocks, derive
 * "pay attention" hints, and suggest the next step.
 */
@Injectable({ providedIn: 'root' })
export class CompletionSummaryService {
  private readonly store = inject(CardSelectStore);
  private readonly flow = inject(CardSelectFlowService);
  private readonly resultsStore = inject(LearningResultsStore);
  private readonly scenarioSearch = inject(ScenarioSearchService);
  private readonly logger = inject(AppLoggerService);

  /** Cache of scenario titles fetched during attention building. */
  private readonly scenarioTitleCache = new Map<string, string>();

  /**
   * Builds the completion summary.
   *
   * @returns The summary, or `null` when the session is not completed yet.
   */
  async build(): Promise<CompletionSummary | null> {
    if (!this.store.completed()) {
      return null;
    }

    const scenarioId = this.store.scenarioId();
    const lessonId = this.flow.selectedLessonId();
    const courseId = this.flow.selectedCourseId();
    const course = this.flow.currentCourse();
    const lessonScenarioIds = [...new Set(this.flow.lessonScenarioIds())];
    const courseLessons = this.flow.courseLessons();

    const program = findProgramByLesson(course, lessonId);
    const programScenarioIds = program
      ? [...new Set((program.lessons ?? []).flatMap((lesson) => lesson.scenarioIds))]
      : [];
    const courseScenarioIds = [...new Set(courseLessons.flatMap((lesson) => lesson.scenarioIds))];

    const completedLevels = this.resolveCompletedLevels({
      lessonId,
      lessonScenarioIds,
      program,
      programScenarioIds,
      courseId,
      courseScenarioIds,
    });
    const maxLevel = maxCompletionLevel(completedLevels);

    const levelBlocks = this.buildLevelBlocks({
      completedLevels,
      scenarioId,
      lessonId,
      lessonScenarioIds,
      program,
      programScenarioIds,
      courseId,
      courseScenarioIds,
    });

    const session = {
      answered: this.store.sessionAnsweredCount(),
      correct: this.store.sessionCorrectCount(),
      accuracyPercent: this.store.sessionAccuracyPercent(),
    };

    const attention = await this.buildAttention({
      maxLevel,
      scenarioId,
      lessonScenarioIds,
      programScenarioIds,
      courseScenarioIds,
    });

    return {
      maxLevel,
      levelBlocks,
      session,
      attention,
      motivation: this.buildMotivation(maxLevel),
      nextAction: this.resolveNextAction({
        maxLevel,
        scenarioId,
        lessonId,
        lessonScenarioIds,
        program,
        programScenarioIds,
        courseId,
      }),
    };
  }

  /** Determines which hierarchy levels are completed. */
  private resolveCompletedLevels(input: {
    lessonId: string;
    lessonScenarioIds: readonly string[];
    program: ReturnType<typeof findProgramByLesson>;
    programScenarioIds: readonly string[];
    courseId: string;
    courseScenarioIds: readonly string[];
  }): readonly CompletionLevel[] {
    const levels: CompletionLevel[] = ['scenario'];

    if (
      input.lessonId &&
      input.lessonScenarioIds.length > 0 &&
      this.resultsStore.isLessonCompleted(input.lessonScenarioIds)
    ) {
      levels.push('lesson');
    }

    if (
      input.program &&
      input.programScenarioIds.length > 0 &&
      this.resultsStore.scenarioSetProgress(input.programScenarioIds).percent === 100
    ) {
      levels.push('program');
    }

    if (
      input.courseId &&
      input.courseScenarioIds.length > 0 &&
      this.resultsStore.scenarioSetProgress(input.courseScenarioIds).percent === 100
    ) {
      levels.push('course');
    }

    return levels;
  }

  /** Builds a result block for each completed level. */
  private buildLevelBlocks(input: {
    completedLevels: readonly CompletionLevel[];
    scenarioId: string;
    lessonId: string;
    lessonScenarioIds: readonly string[];
    program: ReturnType<typeof findProgramByLesson>;
    programScenarioIds: readonly string[];
    courseId: string;
    courseScenarioIds: readonly string[];
  }): readonly CompletionLevelBlock[] {
    const blocks: CompletionLevelBlock[] = [];

    for (const level of input.completedLevels) {
      switch (level) {
        case 'scenario': {
          const total = this.store.allCardIds().length;
          blocks.push({
            level,
            title: this.flow.scenarioTitle() || input.scenarioId || 'Сценарий',
            answered: this.store.sessionAnsweredCount(),
            total,
            correct: this.store.sessionCorrectCount(),
            accuracyPercent: this.store.sessionAccuracyPercent(),
            progressPercent: total > 0 ? 100 : 0,
          });
          break;
        }
        case 'lesson': {
          const stats = this.aggregateScenarios(input.lessonScenarioIds);
          blocks.push({
            level,
            title: this.flow.lessonTitle() || input.lessonId,
            answered: stats.completedScenarios,
            total: stats.scenarioCount,
            correct: stats.correct,
            accuracyPercent: stats.accuracyPercent,
            progressPercent: stats.progressPercent,
          });
          break;
        }
        case 'program': {
          const stats = this.aggregateScenarios(input.programScenarioIds);
          blocks.push({
            level,
            title: input.program?.title ?? 'Программа',
            answered: stats.completedScenarios,
            total: stats.scenarioCount,
            correct: stats.correct,
            accuracyPercent: stats.accuracyPercent,
            progressPercent: stats.progressPercent,
          });
          break;
        }
        case 'course': {
          const stats = this.aggregateScenarios(input.courseScenarioIds);
          blocks.push({
            level,
            title: this.flow.courseTitle() || input.courseId,
            answered: stats.completedScenarios,
            total: stats.scenarioCount,
            correct: stats.correct,
            accuracyPercent: stats.accuracyPercent,
            progressPercent: stats.progressPercent,
          });
          break;
        }
      }
    }

    return blocks;
  }

  /** Aggregates results across a set of scenarios. */
  private aggregateScenarios(scenarioIds: readonly string[]): ScenarioSetStats {
    const unique = [...new Set(scenarioIds)];
    const progress = this.resultsStore.scenarioSetProgress(unique);

    let answered = 0;
    let correct = 0;
    for (const scenarioId of unique) {
      for (const result of this.resultsStore.resultsForScenario(scenarioId)) {
        answered += 1;
        if (result.correct) {
          correct += 1;
        }
      }
    }

    return {
      scenarioCount: unique.length,
      completedScenarios: progress.completed,
      answered,
      correct,
      accuracyPercent: answered > 0 ? Math.round((correct / answered) * 100) : 0,
      progressPercent: progress.percent,
    };
  }

  /** Builds the "what to pay attention to" list. */
  private async buildAttention(input: {
    maxLevel: CompletionLevel;
    scenarioId: string;
    lessonScenarioIds: readonly string[];
    programScenarioIds: readonly string[];
    courseScenarioIds: readonly string[];
  }): Promise<readonly AttentionItem[]> {
    const items: AttentionItem[] = [];
    const answers = this.store.sessionAnswers();
    const cards = new Map(this.store.cards().map((card) => [card.id, card]));
    const wrongCardIds = [...answers.entries()]
      .filter(([, isCorrect]) => !isCorrect)
      .map(([cardId]) => cardId);

    // 1. Low session accuracy.
    const sessionAccuracy = this.store.sessionAccuracyPercent();
    if (sessionAccuracy < WEAK_ACCURACY_PERCENT) {
      items.push({
        severity: 'high',
        title: 'Повторите сценарий',
        detail: `Точность сессии ${sessionAccuracy}%. Пройдите сценарий ещё раз, чтобы закрепить материал.`,
        targetScenarioId: input.scenarioId,
      });
    }

    // 2. Errors concentrated in a single card kind.
    if (wrongCardIds.length >= 2) {
      const kindErrors = new Map<CardKind, number>();
      for (const cardId of wrongCardIds) {
        const card = cards.get(cardId);
        if (!card) continue;
        kindErrors.set(card.kind, (kindErrors.get(card.kind) ?? 0) + 1);
      }
      const dominant = [...kindErrors.entries()].sort((left, right) => right[1] - left[1])[0];
      if (dominant && dominant[1] >= 2 && dominant[1] / wrongCardIds.length >= 0.5) {
        items.push({
          severity: 'medium',
          title: `Обратите внимание на карточки типа «${CARD_KIND_LABELS[dominant[0]]}»`,
          detail: `В этом типе заданий больше всего ошибок — ${dominant[1]} из ${wrongCardIds.length}.`,
        });
      }
    }

    // 3. Weak scenario inside a completed lesson/program/course.
    if (input.maxLevel !== 'scenario') {
      const scopeScenarioIds = this.resolveScopeScenarioIds(input);
      const weak = scopeScenarioIds
        .map((scenarioId) => ({ scenarioId, stats: this.aggregateScenarios([scenarioId]) }))
        .filter(({ stats }) => stats.answered > 0 && stats.accuracyPercent < WEAK_ACCURACY_PERCENT)
        .sort((left, right) => left.stats.accuracyPercent - right.stats.accuracyPercent)
        .slice(0, 2);

      for (const { scenarioId, stats } of weak) {
        const title = await this.resolveScenarioTitle(scenarioId);
        items.push({
          severity: 'medium',
          title: `Слабый сценарий: «${title}»`,
          detail: `Точность ${stats.accuracyPercent}% — стоит повторить перед следующим шагом.`,
          targetScenarioId: scenarioId,
        });
      }
    }

    // 4. Concrete wrong cards.
    const concrete = wrongCardIds.slice(0, 3).map((cardId) => cards.get(cardId)?.title ?? cardId);
    if (concrete.length > 0) {
      items.push({
        severity: 'medium',
        title: 'Разберите карточки',
        detail: concrete.join(' · '),
      });
    }

    // 5. Perfect session.
    if (wrongCardIds.length === 0) {
      items.push({
        severity: 'info',
        title: 'Отличный результат',
        detail: 'Ни одной ошибки — закрепите успех следующим шагом.',
      });
    }

    return items;
  }

  /** Returns scenario IDs belonging to the widest completed level. */
  private resolveScopeScenarioIds(input: {
    maxLevel: CompletionLevel;
    scenarioId: string;
    lessonScenarioIds: readonly string[];
    programScenarioIds: readonly string[];
    courseScenarioIds: readonly string[];
  }): readonly string[] {
    switch (input.maxLevel) {
      case 'course':
        return input.courseScenarioIds;
      case 'program':
        return input.programScenarioIds;
      case 'lesson':
        return input.lessonScenarioIds;
      default:
        return [input.scenarioId];
    }
  }

  /** Builds the motivational headline and body. */
  private buildMotivation(maxLevel: CompletionLevel): CompletionSummary['motivation'] {
    const accuracy = this.store.sessionAccuracyPercent();
    switch (maxLevel) {
      case 'course':
        return {
          headline: 'Курс завершён!',
          body: `Вы прошли весь курс. Точность последней сессии — ${accuracy}%. Это большой шаг вперёд!`,
        };
      case 'program':
        return {
          headline: 'Программа пройдена',
          body: `Все уроки программы завершены. Точность последней сессии — ${accuracy}%. Продолжайте в том же темпе!`,
        };
      case 'lesson':
        return {
          headline: 'Урок завершён',
          body: `Вы прошли все сценарии урока. Точность последней сессии — ${accuracy}%. Так держать!`,
        };
      default:
        return {
          headline: 'Сценарий завершён',
          body: `Точность сессии — ${accuracy}%. Каждая практика приближает вас к цели.`,
        };
    }
  }

  /** Determines the suggested next step. */
  private resolveNextAction(input: {
    maxLevel: CompletionLevel;
    scenarioId: string;
    lessonId: string;
    lessonScenarioIds: readonly string[];
    program: ReturnType<typeof findProgramByLesson>;
    programScenarioIds: readonly string[];
    courseId: string;
  }): CompletionNextAction | null {
    const scenarioIndex = input.lessonScenarioIds.indexOf(input.scenarioId);
    if (scenarioIndex >= 0 && scenarioIndex < input.lessonScenarioIds.length - 1) {
      return {
        kind: 'next-scenario',
        scenarioId: input.lessonScenarioIds[scenarioIndex + 1]!,
        label: 'Следующий сценарий урока',
      };
    }

    const course = this.flow.currentCourse();
    const lessonCompleted =
      input.lessonId !== '' &&
      input.lessonScenarioIds.length > 0 &&
      this.resultsStore.isLessonCompleted(input.lessonScenarioIds);

    if (lessonCompleted) {
      const nextLesson = findNextLessonInProgram(course, input.lessonId);
      if (nextLesson) {
        return {
          kind: 'next-lesson',
          lessonId: nextLesson.lesson.id,
          label: `Следующий урок: ${nextLesson.lesson.title}`,
        };
      }
    }

    const programCompleted =
      !!input.program &&
      input.programScenarioIds.length > 0 &&
      this.resultsStore.scenarioSetProgress(input.programScenarioIds).percent === 100;

    if (programCompleted && input.program) {
      const nextProgram = findNextProgram(course, input.program.id);
      if (nextProgram) {
        return {
          kind: 'next-program',
          programId: nextProgram.id,
          label: `Следующая программа: ${nextProgram.title}`,
        };
      }
    }

    if (input.courseId) {
      return { kind: 'journey', courseId: input.courseId, label: 'Открыть путь обучения' };
    }

    return { kind: 'catalog', label: 'Выбрать другой курс' };
  }

  /** Resolves a scenario title via the search service with caching. */
  private async resolveScenarioTitle(scenarioId: string): Promise<string> {
    if (scenarioId === this.store.scenarioId() && this.flow.scenarioTitle()) {
      return this.flow.scenarioTitle();
    }

    const cached = this.scenarioTitleCache.get(scenarioId);
    if (cached) {
      return cached;
    }

    try {
      const scenario = await this.scenarioSearch.getById(scenarioId);
      const title = scenario?.title || scenarioId;
      this.scenarioTitleCache.set(scenarioId, title);
      return title;
    } catch (error) {
      this.logger.warn('CompletionSummary: failed to resolve scenario title', error);
      return scenarioId;
    }
  }
}
