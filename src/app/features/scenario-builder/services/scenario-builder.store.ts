import { Injectable, computed, inject, signal } from '@angular/core';

import { AppLoggerService } from '../../../shared/logger/app-logger.service';
import {
  DEFAULT_CRITERIA_LIMIT,
  buildSnapshotCardSource,
  hasCardSearchFilters,
  resolveScenarioCardIds,
  validateScenarioCardSource,
} from '../../../entities/scenario/utils/scenario-card-source.utils';
import { activeLanguagePairCriteria } from '../../../entities/language-pair/utils/language-pair-scope.utils';
import { CardSearchService } from '../../../entities/card';
import { CourseSearchService } from '../../../entities/course';
import { ScenarioSearchService } from '../../../entities/scenario';
import { LanguagePairsApiService } from '../../../entities/language-pair/api';
import type { LanguagePair } from '../../../entities/language-pair/model/language-pair.types';
import type { CourseIndexEntry } from '../../../entities/course/model';
import type {
  Scenario,
  ScenarioIndexEntry,
  ScenarioListScope,
} from '../../../entities/scenario/model';
import type { Card, ScenarioCardSource } from '../../../entities/card/model';
import { sanitizePlainText } from '../../../shared/security';
import { UserStore } from '../../../entities/user/model/user.store';
import { AuthStore } from '../../../entities/auth/services/auth.store';
import { isEditableContentAuthor } from '../../../entities/user/lib/system-author.constants';
import { AppSettingsService } from '../../../shared/api/app-settings.service';
import { ScenarioDraft, ScenarioEditorMode } from '../types';
import type { ScenarioFormDraft } from '../utils/scenario-form-draft.utils';
import { emptyScenarioFormDraft } from '../utils/scenario-form-draft.utils';

const sanitizeTitle = (value: string): string => sanitizePlainText(value, 128);
const sanitizeDescription = (value: string): string => sanitizePlainText(value, 512);

/**
 * Store for the scenario builder feature.
 *
 * @remarks
 * Manages scenario list state (pagination, filtering, sorting), editor state
 * (create/edit), and card source validation. Uses Angular Signals for reactive state.
 */
@Injectable({ providedIn: 'root' })
export class ScenarioBuilderStore {
  private readonly scenarioSearchService = inject(ScenarioSearchService);
  private readonly cardSearchService = inject(CardSearchService);
  private readonly courseSearchService = inject(CourseSearchService);
  private readonly languagePairsApi = inject(LanguagePairsApiService);
  private readonly userStore = inject(UserStore);
  private readonly authStore = inject(AuthStore);
  private readonly logger = inject(AppLoggerService);
  private readonly appSettings = inject(AppSettingsService);

  /** Cache: languagePairId → { known, learning } resolved from `/language-pairs`. */
  private pairCache: Record<number, LanguagePair> = {};
  private pairCacheLoaded = false;

  private async ensurePairCache(): Promise<void> {
    if (this.pairCacheLoaded) return;
    try {
      const pairs = await this.languagePairsApi.listAll();
      for (const p of pairs) {
        this.pairCache[p.id] = {
          known: p.knownCode as LanguagePair['known'],
          learning: p.learningCode as LanguagePair['learning'],
        };
      }
    } catch {
      // /language-pairs may require auth (403) — fallback
      this.pairCache[1] = {
        known: 'ru' as LanguagePair['known'],
        learning: 'en' as LanguagePair['learning'],
      };
    }
    this.pairCacheLoaded = true;
  }

  private async resolveLanguagePair(pairId: number | undefined): Promise<LanguagePair | undefined> {
    if (!pairId) return undefined;
    await this.ensurePairCache();
    return this.pairCache[pairId];
  }

  /** Current page of scenario index entries. */
  readonly indexItems = signal<readonly ScenarioIndexEntry[]>([]);
  /** Total number of scenarios matching the current filter. */
  readonly totalItems = signal(0);
  /** Current zero-based page index. */
  readonly pageIndex = signal(0);
  /** Number of items per page. */
  readonly pageSize = signal(this.appSettings.defaultPageSize());
  /** Search query text. */
  readonly listQuery = signal('');
  /** Current list scope (e.g. 'mine', 'all', 'course'). */
  readonly listScope = signal<ScenarioListScope>('mine');
  /** Optional course filter ID. */
  readonly listCourseId = signal<string | null>(null);
  /** Available courses for the current language pair. */
  readonly courses = signal<readonly CourseIndexEntry[]>([]);

