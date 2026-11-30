import type {
  Scenario,
  ScenarioIndexEntry,
  ScenarioSearchCriteria,
  ScenarioSearchPage,
} from '../model';

/**
 * Payload for creating or updating a scenario via the scenarios API.
 *
 * @remarks
 * Used by `ScenarioCatalogPort` methods to send scenario data to the backend.
 */
export type ScenarioWritePayload = {
  /** Display title of the scenario. */
  title: string;
  /** Detailed description of the scenario content. */
  description: string;
  /** How cards are sourced for this scenario (manual list or automatic filtering). */
  cardSource: Scenario['cardSource'];
  /** Whether the scenario is published and visible to learners. */
  published: boolean;
  /** Numeric language pair ID from `language_pairs.id`. */
  languagePairId?: number;
  /** Optional course ID (Long on backend). */
  courseId?: number;
  /** Optional program ID (Long on backend). */
  programId?: number;
  /** Optional lesson ID (Long on backend). */
  lessonId?: number;
  /** Payment tier for this scenario. */
  requiredTier?: 'FREE' | 'STARTER' | 'GROWTH' | 'PREMIUM';
  /** Position of the scenario within the lesson. */
  order?: number;
  /** Author's idea text for scenario generation (Markdown). */
  authoringIdea?: string;
};

/**
 * Data-access contract for the scenario catalog.
 *
 * @remarks
 * Implemented by `ScenariosApiService` (HTTP). Mock handlers implement the same
 * contract server-side. Consumers should depend on this port, not on a concrete
 * implementation, so the data source can be swapped without changing callers.
 */
export type ScenarioCatalogPort = {
  /**
   * Searches scenarios by criteria.
   *
   * @param criteria - The search criteria.
   * @returns A page of scenario index entries.
   */
  search(criteria: ScenarioSearchCriteria): Promise<ScenarioSearchPage>;

  /**
   * Retrieves a scenario by ID.
   *
   * @param scenarioId - The scenario ID.
   * @returns The scenario.
   */
  getById(scenarioId: string): Promise<Scenario>;

  /**
   * Batch-retrieves scenarios by IDs.
   *
   * @param scenarioIds - Array of scenario IDs.
   * @returns Array of scenarios.
   */
  getByIdBatch(scenarioIds: readonly string[]): Promise<readonly Scenario[]>;

  /**
   * Retrieves all scenarios bound to a lesson.
   *
   * @param lessonId - The lesson ID.
   * @returns Scenarios of the lesson ordered by `order`.
   */
  getByLessonId(lessonId: string): Promise<readonly Scenario[]>;

  /**
   * Creates a new scenario.
   *
   * @param payload - The scenario write payload.
   * @returns The created scenario.
   */
  create(payload: ScenarioWritePayload): Promise<Scenario>;

  /**
   * Updates an existing scenario.
   *
   * @param scenarioId - The scenario ID.
   * @param payload - The scenario write payload.
   * @returns The updated scenario.
   */
  update(scenarioId: string, payload: ScenarioWritePayload): Promise<Scenario>;

  /**
   * Deletes a scenario by ID.
   *
   * @param scenarioId - The scenario ID.
   */
  delete(scenarioId: string): Promise<void>;

  /**
   * Finds all scenarios that reference a given card.
   *
   * @param cardId - The card ID.
   * @returns Array of scenario index entries that use this card.
   */
  findUsingCard(cardId: string): Promise<readonly ScenarioIndexEntry[]>;
};
