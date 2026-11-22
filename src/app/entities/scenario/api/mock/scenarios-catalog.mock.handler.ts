import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import type {
  Scenario,
  ScenarioIndexEntry,
  ScenarioSearchCriteria,
  ScenarioSearchPage,
} from '../../model';
import { paginateArray } from '../../../../shared/utils/pagination';
import { UserStore } from '../../../user/model/user.store';
import { AuthStore } from '../../../auth/services/auth.store';
import { LanguagePairsApiService } from '../../../language-pair/api/language-pairs-api.service';
import type { LanguagePair } from '../../../language-pair/model/language-pair.types';
import type { ContentLanguage } from '../../../card/model';

import { scenarioToIndexEntry } from '../../mapping/scenario-index.mapper';
import { filterScenarioIndex } from '../../search/scenario-search.utils';
import {
  scenarioUsesCardEntry,
  validateScenarioCardSource,
} from '../../utils/scenario-card-source.utils';
import { cardIndexMatchesPair } from '../../../language-pair/utils/language-pair.utils';
import { isEditableContentAuthor, isSystemAuthor } from '../../../user/lib/system-author.constants';
import { CardsCatalogMockHandler } from '../../../card/api/mock/cards-catalog.mock.handler';
import { ContentSeedRepository } from '../../../content-seed/content-seed.repository';
import { LEGACY_SEED_ID_MAP } from '../../../content-seed/legacy-seed-id-map';
import { loadScenariosFromStorage, saveScenariosToStorage } from '../../storage/scenarios-storage';

import type { ScenarioWritePayload } from '../../repository/scenario-catalog.port';

@Injectable({ providedIn: 'root' })
export class ScenariosCatalogMockHandler {
  private readonly cardsHandler = inject(CardsCatalogMockHandler);
  private readonly userStore = inject(UserStore);
  private readonly authStore = inject(AuthStore);
  private readonly contentSeed = inject(ContentSeedRepository);
  private readonly languagePairsApi = inject(LanguagePairsApiService);

  /** Cache of numeric pair ID → `{ known, learning }` codes. */
  private pairIdCache: Map<number, LanguagePair> | null = null;

  private scenarios: Scenario[] | null = null;

  async search(criteria: ScenarioSearchCriteria): Promise<ScenarioSearchPage> {
    await this.ensureData();

    const filtered = filterScenarioIndex(
      this.scenarios!.map(scenarioToIndexEntry),
      criteria,
      this.userStore.user().id,
    );

    return paginateArray(filtered, criteria.page);
  }

  async getById(scenarioId: string): Promise<Scenario> {
    await this.ensureData();

    const scenario = this.findScenario(scenarioId);
    if (!scenario) {
      throw notFound('Сценарий не найден');
    }

    return scenario;
  }

  async getByIdBatch(scenarioIds: readonly string[]): Promise<readonly Scenario[]> {
    await this.ensureData();

    const ids = new Set(scenarioIds.map((id) => this.resolveScenarioId(id)));
    const results: Scenario[] = [];

    for (const scenario of this.scenarios!) {
      if (ids.has(scenario.id)) {
        results.push(scenario);
      }
    }

    return results;
  }

  async getByLessonId(lessonId: string): Promise<readonly Scenario[]> {
    await this.ensureData();

    return this.scenarios!.filter((scenario) => scenario.lessonId === lessonId).sort(
      (left, right) => (left.order ?? 0) - (right.order ?? 0),
    );
  }

  async create(payload: ScenarioWritePayload): Promise<Scenario> {
    await this.ensureData();
    const languagePair = await this.resolveLanguagePair(payload.languagePairId);
    await this.assertValidCardSource(payload.cardSource, languagePair);

    const scenario: Scenario = {
      id: crypto.randomUUID(),
      title: payload.title,
      description: payload.description,
      authorId: this.userStore.user().id,
      cardSource: payload.cardSource,
      published: payload.published,
      updatedAt: new Date().toISOString(),
      languagePairId: payload.languagePairId,
      languagePair,
      courseId: payload.courseId ? String(payload.courseId) : undefined,
      programId: payload.programId ? String(payload.programId) : undefined,
      lessonId: payload.lessonId ? String(payload.lessonId) : undefined,
      requiredTier: payload.requiredTier ?? 'FREE',
      order: payload.order,
      authoringIdea: payload.authoringIdea,
      ideaUpdatedAt: payload.authoringIdea ? new Date().toISOString() : undefined,
    };

    this.scenarios = [...this.scenarios!, scenario];
    this.persist();
    return scenario;
  }