  /** Whether the list is being loaded. */
  readonly loading = signal(false);
  /** Whether the editor is loading a scenario. */
  readonly editorLoading = signal(false);
  /** Error message, if any. */
  readonly error = signal<string | null>(null);
  /** Current editor mode ('list', 'create', or 'edit'). */
  readonly editorMode = signal<ScenarioEditorMode>('list');
  /** ID of the scenario currently being edited. */
  readonly editingScenarioId = signal<string | null>(null);
  /** The scenario currently being edited (or null). */
  readonly editingScenario = signal<Scenario | null>(null);

  /** Whether the current scenario is read-only (not authored by the current user). */
  readonly isReadOnly = computed(() => {
    const scenario = this.editingScenario();
    if (!scenario) {
      return false;
    }

    const user = this.authStore.user();
    if (!user) {
      return true;
    }

    return !isEditableContentAuthor(scenario.authorId, user.id, user.roles);
  });

  /**
   * Loads the scenario list based on current filters and pagination.
   *
   * @remarks
   * Sets `indexItems` and `totalItems` from the API response.
   * Applies the current query, scope, course filter, and language pair criteria.
   */
  async loadList(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    try {
      const pair = this.userStore.languagePair();
      const courseId = this.listCourseId();
      const page = await this.scenarioSearchService.search({
        query: this.listQuery().trim(),
        scope: this.listScope(),
        courseId: courseId ?? undefined,
        ...activeLanguagePairCriteria(pair),
        page: { page: this.pageIndex(), pageSize: this.pageSize() },
      });

      this.indexItems.set(page.items);
      this.totalItems.set(page.totalItems);
    } catch (error) {
      this.logger.error('ScenarioBuilder: failed to load scenario list', error);
      this.error.set('Не удалось загрузить список сценариев');
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Loads both the scenario list and available courses.
   *
   * @remarks
   * Calls `loadList()` and `loadCourses()` sequentially.
   * Used during component initialization.
   */
  async load(): Promise<void> {
    await this.loadList();
    await this.loadCourses();
  }

  /**
   * Loads available courses (all language pairs).
   *
   * @remarks
   * Fetches up to 100 courses without language-pair filtering — the
   * scenario builder lets users bind a scenario to any course regardless
   * of the current language pair.
   * On error, sets an empty array (never throws).
   */
  async loadCourses(): Promise<void> {
    try {
      const page = await this.courseSearchService.search({
        scope: 'all',
        page: { page: 0, pageSize: 100 },
      });
      this.courses.set(page.items);
    } catch (error) {
      this.logger.error('ScenarioBuilder: failed to load courses', error);
      this.courses.set([]);
    }
  }

  /**
   * Sets the search query and resets to page 0.
   *
   * @param query - The search query text.
   */
  setListQuery(query: string): void {
    this.listQuery.set(query);
    this.pageIndex.set(0);
  }

  /**
   * Sets the list scope and resets to page 0.
   *
   * @param scope - The new scope ('mine', 'all', or 'course').
   * @remarks
   * Resets `pageIndex` to 0 to show the first page of the new scope.
   */
  setListScope(scope: ScenarioListScope): void {
    this.listScope.set(scope);
    this.pageIndex.set(0);
  }

  /**
   * Sets the course filter and reloads the list.
   *
   * @param courseId - The course ID to filter by, or `null` to remove the filter.
   */
  async setListCourseId(courseId: string | null): Promise<void> {
    this.listCourseId.set(courseId);
    this.pageIndex.set(0);
    await this.loadList();
  }

  /**
   * Sets pagination parameters.
   *
   * @param pageIndex - The new zero-based page index.
   * @param pageSize - The new page size.
   */
  setPage(pageIndex: number, pageSize: number): void {
    this.pageIndex.set(pageIndex);
    this.pageSize.set(pageSize);
  }

  /**
   * Enters create mode for a new scenario.
   *
   * @remarks
   * Resets editor state (mode, editingScenarioId, editingScenario, error).
   */
  startCreate(): void {
    this.editorMode.set('create');
    this.editingScenarioId.set(null);
    this.editingScenario.set(null);
    this.error.set(null);
  }

  /**
   * Creates a new scenario draft with default values and optional context.
   *
   * @param context - Optional context pre-filled from the content explorer tree.
   * @returns A new ScenarioFormDraft with auto-incremented order.
   *
   * @remarks
   * The order is resolved from the backend (`max(scenario_order) + 1`).
   * The previous implementation filtered the `/scenarios` list by `lessonId`,
   * but that endpoint ignores `lessonId` and only returns tier-accessible
   * scenarios, so the computed maximum was always `0` (order `1`).
   */
  async createDraft(context?: {
    languagePairId?: number;
    courseId?: string;
    programId?: string;
    lessonId?: string;
  }): Promise<ScenarioFormDraft> {
    let order = 1;

    try {
      order = await this.scenarioSearchService.getNextOrder();
    } catch (error) {
      this.logger.error('ScenarioBuilder: failed to resolve next scenario order', error);
    }

    const draft = emptyScenarioFormDraft(order);
    if (context?.languagePairId) {
      draft.languagePairId = context.languagePairId;
    }
    if (context?.courseId) {
      draft.courseId = context.courseId;
    }
    if (context?.programId) {
      draft.programId = context.programId;
    }
    if (context?.lessonId) {
      draft.lessonId = context.lessonId;
    }
    return draft;
  }

  /**
   * Enters edit mode and loads the scenario by ID.
   *
   * @param scenarioId - The scenario ID to edit.
   */
  async startEdit(scenarioId: string): Promise<void> {
    this.editorLoading.set(true);
    this.error.set(null);

    try {
      const scenario = await this.scenarioSearchService.getById(scenarioId);
      this.editorMode.set('edit');
      this.editingScenarioId.set(scenarioId);
      this.editingScenario.set(scenario);
    } catch (error) {
      this.logger.error('ScenarioBuilder: failed to load scenario for edit', error);
      this.error.set('Не удалось загрузить сценарий');
    } finally {
      this.editorLoading.set(false);
    }
  }

  /**
   * Exits edit mode and returns to list view.
   *
   * @remarks
   * Resets editor state (mode, editingScenarioId, editingScenario, error).
   */
  cancelEdit(): void {
    this.editorMode.set('list');
    this.editingScenarioId.set(null);
    this.editingScenario.set(null);
    this.error.set(null);
  }

  /**
   * Creates a new scenario from a draft.
   *
   * @param draft - The scenario draft.
   * @returns The created `Scenario`, or `null` on validation or API error.
   */
  async createScenario(draft: ScenarioDraft): Promise<Scenario | null> {
    if (draft.order !== undefined && draft.order <= 0) {
      this.error.set('Порядок сценария должен быть ≥ 1');
      return null;
    }

    const payload = await this.normalizeDraft(draft);
    if (!payload) {
      return null;
    }

    try {
      const scenario = await this.scenarioSearchService.create(payload);
      this.cancelEdit();
      await this.loadList();
      return scenario;
    } catch (error) {
      this.logger.error('ScenarioBuilder: failed to create scenario', error);
      this.error.set('Не удалось создать сценарий');
      return null;
    }
  }

  /**
   * Updates an existing scenario from a draft.
   *
   * @param scenarioId - The scenario ID to update.
   * @param draft - The scenario draft.
   * @returns `true` if updated successfully, `false` on validation or API error.
   */
  async updateScenario(scenarioId: string, draft: ScenarioDraft): Promise<boolean> {
    if (this.isReadOnly()) {
      this.error.set('Нельзя изменять чужой сценарий');
      return false;
    }

    const payload = await this.normalizeDraft(draft);
    if (!payload) {
      return false;
    }

    try {
      await this.scenarioSearchService.update(scenarioId, payload);
      this.cancelEdit();
      await this.loadList();
      return true;
    } catch (error) {
      this.logger.error('ScenarioBuilder: failed to update scenario', error);
      this.error.set('Не удалось сохранить сценарий');
      return false;
    }
  }

  /**
   * Deletes a scenario by ID.
   *
   * @remarks
   * Checks access rights (only the author can delete). If the deleted scenario is currently
   * being edited, cancels the editing state.
   *
   * Ownership is validated for ANY scenario ID: the caller may pass an `entry`
   * resolved outside the current list page (e.g. a scenario node in the
   * Content Explorer tree); otherwise the entry is looked up in the loaded
   * list; when the scenario is not present there either, it is fetched by ID.
   * If ownership cannot be proven, deletion is rejected (fail-safe).
   *
   * @param scenarioId - The scenario ID to delete.
   * @param entry - Optional index entry of the scenario (from the caller's
   *   own data source), used for the ownership check when the scenario is not
   *   in the current list page.
   */
  async deleteScenario(scenarioId: string, entry?: ScenarioIndexEntry): Promise<void> {
    const user = this.authStore.user();
    const item = entry ?? this.indexItems().find((scenario) => scenario.id === scenarioId);

    let authorId = item?.authorId;
    if (!authorId && user) {
      // Сценарий вне текущей страницы списка (и без entry от вызывающего):
      // загружаем его по ID, чтобы проверить владение.
      try {
        const scenario = await this.scenarioSearchService.getById(scenarioId);
        authorId = scenario.authorId;
      } catch (error) {
        this.logger.error('ScenarioBuilder: failed to load scenario for ownership check', error);
      }
    }

    if (!user || !authorId || !isEditableContentAuthor(authorId, user.id, user.roles)) {
      this.error.set('Нельзя удалять чужой сценарий');
      return;
    }

    this.error.set(null);
    try {
      await this.scenarioSearchService.delete(scenarioId);
      if (this.editingScenarioId() === scenarioId) {
        this.cancelEdit();
      }
      await this.loadList();
    } catch (error) {
      this.logger.error('ScenarioBuilder: failed to delete scenario', error);
      this.error.set('Не удалось удалить сценарий');
    }
  }

  /**
   * Retrieves the title of a card by its ID.
   *
   * @remarks
   * Falls back to the card ID if the API call fails.
   *
   * @param cardId - The card ID.
   * @returns The card title, or the card ID as fallback.
   */
  async cardTitle(cardId: string): Promise<string> {
    try {
      const card = await this.cardSearchService.getCardById(cardId);
      return card.title;
    } catch {
      return cardId;
    }
  }

  /**
   * Validates that all card IDs in a fixed card source exist.
   *
   * @param cardIds - Array of card IDs to validate.
   * @returns Array of valid card IDs (missing cards are filtered out).
   */
  async validateFixedCardIds(cardIds: readonly string[]): Promise<readonly string[]> {
    const valid: string[] = [];

    for (const cardId of cardIds) {
      try {
        await this.cardSearchService.getCardById(cardId);
        valid.push(cardId);
      } catch {
        // skip missing
      }
    }

    return valid;
  }

  /**
   * Builds a snapshot card source from search criteria.
   *
   * @param criteria - The card search criteria.
   * @param limit - Maximum number of cards to include.
   * @param sort - Optional sort configuration.
   * @param seed - Optional seed for deterministic results.
   * @returns A snapshot card source, or `null` on error.
   */
  async buildSnapshotFromCriteria(
    criteria: Omit<import('../../../entities/card/model').CardSearchCriteria, 'page'>,
    limit: number,
    sort?: import('../../../entities/scenario/model').ScenarioCardSort,
    seed?: string,
  ): Promise<ScenarioCardSource | null> {
    if (!hasCardSearchFilters(criteria)) {
      this.error.set('Укажите критерии перед созданием snapshot');
      return null;
    }

    const cardIds = await resolveScenarioCardIds(
      { mode: 'criteria', criteria, limit, sort, seed },
      this.cardSearchService,
    );

    if (cardIds.length === 0) {
      this.error.set('По критериям не найдено карточек');
      return null;
    }

    return buildSnapshotCardSource(cardIds, criteria, limit);
  }

  /**
   * Normalizes and validates a scenario draft.
   *
   * @remarks
   * Sanitizes title, description. Normalizes the card source
   * based on its mode (fixed, snapshot, or criteria). Returns null if validation fails.
   *
   * @param draft - The user-provided scenario draft.
   * @returns A ScenarioWritePayload for the API, or null if validation fails.
   * @private
   */
  private async normalizeDraft(
    draft: ScenarioDraft,
  ): Promise<
    import('../../../entities/scenario/api/scenarios-api.service').ScenarioWritePayload | null
  > {
    const title = sanitizeTitle(draft.title);
    const description = sanitizeDescription(draft.description);
    const cardSource = await this.normalizeCardSource(draft.cardSource, draft.languagePairId);

    if (!title) {
      this.error.set('Укажите название сценария');
      return null;
    }

    if (!cardSource) {
      return null;
    }

    return {
      title,
      description,
      cardSource,
      published: draft.published,
      languagePairId: draft.languagePairId,
      courseId: draft.courseId ? Number(draft.courseId) : undefined,
      programId: draft.programId ? Number(draft.programId) : undefined,
      lessonId: draft.lessonId ? Number(draft.lessonId) : undefined,
      requiredTier: draft.requiredTier ?? 'FREE',
      order: draft.order,
      authoringIdea: draft.authoringIdea,
    };
  }

  /**
   * Normalizes the card source based on its mode.
   *
   * @remarks
   * - `fixed`: validates that all card IDs exist and match the language pair.
   * - `snapshot`: validates that all card IDs exist and match the language pair.
   * - `criteria`: trims query and returns the criteria as-is.
   *
   * @param source - The card source to normalize.
   * @param languagePairId - The numeric language pair ID for validation.
   * @returns A normalized ScenarioCardSource, or null if validation fails.
   * @private
   */
  private async normalizeCardSource(
    source: ScenarioCardSource,
    languagePairId: number | undefined,
  ): Promise<ScenarioCardSource | null> {
    const cardExists = async (cardId: string): Promise<boolean> => {
      try {
        await this.cardSearchService.getCardById(cardId);
        return true;
      } catch {
        return false;
      }
    };

    const languagePair = await this.resolveLanguagePair(languagePairId);

    if (source.mode === 'fixed') {
      const cardIds = [
        ...new Set((await this.validateFixedCardIds(source.cardIds)).filter(Boolean)),
      ];

      const error = await validateScenarioCardSource({ mode: 'fixed', cardIds }, cardExists);

      if (error) {
        this.error.set(error.message);
        return null;
      }

      const pairError = await this.validateCardIdsMatchPair(cardIds, languagePair, languagePairId);
      if (pairError) {
        this.error.set(pairError);
        return null;
      }

      return { mode: 'fixed', cardIds };
    }

    if (source.mode === 'snapshot') {
      const error = await validateScenarioCardSource(source, cardExists);
      if (error) {
        this.error.set(error.message);
        return null;
      }

      const pairError = await this.validateCardIdsMatchPair(
        source.cardIds,
        languagePair,
        languagePairId,
      );
      if (pairError) {
        this.error.set(pairError);
        return null;
      }

      return source;
    }

    const error = await validateScenarioCardSource(source, cardExists);
    if (error) {
      this.error.set(error.message);
      return null;
    }

    return {
      mode: 'criteria',
      criteria: {
        query: source.criteria.query?.trim() || undefined,
        knownLanguage: source.criteria.knownLanguage,
        learningLanguage: source.criteria.learningLanguage,
        difficulty: source.criteria.difficulty,
        kinds: source.criteria.kinds?.length ? source.criteria.kinds : undefined,
        tags: source.criteria.tags?.length ? source.criteria.tags : undefined,
      },
      limit: source.limit ?? DEFAULT_CRITERIA_LIMIT,
      sort: source.sort,
      seed: source.seed,
    };
  }

  /**
   * Validates that all card IDs match the given language pair.
   *
   * @remarks
   * Reads each card through `CardSearchService` (the real API — NOT the local
   * mock index) and compares its language pair with the scenario's. The local
   * index derives a default `ru → en` pair for cards whose metadata lacks
   * `knownLanguage`/`learningLanguage` (e.g. seeded course bundles), which used
   * to produce false "card does not match scenario course" errors when saving
   * an unrelated change such as the order.
   *
   * Validation is skipped per card when neither the card's `languagePairId` nor
   * its explicit `knownLanguage`/`learningLanguage` metadata is available — we
   * cannot prove a mismatch in that case.
   *
   * @param cardIds - The card IDs to validate.
   * @param languagePair - The expected language pair (or undefined to skip).
   * @param languagePairId - The expected numeric pair ID (or undefined).
   * @returns An error message if validation fails, or null.
   * @private
   */
  private async validateCardIdsMatchPair(
    cardIds: readonly string[],
    languagePair: LanguagePair | undefined,
    languagePairId: number | undefined,
  ): Promise<string | null> {
    if (!languagePair && languagePairId == null) {
      return null;
    }

    const expectedPairId =
      languagePairId != null && !Number.isNaN(Number(languagePairId))
        ? Number(languagePairId)
        : undefined;

    for (const cardId of cardIds) {
      let card: Card | undefined;
      try {
        card = await this.cardSearchService.getCardById(cardId);
      } catch {
        // Card existence is validated separately; skip pair check when the
        // card cannot be loaded.
        continue;
      }

      const cardPairId =
        card?.languagePairId != null && card.languagePairId !== ''
          ? Number(card.languagePairId)
          : undefined;

      if (expectedPairId != null && cardPairId != null && !Number.isNaN(cardPairId)) {
        if (cardPairId !== expectedPairId) {
          return `Карточка ${cardId} не соответствует курсу сценария`;
        }
        continue;
      }

      const cardKnown = card?.meta?.knownLanguage;
      const cardLearning = card?.meta?.learningLanguage;
      if (languagePair && cardKnown && cardLearning) {
        if (cardKnown !== languagePair.known || cardLearning !== languagePair.learning) {
          return `Карточка ${cardId} не соответствует курсу сценария`;
        }
      }
    }

    return null;
  }
}