  async update(scenarioId: string, payload: ScenarioWritePayload): Promise<Scenario> {
    await this.ensureData();

    const current = this.findScenario(scenarioId);
    if (!current) {
      throw notFound('Сценарий не найден');
    }

    this.assertCanEdit(current);
    const languagePairId = payload.languagePairId ?? current.languagePairId;
    const languagePair = await this.resolveLanguagePair(languagePairId);
    await this.assertValidCardSource(payload.cardSource, languagePair);

    const nextAuthoringIdea =
      payload.authoringIdea !== undefined ? payload.authoringIdea : current.authoringIdea;
    const nextIdeaUpdatedAt =
      payload.authoringIdea !== undefined && payload.authoringIdea !== current.authoringIdea
        ? new Date().toISOString()
        : current.ideaUpdatedAt;

    const updated: Scenario = isSystemAuthor(current.authorId)
      ? {
          ...current,
          title: payload.title,
          description: payload.description,
          published: payload.published,
          order: payload.order,
          updatedAt: new Date().toISOString(),
          authoringIdea: nextAuthoringIdea,
          ideaUpdatedAt: nextIdeaUpdatedAt,
        }
      : {
          ...current,
          title: payload.title,
          description: payload.description,
          cardSource: payload.cardSource,
          published: payload.published,
          order: payload.order,
          updatedAt: new Date().toISOString(),
          languagePairId,
          languagePair,
          authoringIdea: nextAuthoringIdea,
          ideaUpdatedAt: nextIdeaUpdatedAt,
        };

    this.scenarios = this.scenarios!.map((item) => (item.id === current.id ? updated : item));
    this.persist();
    return updated;
  }

  /**
   * Adds a card to the scenario's `cardSource.cardIds` list.
   *
   * @param scenarioId - The scenario ID.
   * @param cardId - The card ID.
   * @param order - Optional 1-based position.
   * @returns The updated scenario.
   */
  async addCard(scenarioId: string, cardId: string, order?: number): Promise<Scenario> {
    await this.ensureData();
    const current = this.findScenario(scenarioId);
    if (!current) {
      throw notFound('Сценарий не найден');
    }
    if (current.cardSource.mode === 'criteria') {
      throw new Error('Нельзя добавить карточку в сценарий по критериям');
    }

    const cardIds = [...current.cardSource.cardIds];
    if (!cardIds.includes(cardId)) {
      const position = order !== undefined ? Math.max(0, order - 1) : cardIds.length;
      cardIds.splice(position, 0, cardId);
    }

    return this.saveCardSource(scenarioId, current, cardIds);
  }

  /**
   * Removes a card from the scenario's `cardSource.cardIds` list.
   *
   * @param scenarioId - The scenario ID.
   * @param cardId - The card ID.
   * @returns The updated scenario.
   */
  async removeCard(scenarioId: string, cardId: string): Promise<Scenario> {
    await this.ensureData();
    const current = this.scenarios!.find((item) => item.id === scenarioId);
    if (!current) {
      throw notFound('Сценарий не найден');
    }
    if (current.cardSource.mode === 'criteria') {
      throw new Error('Нельзя удалить карточку из сценария по критериям');
    }

    return this.saveCardSource(
      scenarioId,
      current,
      current.cardSource.cardIds.filter((id) => id !== cardId),
    );
  }

  /**
   * Moves a card to a new 1-based position inside the scenario.
   *
   * @param scenarioId - The scenario ID.
   * @param cardId - The card ID.
   * @param order - The new 1-based position.
   * @returns The updated scenario.
   */
  async moveCard(scenarioId: string, cardId: string, order: number): Promise<Scenario> {
    await this.ensureData();
    const current = this.findScenario(scenarioId);
    if (!current) {
      throw notFound('Сценарий не найден');
    }
    if (current.cardSource.mode === 'criteria') {
      throw new Error('Нельзя изменить порядок в сценарии по критериям');
    }

    const cardIds = current.cardSource.cardIds.filter((id) => id !== cardId);
    const position = Math.min(Math.max(0, order - 1), cardIds.length);
    cardIds.splice(position, 0, cardId);

    return this.saveCardSource(scenarioId, current, cardIds);
  }

  private saveCardSource(
    scenarioId: string,
    current: Scenario,
    cardIds: readonly string[],
  ): Scenario {
    const updated: Scenario = {
      ...current,
      cardSource:
        current.cardSource.mode === 'snapshot'
          ? { ...current.cardSource, cardIds }
          : { mode: 'fixed', cardIds },
      updatedAt: new Date().toISOString(),
    };

    this.scenarios = this.scenarios!.map((item) => (item.id === current.id ? updated : item));
    this.persist();
    return updated;
  }

  async delete(scenarioId: string): Promise<void> {
    await this.ensureData();

    const current = this.findScenario(scenarioId);
    if (!current) {
      throw notFound('Сценарий не найден');
    }

    this.assertCanEdit(current);
    this.scenarios = this.scenarios!.filter((item) => item.id !== current.id);
    this.persist();
  }

  /**
   * Finds all scenarios that use the given card as a source.
   *
   * @param cardId - The unique identifier of the card.
   * @returns An array of `ScenarioIndexEntry` for matching scenarios.
   */
  async findUsingCard(cardId: string): Promise<readonly ScenarioIndexEntry[]> {
    await this.ensureData();
    await this.cardsHandler.ensureIndexForCardLookup();

    const entry = await this.cardsHandler.getIndexEntry(cardId);
    if (!entry) {
      return [];
    }

    return this.scenarios!.filter((scenario) =>
      scenarioUsesCardEntry(scenario.cardSource, entry),
    ).map(scenarioToIndexEntry);
  }

  resetCache(): void {
    this.scenarios = null;
  }

  /**
   * Резолвит legacy ID сценария в детерминированный v4 ID.
   */
  private resolveScenarioId(scenarioId: string): string {
    return LEGACY_SEED_ID_MAP[scenarioId] ?? scenarioId;
  }

  /**
   * Находит сценарий по ID, legacy ID или title.
   */
  private findScenario(scenarioId: string): Scenario | undefined {
    const resolvedId = this.resolveScenarioId(scenarioId);
    return (
      this.scenarios!.find((item) => item.id === resolvedId) ??
      this.scenarios!.find((item) => item.id === scenarioId) ??
      this.scenarios!.find((item) => item.title === scenarioId)
    );
  }

  /**
   * Resolves a numeric `languagePairId` to a `LanguagePair` code pair
   * using the cached `/language-pairs` endpoint.
   */
  private async resolveLanguagePair(
    languagePairId: number | undefined,
  ): Promise<LanguagePair | undefined> {
    if (languagePairId == null) return undefined;

    if (!this.pairIdCache) {
      try {
        const all = await this.languagePairsApi.listAll();
        this.pairIdCache = new Map(
          all.map((p) => [
            p.id,
            { known: p.knownCode as ContentLanguage, learning: p.learningCode as ContentLanguage },
          ]),
        );
      } catch {
        this.pairIdCache = new Map();
      }
    }

    const result = this.pairIdCache.get(languagePairId);
    return result ?? undefined;
  }

  private async ensureData(): Promise<void> {
    await this.contentSeed.preload();
    this.scenarios = [...loadScenariosFromStorage()];
  }

  private persist(): void {
    saveScenariosToStorage(this.scenarios!);
  }

  private assertCanEdit(scenario: Scenario): void {
    const user = this.authStore.user();
    if (!user || !isEditableContentAuthor(scenario.authorId, user.id, user.roles)) {
      throw forbidden('Нельзя изменять чужой сценарий');
    }
  }

  private async assertValidCardSource(
    source: Scenario['cardSource'],
    languagePair?: import('../../../language-pair/model/language-pair.types').LanguagePair,
  ): Promise<void> {
    const error = await validateScenarioCardSource(source, async (cardId) => {
      try {
        await this.cardsHandler.getById(cardId);
        return true;
      } catch {
        return false;
      }
    });

    if (error) {
      throw badRequest(error.message);
    }

    if (!languagePair) {
      return;
    }

    if (source.mode === 'fixed' || source.mode === 'snapshot') {
      for (const cardId of source.cardIds) {
        const entry = await this.cardsHandler.getIndexEntry(cardId);
        if (entry && !cardIndexMatchesPair(entry, languagePair)) {
          throw badRequest(`Карточка ${cardId} не соответствует курсу сценария`);
        }
      }
    }
  }
}

function notFound(message: string): HttpErrorResponse {
  return new HttpErrorResponse({
    status: 404,
    statusText: 'Not Found',
    error: { message },
  });
}

function forbidden(message: string): HttpErrorResponse {
  return new HttpErrorResponse({
    status: 403,
    statusText: 'Forbidden',
    error: { message },
  });
}

function badRequest(message: string): HttpErrorResponse {
  return new HttpErrorResponse({
    status: 400,
    statusText: 'Bad Request',
    error: { message },
  });
}
