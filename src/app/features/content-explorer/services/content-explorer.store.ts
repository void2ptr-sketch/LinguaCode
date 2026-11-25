/**
 * Store for the content explorer tree (Course → Program → Lesson → Scenario → Card).
 *
 * @remarks
 * Lazy-loading tree: roots are course catalog entries; expanding a node loads
 * its children by existing ID references (`programIds`, `lessons`, `scenarioIds`,
 * `cardSource`) via existing entity services — no new backend endpoints.
 *
 * Each node is a `ExplorerNode` instance holding its own signals, so mutating
 * a node updates only the affected template bindings.
 */
import { Injectable, inject, signal } from '@angular/core';

import { CourseSearchService } from '../../../entities/course/search/course-search.service';
import type { CourseIndexEntry, CourseWithPrograms } from '../../../entities/course/model';
import type { Lesson } from '../../../entities/course/model/lesson.types';
import { LessonsApiService } from '../../../entities/lesson/api/lessons-api.service';
import { ProgramsApiService } from '../../../entities/program/api/programs-api.service';
import type { ProgramWithLessons } from '../../../entities/program/model/program.types';
import type { ProgramIndexEntry } from '../../../entities/program/model/program-search.types';
import { ScenarioSearchService } from '../../../entities/scenario/search/scenario-search.service';
import type { Scenario } from '../../../entities/scenario/model/scenario.types';
import type { ScenarioIndexEntry } from '../../../entities/scenario/model/scenario-index.types';
import type { ScenarioCardSource } from '../../../entities/scenario/model/scenario-card-source.types';
import { CardSearchService } from '../../../entities/card/search/card-search.service';
import type { CardIndexEntry } from '../../../entities/card/model/card-index.types';
import { AuthStore } from '../../../entities/auth/services/auth.store';
import { isEditableContentAuthor } from '../../../entities/user/lib/system-author.constants';
import { AppLoggerService } from '../../../shared/logger/app-logger.service';

import {
  compareEntityOrder,
  compareExplorerOrder,
  EXPLORER_ORDER_FALLBACK,
  normalizeExplicitOrder,
  normalizeExplorerOrder,
  type ExplorerNodeKind,
  type ExplorerRevealTarget,
} from '../types/content-explorer.types';

const ROOT_PAGE_SIZE = 100;
/** Page size for entity catalog searches (courses / programs / scenarios). */
const SEARCH_PAGE_SIZE = 100;
/** Max number of per-card fallback lookups when the index cache misses. */
const MAX_CARD_FALLBACK_LOOKUPS = 20;

/** A single node of the content explorer tree. */
export class ExplorerNode {
  /** Node kind — which entity level this node represents. */
  readonly kind: ExplorerNodeKind;
  /** Entity ID. */
  readonly id: string;
  /**
   * Unique registry key of this node: `${kind}:${id}`.
   *
   * @remarks
   * Entity IDs are NOT unique across levels (the backend numbers courses,
   * programs, lessons and scenarios each from 1), so a flat ID map would
   * create parent-chain collisions and infinite breadcrumb loops.
   */
  readonly key: string;
  /**
   * Parent node registry key; `null` for root (course) nodes.
   *
   * @remarks
   * Mutable: {@link ContentExplorerStore.relocateNode} re-parents a node when
   * the user changes its placement in an authoring dialog.
   */
  parentId: string | null;

  /**
   * Sort position among siblings.
   *
   * @remarks
   * Derived from `<entity>_order` (`program_order`, `lesson_order`,
   * `scenario_order`, `card_order`, `course_order`) and normalized by the
   * store. Siblings are always rendered in ascending order; nodes without an
   * explicit order get {@link EXPLORER_ORDER_FALLBACK} and keep their source
   * order (stable sort).
   *
   * Mutable: `refreshNode()` updates it after an order change.
   */
  order: number;

  /** Display title (kept in a signal so refreshes re-render). */
  readonly title = signal<string>('');
  /** Secondary line: counts, language pair, status. */
  readonly meta = signal<string>('');

  /** Loaded children; `null` means «not loaded yet». Empty array = leaf. */
  readonly children = signal<readonly ExplorerNode[] | null>(null);
  /** Whether the node is expanded in the tree. */
  readonly expanded = signal(false);
  /** Whether child loading is in progress. */
  readonly loadingChildren = signal(false);
  /** Child loading error message, if any. */
  readonly childError = signal<string | null>(null);

  /** Whether the current user may edit this entity (dialogs enforce too). */
  readonly editable: boolean;
  /** Shared entity: card referenced by multiple scenarios (badge in UI). */
  readonly shared: boolean;
  /** Virtual node: not an entity itself (e.g. «набор по критериям»). */
  readonly virtual: boolean;

  /** Kind-specific payload (ProgramWithLessons / Lesson / Scenario / CardIndexEntry / CourseIndexEntry). */
  data: unknown;

  constructor(params: {
    kind: ExplorerNodeKind;
    id: string;
    parentId: string | null;
    title: string;
    meta?: string;
    order?: number;
    editable?: boolean;
    shared?: boolean;
    virtual?: boolean;
    data?: unknown;
  }) {
    this.kind = params.kind;
    this.id = params.id;
    this.key = `${params.kind}:${params.id}`;
    this.parentId = params.parentId;
    this.order = params.order ?? EXPLORER_ORDER_FALLBACK;
    this.title.set(params.title);
    this.meta.set(params.meta ?? '');
    this.editable = params.editable ?? true;
    this.shared = params.shared ?? false;
    this.virtual = params.virtual ?? false;
    this.data = params.data;
  }
}

/** Result of `reveal()` — whether the target chain was fully resolved. */
export type ExplorerRevealResult = { found: boolean; node: ExplorerNode | null };

/**
 * Target placement of a node after an authoring dialog is saved.
 *
 * @remarks
 * Mirrors the shared `HierarchyValue` but only the levels relevant for tree
 * re-parenting. The store derives the direct parent from the node kind:
 * program → course, lesson → program, scenario → lesson, card → scenario.
 */
export type ExplorerPlacement = {
  courseId?: string;
  programId?: string;
  lessonId?: string;
  scenarioId?: string;
};

@Injectable({ providedIn: 'root' })
export class ContentExplorerStore {
  private readonly courseSearchService = inject(CourseSearchService);
  private readonly programsApi = inject(ProgramsApiService);
  private readonly lessonsApi = inject(LessonsApiService);
  private readonly scenarioSearchService = inject(ScenarioSearchService);
  private readonly cardSearchService = inject(CardSearchService);
  private readonly authStore = inject(AuthStore);
  private readonly logger = inject(AppLoggerService);

  /** Root (course) nodes. */
  readonly roots = signal<readonly ExplorerNode[]>([]);
  /** Whether roots are loading. */
  readonly loading = signal(false);
  /** Roots loading error message, if any. */
  readonly error = signal<string | null>(null);

  /** ID of the selected node (for the detail panel). */
  readonly selectedId = signal<string | null>(null);
  /** The selected node instance, if present in the tree. */
  readonly selectedNode = signal<ExplorerNode | null>(null);

  /** Flat index of all created nodes by ID (for parent lookups / breadcrumbs). */
  private readonly nodeIndex = new Map<string, ExplorerNode>();

  // -------------------------------------------------------------------------
  // Search — card catalog search + on-demand ancestor resolution
  // -------------------------------------------------------------------------

  /** Whether a search (card query + ancestor loading) is in progress. */
  readonly smartSearchLoading = signal(false);

  /** Error message from search. */
  readonly smartSearchError = signal<string | null>(null);

  /**
   * Keys of the nodes visible for the active search query.
   * `null` means «no active search» — the regular tree is rendered.
   */
  readonly searchVisibleKeys = signal<ReadonlySet<string> | null>(null);

  /**
   * Keys of the nodes that matched the active query themselves (not ancestors).
   *
   * @remarks
   * Matched nodes stay interactive during search: they keep the expand toggle
   * and, when expanded, render ALL their children (not only matching ones).
   */
  readonly searchMatchedKeys = signal<ReadonlySet<string>>(new Set());

  /** Keys of ancestors of matched nodes (auto-expanded context branch). */
  readonly searchAncestorKeys = signal<ReadonlySet<string>>(new Set());

  /**
   * Extra card nodes produced by search, grouped by parent scenario key.
   *
   * @remarks
   * Rendered on top of the regular (lazy) children so matching cards can be
   * shown inside their ancestor chain without mutating the tree.
   */
  readonly searchExtraChildren = signal<ReadonlyMap<string, readonly ExplorerNode[]>>(new Map());

  /** Root nodes to render for the active search query. */
  readonly searchResultRoots = signal<readonly ExplorerNode[]>([]);

  /** Monotonic search sequence — used to drop stale async results. */
  private searchSequence = 0;
  /** Node keys created only for the current search (cleaned up on clear). */
  private readonly searchCreatedNodeKeys = new Set<string>();
  /** In-flight child loads by node key (dedupes concurrent requests). */
  private readonly pendingChildLoads = new Map<string, Promise<void>>();
  /** Virtual root for cards that are not referenced by any scenario. */
  private orphanCardsRoot: ExplorerNode | null = null;
  /** Virtual root for scenarios that are not attached to any lesson. */
  private unattachedScenariosRoot: ExplorerNode | null = null;

  /**
   * Runs a tree search: title matches over loaded nodes + card catalog search.
   *
   * @remarks
   * Card search results carry `courseId` / `lessonId` / `scenarioId`
   * (`CardIndexEntry`), so only the missing ancestor nodes are loaded on demand
   * — no full-tree index and no per-card fan-out. Matching nodes and their
   * ancestor chains are exposed through `searchVisibleKeys` /
   * `searchResultRoots`, so the tree renders them as a filtered tree.
   *
   * @param query - Free-text query matched against node titles (and cards).
   */
  async search(query: string): Promise<void> {
    const normalized = query.trim();
    if (normalized.length === 0) {
      this.clearSearch();
      return;
    }

    const sequence = ++this.searchSequence;
    this.smartSearchLoading.set(true);
    this.smartSearchError.set(null);
    this.resetSearchOverlay();

    try {
      if (this.roots().length === 0) {
        await this.loadRoots();
      }
      if (sequence !== this.searchSequence) {
        return;
      }

      const titleMatches = this.collectTitleMatches(normalized);
      const [cardEntries, scenarioMatches, programMatches, courseMatches] = await Promise.all([
        this.searchCards(normalized),
        this.searchScenarioNodes(normalized),
        this.searchProgramNodes(normalized),
        this.searchCourseNodes(normalized),
      ]);
      if (sequence !== this.searchSequence) {
        return;
      }

      const matches = [...courseMatches, ...programMatches, ...scenarioMatches, ...titleMatches];
      matches.push(...(await this.attachCardMatches(cardEntries)));
      if (sequence !== this.searchSequence) {
        return;
      }

      const uniqueMatches = [...new Map(matches.map((node) => [node.key, node])).values()];
      const matchedKeys = new Set(uniqueMatches.map((node) => node.key));
      const ancestorKeys = this.collectAncestorKeys(uniqueMatches);
      this.expandAncestors(ancestorKeys);

      const visibleKeys = this.buildVisibleKeys(uniqueMatches);
      const resultRoots = this.roots().filter((root) => visibleKeys.has(root.key));
      if (this.orphanCardsRoot) {
        resultRoots.push(this.orphanCardsRoot);
      }
      if (this.unattachedScenariosRoot) {
        resultRoots.push(this.unattachedScenariosRoot);
      }

      this.searchMatchedKeys.set(matchedKeys);
      this.searchAncestorKeys.set(ancestorKeys);
      this.searchVisibleKeys.set(visibleKeys);
      this.searchResultRoots.set(resultRoots);
    } catch (error) {
      this.logger.error('ContentExplorer: search failed', error);
      this.smartSearchError.set('Не удалось выполнить поиск по контенту');
      this.resetSearchOverlay();
    } finally {
      if (sequence === this.searchSequence) {
        this.smartSearchLoading.set(false);
      }
    }
  }

  /** Clears search results and restores the regular tree. */
  clearSearch(): void {
    this.searchSequence += 1;
    this.smartSearchLoading.set(false);
    this.smartSearchError.set(null);
    this.resetSearchOverlay();
  }

  private resetSearchOverlay(): void {
    for (const key of this.searchCreatedNodeKeys) {
      this.nodeIndex.delete(key);
    }
    this.searchCreatedNodeKeys.clear();
    this.orphanCardsRoot = null;
    this.unattachedScenariosRoot = null;
    this.searchMatchedKeys.set(new Set());
    this.searchAncestorKeys.set(new Set());
    this.searchVisibleKeys.set(null);
    this.searchExtraChildren.set(new Map());
    this.searchResultRoots.set([]);
  }

  /** Collects ancestors (context branch) of all matched nodes. */
  private collectAncestorKeys(matches: readonly ExplorerNode[]): ReadonlySet<string> {
    const keys = new Set<string>();
    for (const node of matches) {
      const path = this.pathOf(node);
      for (const ancestor of path.slice(0, -1)) {
        keys.add(ancestor.key);
      }
    }
    return keys;
  }

  /** Auto-expands context ancestors so the matched path is visible. */
  private expandAncestors(keys: ReadonlySet<string>): void {
    for (const key of keys) {
      this.nodeIndex.get(key)?.expanded.set(true);
    }
  }

  private async ensureChildrenLoaded(node: ExplorerNode): Promise<void> {
    if (node.children() === null) {
      await this.loadChildren(node);
    }
  }

  private createScenarioNode(
    lessonNode: ExplorerNode,
    scenarioId: string,
    scenario: Scenario | undefined,
  ): ExplorerNode {
    if (!scenario) {
      console.warn('[ContentExplorer] createScenarioNode: scenario not found, editable=false', {
        lessonNode: lessonNode.id,
        scenarioId,
      });
      return this.createNode({
        kind: 'scenario',
        id: scenarioId,
        parentId: lessonNode.key,
        title: `Сценарий ${scenarioId}`,
        meta: 'Сценарий (не найден в каталоге)',
        order: EXPLORER_ORDER_FALLBACK,
        editable: false,
      });
    }
    return this.createNode({
      kind: 'scenario',
      id: scenario.id,
      parentId: lessonNode.key,
      title: scenario.title,
      meta: this.scenarioMeta(scenario),
      order: normalizeExplicitOrder(scenario.order),
      editable: this.isOwnAuthor(scenario.authorId),
      data: scenario,
    });
  }

  /** Collects all loaded nodes whose title matches the query. */
  private collectTitleMatches(query: string): ExplorerNode[] {
    const normalized = query.toLowerCase();
    const matches: ExplorerNode[] = [];
    const visited = new Set<string>();

    const visit = (nodes: readonly ExplorerNode[]): void => {
      for (const node of nodes) {
        if (visited.has(node.key)) {
          continue;
        }
        visited.add(node.key);
        if (node.title().toLowerCase().includes(normalized)) {
          matches.push(node);
        }
        const children = node.children();
        if (children && children.length > 0) {
          visit(children);
        }
      }
    };

    visit(this.roots());
    return matches;
  }

  /** Runs the card catalog search (one backend request per query). */
  private async searchCards(query: string): Promise<readonly CardIndexEntry[]> {
    try {
      const page = await this.cardSearchService.search({
        query,
        scope: 'all',
        page: { page: 0, pageSize: 100 },
      });
      return page.items;
    } catch (error) {
      this.logger.warn('ContentExplorer: card search failed', error);
      return [];
    }
  }

  /**
   * Attaches matching cards to their scenario ancestors.
   *
   * @remarks
   * Uses the hierarchy IDs from the card search result (`courseId`,
   * `lessonId`, `scenarioId`) to load only the missing ancestor nodes.
   *
   * @returns Card nodes (existing or search-only) that should be visible.
   */
  private async attachCardMatches(entries: readonly CardIndexEntry[]): Promise<ExplorerNode[]> {
    if (entries.length === 0) {
      return [];
    }

    const matches: ExplorerNode[] = [];

    for (const entry of entries) {
      const scenarioNode = await this.resolveScenarioNodeForCard(entry);
      if (!scenarioNode) {
        matches.push(this.createOrphanCardNode(entry));
        continue;
      }

      const existing = (scenarioNode.children() ?? []).find(
        (child) => child.kind === 'card' && child.id === entry.id,
      );
      if (existing) {
        matches.push(existing);
        continue;
      }

      const cardNode = this.createCardNode(
        scenarioNode,
        entry.id,
        entry.title,
        entry.kind,
        entry.order,
      );
      cardNode.data = entry;
      this.searchCreatedNodeKeys.add(cardNode.key);
      this.addSearchExtraChild(scenarioNode.key, cardNode);
      matches.push(cardNode);
    }

    return matches;
  }

  /**
   * Resolves the scenario ancestor for a card search result.
   *
   * @remarks
   * Fast paths use already loaded nodes; otherwise the missing chain is loaded
   * by the card's `courseId` → `lessonId` → `scenarioId` references.
   */
  private async resolveScenarioNodeForCard(entry: CardIndexEntry): Promise<ExplorerNode | null> {
    const loadedScenarios = this.collectNodesByKind('scenario');

    if (entry.scenarioId) {
      const loaded = loadedScenarios.find((node) => node.id === entry.scenarioId);
      if (loaded) {
        return loaded;
      }
    }

    const byCardId = loadedScenarios.find((node) => this.scenarioReferencesCard(node, entry.id));
    if (byCardId) {
      return byCardId;
    }

    const courseNode = this.findCourseNode(entry.courseId);
    if (!courseNode) {
      return null;
    }

    await this.ensureChildrenLoaded(courseNode);
    const lessonNode = await this.findOrLoadLessonNode(
      courseNode,
      entry.lessonId,
      entry.scenarioId,
    );
    if (!lessonNode) {
      return null;
    }

    await this.ensureChildrenLoaded(lessonNode);
    const scenarios = (lessonNode.children() ?? []).filter((node) => node.kind === 'scenario');

    if (entry.scenarioId) {
      const scenarioNode = scenarios.find((node) => node.id === entry.scenarioId);
      if (scenarioNode) {
        return scenarioNode;
      }
    }

    return scenarios.find((node) => this.scenarioReferencesCard(node, entry.id)) ?? null;
  }

  // -------------------------------------------------------------------------
  // Search — entity catalog lookups (courses / programs / scenarios)
  // -------------------------------------------------------------------------

  /**
   * Finds courses by title through `/courses/search` and exposes them as roots.
   *
   * @remarks
   * Roots are loaded page by page (`ROOT_PAGE_SIZE`), so a course beyond the
   * first page would otherwise be invisible to search.
   */
  private async searchCourseNodes(query: string): Promise<ExplorerNode[]> {
    try {
      const page = await this.courseSearchService.search({
        query,
        scope: 'all',
        page: { page: 0, pageSize: ROOT_PAGE_SIZE },
      });

      const known = new Set(this.roots().map((node) => node.id));
      const discovered = page.items
        .filter((entry) => !known.has(entry.id))
        .map((entry) => this.createCourseNode(entry));
      if (discovered.length > 0) {
        this.roots.set([...this.roots(), ...discovered].sort(compareExplorerOrder));
      }

      const roots = this.roots();
      return page.items
        .map((entry) => roots.find((root) => root.id === entry.id) ?? null)
        .filter((node): node is ExplorerNode => node !== null);
    } catch (error) {
      this.logger.warn('ContentExplorer: course search failed', error);
      return [];
    }
  }

  /**
   * Finds programs (tracks) by title and attaches them to their course node.
   *
   * @remarks
   * `ProgramIndexEntry` carries `courseId`, so the ancestor chain is just the
   * course root. Missing program nodes are exposed through
   * `searchExtraChildren` — the lazy tree is not mutated.
   */
  private async searchProgramNodes(query: string): Promise<ExplorerNode[]> {
    try {
      const page = await this.programsApi.search({
        query,
        page: { page: 0, pageSize: SEARCH_PAGE_SIZE },
      });

      const matches: ExplorerNode[] = [];
      for (const entry of page.items) {
        const registered = this.nodeIndex.get(`program:${entry.id}`);
        if (registered) {
          matches.push(registered);
          continue;
        }

        const courseNode = this.findCourseNode(entry.courseId);
        if (!courseNode) {
          continue;
        }
        await this.ensureChildrenLoaded(courseNode);

        const existing = (courseNode.children() ?? []).find(
          (node) => node.kind === 'program' && node.id === entry.id,
        );
        if (existing) {
          matches.push(existing);
          continue;
        }

        const node = this.createNode({
          kind: 'program',
          id: entry.id,
          parentId: courseNode.key,
          title: entry.title,
          meta: `Трек · ${entry.lessonCount} урок(ов)`,
          order: normalizeExplorerOrder(entry.order),
          editable: courseNode.editable,
          // `lessons` отсутствуют — `loadLessonChildren()` доберёт их через getById().
          data: {
            id: entry.id,
            courseId: entry.courseId,
            title: entry.title,
            order: entry.order,
          } satisfies Partial<ProgramIndexEntry>,
        });
        this.searchCreatedNodeKeys.add(node.key);
        this.addSearchExtraChild(courseNode.key, node);
        matches.push(node);
      }
      return matches;
    } catch (error) {
      this.logger.warn('ContentExplorer: program search failed', error);
      return [];
    }
  }

  /**
   * Finds scenarios by title and attaches them to their lesson node.
   *
   * @remarks
   * `ScenarioIndexEntry` has `courseId` but no `lessonId`, so the lesson is
   * resolved through `lesson.scenarioIds` (one `getByCourse` request).
   */
  private async searchScenarioNodes(query: string): Promise<ExplorerNode[]> {
    try {
      const page = await this.scenarioSearchService.search({
        query,
        scope: 'all',
        page: { page: 0, pageSize: SEARCH_PAGE_SIZE },
      });
      if (page.items.length === 0) {
        return [];
      }

      const scenarios = await this.scenarioSearchService.getByIdBatch(
        page.items.map((entry) => entry.id),
      );
      const byId = new Map(scenarios.map((scenario) => [scenario.id, scenario]));

      const matches: ExplorerNode[] = [];
      for (const entry of page.items) {
        const registered = this.nodeIndex.get(`scenario:${entry.id}`);
        if (registered) {
          matches.push(registered);
          continue;
        }

        const courseNode = this.findCourseNode(entry.courseId);
        const lessonNode = courseNode
          ? await this.findLessonNodeByScenarioId(courseNode, entry.id)
          : null;
        if (!lessonNode) {
          matches.push(this.createUnattachedScenarioNode(entry, byId.get(entry.id)));
          continue;
        }

        await this.ensureChildrenLoaded(lessonNode);
        const existing = (lessonNode.children() ?? []).find(
          (node) => node.kind === 'scenario' && node.id === entry.id,
        );
        if (existing) {
          matches.push(existing);
          continue;
        }

        const node = this.createScenarioNode(lessonNode, entry.id, byId.get(entry.id));
        this.searchCreatedNodeKeys.add(node.key);
        this.addSearchExtraChild(lessonNode.key, node);
        matches.push(node);
      }
      return matches;
    } catch (error) {
      this.logger.warn('ContentExplorer: scenario search failed', error);
      return [];
    }
  }

  /** Resolves a lesson containing the scenario (single `getByCourse` request). */
  private async findLessonNodeByScenarioId(
    courseNode: ExplorerNode,
    scenarioId: string,
  ): Promise<ExplorerNode | null> {
    await this.ensureChildrenLoaded(courseNode);

    const programs = await this.programsApi.getByCourse(courseNode.id);
    const program = programs.find((candidate) =>
      candidate.lessons?.some((lesson) => lesson.scenarioIds?.includes(scenarioId)),
    );
    const lessonId = program?.lessons?.find((lesson) =>
      lesson.scenarioIds?.includes(scenarioId),
    )?.id;
    if (!program || !lessonId) {
      return null;
    }

    const programNode = (courseNode.children() ?? []).find(
      (node) => node.kind === 'program' && node.id === program.id,
    );
    if (!programNode) {
      return null;
    }
    await this.ensureChildrenLoaded(programNode);
    return (
      (programNode.children() ?? []).find(
        (node) => node.kind === 'lesson' && node.id === lessonId,
      ) ?? null
    );
  }

  /** Adds a scenario that is not reachable through any lesson (virtual root). */
  private createUnattachedScenarioNode(
    entry: ScenarioIndexEntry,
    scenario: Scenario | undefined,
  ): ExplorerNode {
    if (!this.unattachedScenariosRoot) {
      this.unattachedScenariosRoot = this.createNode({
        kind: 'scenario',
        id: 'search:unattached-scenarios',
        parentId: null,
        title: 'Сценарии вне уроков',
        meta: 'Результаты поиска',
        virtual: true,
        editable: false,
      });
      this.unattachedScenariosRoot.children.set([]);
      this.searchCreatedNodeKeys.add(this.unattachedScenariosRoot.key);
    }

    const node = this.createScenarioNode(this.unattachedScenariosRoot, entry.id, scenario);
    this.searchCreatedNodeKeys.add(node.key);
    this.unattachedScenariosRoot.children.set([
      ...(this.unattachedScenariosRoot.children() ?? []),
      node,
    ]);
    return node;
  }

  /** Appends an extra child rendered on top of the lazy children of `parentKey`. */
  private addSearchExtraChild(parentKey: string, child: ExplorerNode): void {
    this.searchExtraChildren.update((map) => {
      const next = new Map(map);
      next.set(parentKey, [...(next.get(parentKey) ?? []), child]);
      return next;
    });
  }

  private findCourseNode(courseId: string | undefined): ExplorerNode | null {
    if (!courseId) {
      return null;
    }
    return this.roots().find((node) => node.kind === 'course' && node.id === courseId) ?? null;
  }

  /**
   * Finds a lesson inside a course, loading program children only when the
   * lesson cannot be located in the already loaded program metadata.
   */
  private async findOrLoadLessonNode(
    courseNode: ExplorerNode,
    lessonId: string | undefined,
    scenarioId: string | undefined,
  ): Promise<ExplorerNode | null> {
    const programNodes = courseNode.children() ?? [];

    if (lessonId) {
      const matchingProgram = programNodes.find((programNode) => {
        const program = programNode.data as ProgramWithLessons | undefined;
        return program?.lessons?.some((lesson) => lesson.id === lessonId) ?? false;
      });
      const candidates = matchingProgram
        ? [matchingProgram, ...programNodes.filter((node) => node !== matchingProgram)]
        : programNodes;

      for (const programNode of candidates) {
        await this.ensureChildrenLoaded(programNode);
        const lessonNode = (programNode.children() ?? []).find(
          (node) => node.kind === 'lesson' && node.id === lessonId,
        );
        if (lessonNode) {
          return lessonNode;
        }
      }
      return null;
    }

    if (scenarioId) {
      for (const programNode of programNodes) {
        await this.ensureChildrenLoaded(programNode);
        for (const lessonNode of programNode.children() ?? []) {
          const lesson = (lessonNode.data ?? {}) as { scenarioIds?: readonly string[] };
          if (lesson.scenarioIds?.includes(scenarioId)) {
            return lessonNode;
          }
        }
      }
    }

    return null;
  }

  private scenarioReferencesCard(node: ExplorerNode, cardId: string): boolean {
    const scenario = node.data as Scenario | null;
    if (!scenario) {
      return false;
    }
    const source = scenario.cardSource;
    return source.mode !== 'criteria' && source.cardIds.includes(cardId);
  }

  /** Creates a card node for cards not referenced by any scenario. */
  private createOrphanCardNode(entry: CardIndexEntry): ExplorerNode {
    if (!this.orphanCardsRoot) {
      this.orphanCardsRoot = this.createNode({
        kind: 'card',
        id: 'search:orphan-cards',
        parentId: null,
        title: 'Карточки вне сценариев',
        meta: 'Результаты поиска',
        virtual: true,
        editable: false,
      });
      this.orphanCardsRoot.children.set([]);
      this.searchCreatedNodeKeys.add(this.orphanCardsRoot.key);
    }

    const cardNode = this.createNode({
      kind: 'card',
      id: entry.id,
      parentId: this.orphanCardsRoot.key,
      title: entry.title,
      meta: `Карточка · ${entry.kind}`,
      order: normalizeExplicitOrder(entry.order),
      shared: true,
      data: entry,
    });
    this.searchCreatedNodeKeys.add(cardNode.key);
    this.orphanCardsRoot.children.set([...(this.orphanCardsRoot.children() ?? []), cardNode]);
    return cardNode;
  }

  /** Collects all loaded nodes of a given kind. */
  private collectNodesByKind(kind: ExplorerNodeKind): ExplorerNode[] {
    const result: ExplorerNode[] = [];
    const visited = new Set<string>();

    const visit = (nodes: readonly ExplorerNode[]): void => {
      for (const node of nodes) {
        if (visited.has(node.key)) {
          continue;
        }
        visited.add(node.key);
        if (node.kind === kind) {
          result.push(node);
        }
        const children = node.children();
        if (children) {
          visit(children);
        }
      }
    };

    visit(this.roots());
    return result;
  }

  /** Builds the set of visible keys: matches plus all their ancestors. */
  private buildVisibleKeys(matches: readonly ExplorerNode[]): ReadonlySet<string> {
    const keys = new Set<string>();
    for (const node of matches) {
      for (const ancestor of this.pathOf(node)) {
        keys.add(ancestor.key);
      }
    }
    if (this.orphanCardsRoot) {
      keys.add(this.orphanCardsRoot.key);
    }
    if (this.unattachedScenariosRoot) {
      keys.add(this.unattachedScenariosRoot.key);
    }
    return keys;
  }

  // -------------------------------------------------------------------------
  // Roots
  // -------------------------------------------------------------------------

  /** Loads the course catalog as root nodes (scope: all — authors see everything). */
  async loadRoots(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    try {
      const page = await this.courseSearchService.search({
        scope: 'all',
        page: { page: 0, pageSize: ROOT_PAGE_SIZE },
      });

      const nodes = page.items
        .map((entry) => this.createCourseNode(entry))
        .sort(compareExplorerOrder);
      this.roots.set(nodes);
    } catch (error) {
      this.logger.error('ContentExplorer: failed to load course roots', error);
      this.error.set('Не удалось загрузить каталог курсов');
    } finally {
      this.loading.set(false);
    }
  }

  // -------------------------------------------------------------------------
  // Tree interaction
  // -------------------------------------------------------------------------

  /** Selects a node for the detail panel. */
  selectNode(node: ExplorerNode): void {
    this.selectedId.set(node.id);
    this.selectedNode.set(node);
  }

  /** Clears the detail-panel selection (e.g. after the selected node was deleted). */
  clearSelection(): void {
    this.selectedId.set(null);
    this.selectedNode.set(null);
  }

  /** Expands a node (lazy-loading children) or collapses it. */
  async toggleNode(node: ExplorerNode): Promise<void> {
    if (node.expanded()) {
      node.expanded.set(false);
      return;
    }

    node.expanded.set(true);
    if (node.children() === null) {
      await this.loadChildren(node);
    }
  }

  /**
   * Loads children of a node based on its kind.
   *
   * @remarks
   * Concurrent callers share the same in-flight promise, so search resolvers
   * running in parallel do not observe a half-loaded ancestor chain.
   */
  async loadChildren(node: ExplorerNode): Promise<void> {
    if (node.children() !== null) {
      return;
    }

    const pending = this.pendingChildLoads.get(node.key);
    if (pending) {
      return pending;
    }

    const task = this.loadChildrenInternal(node).finally(() => {
      this.pendingChildLoads.delete(node.key);
    });
    this.pendingChildLoads.set(node.key, task);
    return task;
  }

  private async loadChildrenInternal(node: ExplorerNode): Promise<void> {
    node.loadingChildren.set(true);
    node.childError.set(null);

    try {
      switch (node.kind) {
        case 'course':
          node.children.set(await this.loadProgramChildren(node));
          break;
        case 'program':
          node.children.set(await this.loadLessonChildren(node));
          break;
        case 'lesson':
          node.children.set(await this.loadScenarioChildren(node));
          break;
        case 'scenario':
          node.children.set(await this.loadCardChildren(node));
          break;
        case 'card':
          node.children.set([]);
          break;
      }
    } catch (error) {
      this.logger.error(
        `ContentExplorer: failed to load children of ${node.kind}:${node.id}`,
        error,
      );
      node.childError.set('Не удалось загрузить вложенные элементы');
      node.expanded.set(false);
    } finally {
      node.loadingChildren.set(false);
    }
  }

  /**
   * Reloads a node after an edit: refreshes its title/meta and child list.
   * Keeps the node expanded if it was expanded.
   *
   * @remarks
   * The course snapshot (`CourseSearchService.getById`) caches the whole
   * subtree — programs, lessons and `lesson.scenarioIds`. It must be dropped
   * here, otherwise a node added on the backend (program / lesson / scenario)
   * stays invisible until a full page reload (F5).
   *
   * Lesson nodes used to be skipped (`default` branch): their `data` stayed
   * stale, so `loadScenarioChildren()` re-rendered the old `scenarioIds` and a
   * freshly bound scenario never appeared under the lesson.
   */
  async refreshNode(node: ExplorerNode): Promise<void> {
    this.courseSearchService.clearGetByIdCache();

    node.children.set(null);
    node.childError.set(null);

    try {
      switch (node.kind) {
        case 'course': {
          const course = await this.courseSearchService.getById(node.id);
          node.title.set(course.title);
          node.data = course;
          node.order = normalizeExplorerOrder(course.order);
          node.meta.set(this.courseMeta(course));
          break;
        }
        case 'program': {
          const program = await this.programsApi.getById(node.id);
          node.title.set(program.title);
          node.data = program;
          node.order = normalizeExplorerOrder(program.order);
          node.meta.set(
            `Трек · ${program.lessons?.length ?? program.lessonIds?.length ?? 0} урок(ов)`,
          );
          break;
        }
        case 'lesson': {
          const lesson = await this.lessonsApi.getById(node.id);
          node.title.set(lesson.title);
          node.data = lesson;
          node.order = normalizeExplorerOrder(lesson.order);
          node.meta.set(this.lessonMeta(lesson));
          break;
        }
        case 'scenario': {
          const scenario = await this.scenarioSearchService.getById(node.id);
          node.title.set(scenario.title);
          node.data = scenario;
          node.order = normalizeExplicitOrder(scenario.order);
          node.meta.set(this.scenarioMeta(scenario));
          break;
        }
        case 'card': {
          // Card nodes are leaves built from the card index; without this branch
          // `relocateNode()` (same parent) never refreshes the title/meta after
          // the editor saves, so the tree and detail panel show stale data.
          const card = await this.cardSearchService.getCardById(node.id);
          if (card.title) {
            node.title.set(card.title);
          }
          node.data = { kind: card.kind };
          node.order = normalizeExplicitOrder(card.order);
          node.meta.set(`Карточка · ${card.kind}`);
          break;
        }
        default:
          break;
      }
    } catch (error) {
      this.logger.error(`ContentExplorer: failed to refresh ${node.kind}:${node.id}`, error);
    }

    if (node.expanded()) {
      await this.loadChildren(node);
    }

    // After `loadChildren()` the node may have been enriched with data missing
    // from the entity endpoint (e.g. `program.lessons` resolved separately), so
    // the parent snapshot is patched last.
    this.syncParentSnapshot(node);
  }

  /**
   * Re-parents a node after an authoring dialog changed its placement.
   *
   * @remarks
   * `refreshNode()` only refreshes the entity data; it never changes the tree
   * position. This method detaches the node from its old parent, refreshes its
   * data, attaches it to the new parent and patches both parent snapshots so a
   * later collapse/expand does not resurrect the old position.
   *
   * @param node - The node to relocate (must exist in the tree).
   * @param placement - New hierarchy placement saved by the dialog.
   * @returns The relocated node, or `null` when the target parent cannot be
   * resolved (or a card cannot be shown inside a criteria scenario).
   */
  async relocateNode(
    node: ExplorerNode,
    placement: ExplorerPlacement,
  ): Promise<ExplorerNode | null> {
    if (node.virtual) {
      return null;
    }

    const targetParent = await this.resolvePlacementParent(node, placement);
    if (!targetParent) {
      // Keep the node where it is: a missing target parent must never remove a
      // node from the tree. The caller shows a warning instead.
      await this.refreshNode(node);
      return null;
    }

    if (node.kind === 'card' && targetParent.kind === 'scenario') {
      const scenario = targetParent.data as Scenario | null;
      if (scenario?.cardSource.mode === 'criteria') {
        // A criteria scenario has no explicit card list, so the card cannot be
        // shown there. Keep the old position and let the caller warn.
        await this.refreshNode(node);
        return null;
      }
    }

    if (node.parentId === targetParent.key) {
      await this.refreshNode(node);
      this.expandPathTo(node);
      this.selectNode(node);
      return node;
    }

    this.detachNode(node);
    await this.refreshNode(node);
    await this.attachNode(node, targetParent);
    this.expandPathTo(node);
    this.selectNode(node);
    return node;
  }

  /** Resolves the direct parent node for the new placement. */
  private async resolvePlacementParent(
    node: ExplorerNode,
    placement: ExplorerPlacement,
  ): Promise<ExplorerNode | null> {
    switch (node.kind) {
      case 'program':
        return this.resolveCourseNode(placement.courseId);
      case 'lesson':
        return this.resolveProgramNode(placement.courseId, placement.programId);
      case 'scenario':
        return this.resolveLessonNode(placement.courseId, placement.programId, placement.lessonId);
      case 'card':
        return this.resolveScenarioNode(
          placement.courseId,
          placement.programId,
          placement.lessonId,
          placement.scenarioId,
        );
      default:
        return null;
    }
  }

  /** Finds a course root by ID, reloading the root list when necessary. */
  private async resolveCourseNode(courseId: string | undefined): Promise<ExplorerNode | null> {
    if (!courseId) {
      return null;
    }

    const registered =
      this.nodeIndex.get(`course:${courseId}`) ??
      this.roots().find((node) => node.kind === 'course' && node.id === courseId) ??
      null;
    if (registered) {
      return registered;
    }

    await this.loadRoots();
    return this.roots().find((node) => node.kind === 'course' && node.id === courseId) ?? null;
  }

  /** Finds a program node by ID, loading the course children when necessary. */
  private async resolveProgramNode(
    courseId: string | undefined,
    programId: string | undefined,
  ): Promise<ExplorerNode | null> {
    if (!programId) {
      return null;
    }

    const registered = this.nodeIndex.get(`program:${programId}`);
    if (registered) {
      const parentCourse = this.parentCourseOf(registered);
      if (!courseId || parentCourse?.id === courseId) {
        return registered;
      }
    }

    const courseNode = await this.resolveCourseNode(courseId);
    if (!courseNode) {
      return null;
    }

    await this.ensureChildrenLoaded(courseNode);
    let found = this.findChild(courseNode, 'program', programId);
    if (!found) {
      await this.reloadChildren(courseNode);
      found = this.findChild(courseNode, 'program', programId);
    }
    return found;
  }

  /** Finds a lesson node by ID, loading the program children when necessary. */
  private async resolveLessonNode(
    courseId: string | undefined,
    programId: string | undefined,
    lessonId: string | undefined,
  ): Promise<ExplorerNode | null> {
    if (!lessonId) {
      return null;
    }

    const registered = this.nodeIndex.get(`lesson:${lessonId}`);
    if (registered) {
      const parent = registered.parentId ? this.nodeIndex.get(registered.parentId) : null;
      if (!programId || (parent?.kind === 'program' && parent.id === programId)) {
        return registered;
      }
    }

    const programNode = await this.resolveProgramNode(courseId, programId);
    if (!programNode) {
      return null;
    }

    await this.ensureChildrenLoaded(programNode);
    let found = this.findChild(programNode, 'lesson', lessonId);
    if (!found) {
      await this.reloadChildren(programNode);
      found = this.findChild(programNode, 'lesson', lessonId);
    }
    return found;
  }

  /** Finds a scenario node by ID, loading the lesson children when necessary. */
  private async resolveScenarioNode(
    courseId: string | undefined,
    programId: string | undefined,
    lessonId: string | undefined,
    scenarioId: string | undefined,
  ): Promise<ExplorerNode | null> {
    if (!scenarioId) {
      return null;
    }

    const registered = this.nodeIndex.get(`scenario:${scenarioId}`);
    if (registered) {
      const parent = registered.parentId ? this.nodeIndex.get(registered.parentId) : null;
      if (!lessonId || (parent?.kind === 'lesson' && parent.id === lessonId)) {
        return registered;
      }
    }

    const lessonNode = await this.resolveLessonNode(courseId, programId, lessonId);
    if (!lessonNode) {
      return null;
    }

    await this.ensureChildrenLoaded(lessonNode);
    let found = this.findChild(lessonNode, 'scenario', scenarioId);
    if (!found) {
      await this.reloadChildren(lessonNode);
      found = this.findChild(lessonNode, 'scenario', scenarioId);
    }
    return found;
  }

  /** Finds a loaded child of the given kind and ID. */
  private findChild(parent: ExplorerNode, kind: ExplorerNodeKind, id: string): ExplorerNode | null {
    return (
      (parent.children() ?? []).find((child) => child.kind === kind && child.id === id) ?? null
    );
  }

  /** Reloads a parent node from the backend and ensures its children are loaded. */
  private async reloadChildren(parent: ExplorerNode): Promise<void> {
    await this.refreshNode(parent);
    await this.ensureChildrenLoaded(parent);
  }

  /** Removes the node from its current parent and patches the old snapshot. */
  private detachNode(node: ExplorerNode): void {
    const oldParent = node.parentId ? (this.nodeIndex.get(node.parentId) ?? null) : null;
    if (!oldParent) {
      node.parentId = null;
      return;
    }

    const children = oldParent.children();
    if (children) {
      oldParent.children.set(children.filter((child) => child.key !== node.key));
    }
    this.patchParentSnapshotOnDetach(node, oldParent);
    node.parentId = null;
  }

  /** Inserts the node into the target parent's children and patches its snapshot. */
  private async attachNode(node: ExplorerNode, parent: ExplorerNode): Promise<void> {
    if (parent.children() === null) {
      await this.loadChildren(parent);
    }

    const children = parent.children() ?? [];
    const withoutNode = children.filter((child) => child.key !== node.key);

    node.parentId = parent.key;
    parent.children.set([...withoutNode, node].sort(compareExplorerOrder));
    this.nodeIndex.set(node.key, node);
    this.patchParentSnapshotOnAttach(node, parent);
  }

  /** Expands every ancestor of the node so its new position is visible. */
  private expandPathTo(node: ExplorerNode): void {
    for (const ancestor of this.pathOf(node)) {
      ancestor.expanded.set(true);
    }
  }

  /** Patches the old parent's cached entity after a node was detached. */
  private patchParentSnapshotOnDetach(node: ExplorerNode, parent: ExplorerNode): void {
    if (node.kind === 'scenario' && parent.kind === 'lesson') {
      this.patchLessonScenarioIds(parent, node.id, 'remove');
      return;
    }
    if (node.kind === 'lesson' && parent.kind === 'program') {
      this.patchProgramLessons(parent, node.id, 'remove');
      return;
    }
    if (node.kind === 'program' && parent.kind === 'course') {
      this.patchCoursePrograms(parent, node.id, 'remove');
      return;
    }
    if (node.kind === 'card' && parent.kind === 'scenario') {
      this.patchScenarioCardSource(parent, node.id, 'remove');
    }
  }

  /** Patches the new parent's cached entity after a node was attached. */
  private patchParentSnapshotOnAttach(node: ExplorerNode, parent: ExplorerNode): void {
    if (node.kind === 'scenario' && parent.kind === 'lesson') {
      this.patchLessonScenarioIds(parent, node.id, 'add');
      return;
    }
    if (node.kind === 'lesson' && parent.kind === 'program') {
      this.patchProgramLessons(parent, node.id, 'add', node.data as Lesson | undefined);
      return;
    }
    if (node.kind === 'program' && parent.kind === 'course') {
      this.patchCoursePrograms(parent, node.id, 'add', node.data as ProgramWithLessons | undefined);
      return;
    }
    if (node.kind === 'card' && parent.kind === 'scenario') {
      this.patchScenarioCardSource(parent, node.id, 'add');
    }
  }

  /** Adds or removes a scenario ID in the cached lesson snapshot. */
  private patchLessonScenarioIds(
    lessonNode: ExplorerNode,
    scenarioId: string,
    mode: 'add' | 'remove',
  ): void {
    const lesson = lessonNode.data as Lesson | undefined;
    if (!lesson || !Array.isArray(lesson.scenarioIds)) {
      return;
    }

    const hasScenario = lesson.scenarioIds.includes(scenarioId);
    if (mode === 'add' && hasScenario) {
      return;
    }
    if (mode === 'remove' && !hasScenario) {
      return;
    }

    lessonNode.data = {
      ...lesson,
      scenarioIds:
        mode === 'add'
          ? [...lesson.scenarioIds, scenarioId]
          : lesson.scenarioIds.filter((id) => id !== scenarioId),
    };
  }

  /** Adds or removes a lesson in the cached program snapshot. */
  private patchProgramLessons(
    programNode: ExplorerNode,
    lessonId: string,
    mode: 'add' | 'remove',
    lessonData?: Lesson,
  ): void {
    const program = programNode.data as ProgramWithLessons | undefined;
    if (!program) {
      return;
    }

    const lessons = program.lessons ?? [];
    const lessonIds = program.lessonIds ?? [];

    if (mode === 'remove') {
      const hasLesson =
        lessons.some((lesson) => lesson.id === lessonId) || lessonIds.includes(lessonId);
      if (!hasLesson) {
        return;
      }
      programNode.data = {
        ...program,
        lessons: lessons.filter((lesson) => lesson.id !== lessonId),
        lessonIds: lessonIds.filter((id) => id !== lessonId),
      };
      return;
    }

    if (lessons.some((lesson) => lesson.id === lessonId)) {
      return;
    }
    if (!lessonData) {
      return;
    }

    programNode.data = {
      ...program,
      lessons: [...lessons, lessonData],
      lessonIds: [...lessonIds, lessonId],
    };
  }

  /** Adds or removes a program in the cached course snapshot. */
  private patchCoursePrograms(
    courseNode: ExplorerNode,
    programId: string,
    mode: 'add' | 'remove',
    programData?: ProgramWithLessons,
  ): void {
    const course = courseNode.data as CourseWithPrograms | undefined;
    if (!course) {
      return;
    }

    const programs = course.programs ?? [];
    const programIds = course.programIds ?? [];

    if (mode === 'remove') {
      const hasProgram =
        programs.some((program) => program.id === programId) || programIds.includes(programId);
      if (!hasProgram) {
        return;
      }
      courseNode.data = {
        ...course,
        programs: programs.filter((program) => program.id !== programId),
        programIds: programIds.filter((id) => id !== programId),
      };
      return;
    }

    if (programs.some((program) => program.id === programId)) {
      return;
    }
    if (!programData) {
      return;
    }

    courseNode.data = {
      ...course,
      programs: [...programs, programData],
      programIds: [...programIds, programId],
    };
  }

  /** Adds or removes a card ID in a fixed/snapshot scenario card source. */
  private patchScenarioCardSource(
    scenarioNode: ExplorerNode,
    cardId: string,
    mode: 'add' | 'remove',
  ): void {
    const scenario = scenarioNode.data as Scenario | null;
    if (!scenario) {
      return;
    }

    const source = scenario.cardSource;
    if (source.mode === 'criteria') {
      return;
    }

    const hasCard = source.cardIds.includes(cardId);
    if (mode === 'add' && hasCard) {
      return;
    }
    if (mode === 'remove' && !hasCard) {
      return;
    }

    scenarioNode.data = {
      ...scenario,
      cardSource: {
        ...source,
        cardIds:
          mode === 'add'
            ? [...source.cardIds, cardId]
            : source.cardIds.filter((id) => id !== cardId),
      },
    };
  }

  /**
   * Patches the parent node's cached entity with the refreshed child.
   *
   * @remarks
   * Parent nodes keep their subtree snapshot in `data` (`course.programs` /
   * `program.lessons`) and rebuild children from it on collapse/expand.
   * Without this patch a refreshed lesson (or program) would be overwritten by
   * the stale snapshot on the next re-expand — the classic «появляется только
   * после F5» symptom.
   */
  private syncParentSnapshot(node: ExplorerNode): void {
    const parent = node.parentId ? (this.nodeIndex.get(node.parentId) ?? null) : null;
    if (!parent) {
      return;
    }

    // Scenario order changes come from `PUT /scenarios/:id`; the lesson node
    // keeps its loaded children, so only the sibling order must be refreshed.
    if (node.kind === 'scenario' && parent.kind === 'lesson') {
      this.reorderChildren(parent);
      return;
    }

    if (node.kind === 'lesson' && parent.kind === 'program') {
      const program = parent.data as ProgramWithLessons | undefined;
      const lesson = node.data as Lesson | undefined;
      if (program && lesson && Array.isArray(program.lessons)) {
        parent.data = {
          ...program,
          lessons: program.lessons.map((item) => (item.id === lesson.id ? lesson : item)),
        };
        this.reorderChildren(parent);
      }
      return;
    }

    if (node.kind === 'program' && parent.kind === 'course') {
      const course = parent.data as CourseWithPrograms | undefined;
      const program = node.data as ProgramWithLessons | undefined;
      if (course && program && Array.isArray(course.programs)) {
        parent.data = {
          ...course,
          programs: course.programs.map((item) => (item.id === program.id ? program : item)),
        };
        this.reorderChildren(parent);
      }
    }
  }

  /**
   * Re-sorts loaded siblings after an `order` change (without recreating nodes).
   *
   * @remarks
   * Uses the node-level `order` (already normalized from `<entity>_order`) and
   * a stable sort, so siblings without an explicit order keep their position.
   */
  private reorderChildren(parent: ExplorerNode): void {
    const children = parent.children();
    if (!children || children.length < 2) {
      return;
    }

    parent.children.set([...children].sort(compareExplorerOrder));
  }

  /**
   * Resolves and selects a deep-link target, expanding the chain.
   *
   * @param target - The reveal target (course + optional nested IDs).
   * @returns The deepest resolved node, or `found: false` when the chain broke.
   */
  async reveal(target: ExplorerRevealTarget): Promise<ExplorerRevealResult> {
    if (this.roots().length === 0) {
      await this.loadRoots();
    }

    const root = this.roots().find((candidate) => candidate.id === target.courseId) ?? null;
    if (!root) {
      return { found: false, node: null };
    }

    let node: ExplorerNode = root;
    node.expanded.set(true);
    if (node.children() === null) {
      await this.loadChildren(node);
    }

    const chain: readonly (string | undefined)[] = [
      target.programId,
      target.lessonId,
      target.scenarioId,
      target.cardId,
    ];

    for (const id of chain) {
      if (!id) {
        break;
      }
      const child = node.children()?.find((candidate) => candidate.id === id);
      if (!child) {
        return { found: false, node };
      }
      child.expanded.set(true);
      if (child.children() === null && child.kind !== 'card') {
        await this.loadChildren(child);
      }
      node = child;
    }

    this.selectNode(node);
    return { found: true, node };
  }

  // -------------------------------------------------------------------------
  // Parent lookups
  // -------------------------------------------------------------------------

  /** Returns the node registry entry by its unique key (for breadcrumbs / parent lookups). */
  getByKey(key: string): ExplorerNode | null {
    return this.nodeIndex.get(key) ?? null;
  }

  /** Builds the ancestor path for a node: [course, program, lesson, scenario, card]. */
  pathOf(node: ExplorerNode): readonly ExplorerNode[] {
    const path: ExplorerNode[] = [];
    const visited = new Set<string>();
    let current: ExplorerNode | null = node;
    while (current && !visited.has(current.key)) {
      visited.add(current.key);
      path.unshift(current);
      current = current.parentId ? (this.nodeIndex.get(current.parentId) ?? null) : null;
    }
    return path;
  }

  /** Returns the nearest ancestor course node, if any. */
  parentCourseOf(node: ExplorerNode): ExplorerNode | null {
    const visited = new Set<string>();
    let current: ExplorerNode | null = node;
    while (current && !visited.has(current.key)) {
      visited.add(current.key);
      if (current.kind === 'course') {
        return current;
      }
      current = current.parentId ? (this.nodeIndex.get(current.parentId) ?? null) : null;
    }
    return null;
  }

  // -------------------------------------------------------------------------
  // Child loaders (kind-specific)
  // -------------------------------------------------------------------------

  private async loadProgramChildren(courseNode: ExplorerNode): Promise<readonly ExplorerNode[]> {
    let course: CourseWithPrograms;
    if (courseNode.data && Array.isArray((courseNode.data as CourseWithPrograms).programs)) {
      course = courseNode.data as CourseWithPrograms;
    } else {
      course = await this.courseSearchService.getById(courseNode.id);
      courseNode.title.set(course.title);
      courseNode.meta.set(this.courseMeta(course));
      // Кэшируем загруженный каталог, чтобы повторные раскрытия не ходили в сеть.
      courseNode.data = course;
    }

    // Если `/journey` вернул треки без уроков — добираем одним запросом
    // `/programs/by-course/:id/with-lessons` вместо N запросов `GET /programs/:id`.
    const programsWithLessons = await this.attachLessons(courseNode.id, course.programs);

    const programs = [...programsWithLessons].sort(compareEntityOrder);
    return programs.map((program) =>
      this.createNode({
        kind: 'program',
        id: program.id,
        parentId: courseNode.key,
        title: program.title,
        meta: `Трек · ${program.lessons?.length ?? program.lessonIds?.length ?? 0} урок(ов)`,
        order: normalizeExplorerOrder(program.order),
        editable: courseNode.editable,
        data: program,
      }),
    );
  }

  /**
   * Гарантирует, что у каждого трека есть `lessons[]`.
   *
   * @remarks
   * Journey-эндпоинт может вернуть программы без уроков; в этом случае уроки
   * добираются одним батч-запросом `getByCourse` (with-lessons) и мержатся по
   * `programId`. Это избавляет от вечных по-трековых `GET /programs/:id`.
   */
  private async attachLessons(
    courseId: string,
    programs: readonly ProgramWithLessons[],
  ): Promise<readonly ProgramWithLessons[]> {
    const missing = programs.filter(
      (program) => !Array.isArray(program.lessons) || program.lessons.length === 0,
    );
    if (missing.length === 0) {
      return programs;
    }

    try {
      const withLessons = await this.programsApi.getByCourse(courseId);
      const lessonsByProgram = new Map(
        withLessons.map((program) => [program.id, program.lessons ?? []]),
      );
      return programs.map((program) => ({
        ...program,
        lessons:
          Array.isArray(program.lessons) && program.lessons.length > 0
            ? program.lessons
            : (lessonsByProgram.get(program.id) ?? []),
      }));
    } catch (error) {
      this.logger.warn(`ContentExplorer: getByCourse(${courseId}) failed`, error);
      return programs;
    }
  }

  private async loadLessonChildren(programNode: ExplorerNode): Promise<readonly ExplorerNode[]> {
    const lessons = await this.resolveProgramLessons(programNode);

    return [...lessons].sort(compareEntityOrder).map((lesson) =>
      this.createNode({
        kind: 'lesson',
        id: lesson.id,
        parentId: programNode.key,
        title: lesson.title,
        meta: this.lessonMeta(lesson),
        order: normalizeExplorerOrder(lesson.order),
        editable: programNode.editable,
        data: lesson,
      }),
    );
  }

  /**
   * Resolves the lessons of a program for the tree.
   *
   * @remarks
   * `GET /programs/:id` may omit `lessons` or return an empty array even when
   * the program actually has lessons (backend integration). The previous code
   * trusted an empty array and wiped the whole lessons branch after
   * `refreshNode(program)` — the branch only came back after F5. The dedicated
   * `/lessons/by-program/:programId` endpoint is treated as the source of
   * truth, with the course-level batch and `getById` as fallbacks.
   */
  private async resolveProgramLessons(programNode: ExplorerNode): Promise<readonly Lesson[]> {
    const cached = programNode.data as ProgramWithLessons | undefined;
    if (Array.isArray(cached?.lessons) && cached.lessons.length > 0) {
      return cached.lessons;
    }

    // 1. Dedicated lessons endpoint (authoritative, ordered by `order`).
    try {
      const lessons = await this.lessonsApi.getByProgramId(programNode.id);
      if (cached) {
        programNode.data = { ...cached, lessons };
      }
      programNode.meta.set(`Трек · ${lessons.length} урок(ов)`);
      return lessons;
    } catch (error) {
      this.logger.warn(`ContentExplorer: getByProgramId(${programNode.id}) failed`, error);
    }

    // 2. Course-level batch enrichment (`/programs/by-course/:id/with-lessons`).
    const courseNode = programNode.parentId ? this.getByKey(programNode.parentId) : null;
    const courseData = courseNode?.data as CourseWithPrograms | undefined;
    if (courseNode && courseData && Array.isArray(courseData.programs)) {
      try {
        const enriched = await this.attachLessons(courseNode.id, courseData.programs);
        courseNode.data = { ...courseData, programs: enriched };
        const program = enriched.find((candidate) => candidate.id === programNode.id);
        if (program) {
          programNode.data = program;
          return program.lessons ?? [];
        }
      } catch (error) {
        this.logger.warn(`ContentExplorer: failed to enrich program ${programNode.id}`, error);
      }
    }

    // 3. Last resort: reload the program itself.
    try {
      const program = await this.programsApi.getById(programNode.id);
      programNode.data = program;
      programNode.title.set(program.title);
      programNode.meta.set(
        `Трек · ${program.lessons?.length ?? program.lessonIds?.length ?? 0} урок(ов)`,
      );
      return program.lessons ?? [];
    } catch (error) {
      this.logger.warn(`ContentExplorer: getById(${programNode.id}) failed`, error);
      return [];
    }
  }

  /**
   * Loads the scenarios of a lesson from both binding sources.
   *
   * @remarks
   * `lesson.scenarioIds` is the ordered list maintained by the course payload,
   * but it is not updated by the backend when a scenario is created with a
   * `lessonId` (the GUI flow). The dedicated `GET /scenarios/by-lesson/:id`
   * endpoint reflects `scenario.lessonId` and is therefore the authoritative
   * source for GUI-created scenarios.
   *
   * Both sources are merged and sorted by `scenario_order` (`Scenario.order`,
   * normalized from the `scenario_order` DB alias). `lesson.scenarioIds` is
   * used only as a stable tie-breaker for scenarios without an explicit order
   * (`undefined` / `0`) — they keep their payload position after the ordered
   * ones.
   */
  private async loadScenarioChildren(lessonNode: ExplorerNode): Promise<readonly ExplorerNode[]> {
    const lesson = (lessonNode.data ?? {}) as { scenarioIds?: readonly string[] };
    const scenarioIds = lesson.scenarioIds ?? [];

    const [boundScenarios, lessonScenarios] = await Promise.all([
      scenarioIds.length > 0
        ? this.scenarioSearchService.getByIdBatch(scenarioIds).catch((error: unknown) => {
            this.logger.warn(
              `ContentExplorer: failed to load bound scenarios: lesson=${lessonNode.id}`,
              error,
            );
            return [] as readonly Scenario[];
          })
        : Promise.resolve<readonly Scenario[]>([]),
      this.scenarioSearchService.getByLessonId(lessonNode.id).catch((error: unknown) => {
        this.logger.warn(
          `ContentExplorer: failed to load scenarios by lesson: lesson=${lessonNode.id}`,
          error,
        );
        return [] as readonly Scenario[];
      }),
    ]);

    const byId = new Map<string, Scenario>();
    const movedToAnotherLesson = new Set<string>();
    for (const scenario of boundScenarios) {
      // `lesson.scenarioIds` is a legacy mirror that the backend does not always
      // update when a scenario is moved. The explicit `scenario.lessonId` is
      // authoritative: never resurrect a moved scenario under its old lesson.
      if (scenario.lessonId && scenario.lessonId !== lessonNode.id) {
        movedToAnotherLesson.add(scenario.id);
        continue;
      }
      byId.set(scenario.id, scenario);
    }

    const extraScenarios = lessonScenarios.filter((scenario) => !byId.has(scenario.id));
    for (const scenario of extraScenarios) {
      byId.set(scenario.id, scenario);
    }

    // `scenarioIds` order is the stable tie-breaker for scenarios without an
    // explicit `scenario_order`; extras keep the by-lesson endpoint order.
    const orderedIds = [
      ...new Set([
        ...scenarioIds.filter((id) => !movedToAnotherLesson.has(id)),
        ...extraScenarios.map((scenario) => scenario.id),
      ]),
    ];

    const missing = orderedIds.filter((id) => !byId.has(id));
    if (missing.length > 0) {
      this.logger.warn(
        `ContentExplorer: ${missing.length} scenario(s) not found in catalog: lesson=${lessonNode.id}, missing=${JSON.stringify(missing)}`,
      );
    }

    return orderedIds
      .map((scenarioId) => this.createScenarioNode(lessonNode, scenarioId, byId.get(scenarioId)))
      .sort(compareExplorerOrder);
  }

  private async loadCardChildren(scenarioNode: ExplorerNode): Promise<readonly ExplorerNode[]> {
    const scenario = (scenarioNode.data ?? null) as Scenario | null;
    if (!scenario) {
      return [];
    }

    const source: ScenarioCardSource = scenario.cardSource;
    if (source.mode === 'criteria') {
      const limit = source.limit ? ` · лимит ${source.limit}` : '';
      return [
        this.createNode({
          kind: 'card',
          id: `${scenarioNode.id}::criteria`,
          parentId: scenarioNode.key,
          title: 'Набор по критериям каталога',
          meta: `criteria${limit}`,
          virtual: true,
          editable: false,
        }),
      ];
    }

    // fixed / snapshot: resolve card titles through the catalog index.
    const cardIds = source.cardIds ? [...source.cardIds] : [];
    const resolved = new Map<string, CardIndexEntry>();

    try {
      await this.cardSearchService.ensureIndexLoaded();
      for (const entry of this.cardSearchService.indexEntries()) {
        resolved.set(entry.id, entry);
      }
    } catch (error) {
      this.logger.warn?.(
        'ContentExplorer: card index load failed, falling back to per-card lookups',
        error,
      );
    }

    let fallbackUsed = 0;
    const cards: ExplorerNode[] = [];
    for (const cardId of cardIds) {
      const entry = resolved.get(cardId) ?? null;
      if (entry) {
        cards.push(
          this.createCardNode(scenarioNode, entry.id, entry.title, entry.kind, entry.order),
        );
        continue;
      }
      if (fallbackUsed >= MAX_CARD_FALLBACK_LOOKUPS) {
        cards.push(
          this.createNode({
            kind: 'card',
            id: cardId,
            parentId: scenarioNode.key,
            title: `Карточка ${cardId}`,
            shared: true,
          }),
        );
        continue;
      }
      fallbackUsed += 1;
      try {
        const card = await this.cardSearchService.getCardById(cardId);
        const cardTitle =
          typeof card.title === 'string' && card.title.length > 0
            ? card.title
            : `Карточка ${cardId}`;
        cards.push(this.createCardNode(scenarioNode, card.id, cardTitle, card.kind, card.order));
      } catch {
        cards.push(
          this.createNode({
            kind: 'card',
            id: cardId,
            parentId: scenarioNode.key,
            title: `Карточка ${cardId}`,
            meta: 'Не найдена в каталоге',
          }),
        );
      }
    }

    // Sorted by `card_order`; cards without an explicit order keep the
    // `cardSource.cardIds` position (stable sort).
    return cards.sort(compareExplorerOrder);
  }

  // -------------------------------------------------------------------------
  // Node factories
  // -------------------------------------------------------------------------

  private createNode(params: {
    kind: ExplorerNodeKind;
    id: string;
    parentId: string | null;
    title: string;
    meta?: string;
    order?: number;
    editable?: boolean;
    shared?: boolean;
    virtual?: boolean;
    data?: unknown;
  }): ExplorerNode {
    const node = new ExplorerNode(params);
    this.nodeIndex.set(node.key, node);
    return node;
  }

  private createCourseNode(entry: CourseIndexEntry): ExplorerNode {
    const node = this.createNode({
      kind: 'course',
      id: entry.id,
      parentId: null,
      title: entry.title,
      meta: this.courseMetaFromEntry(entry),
      order: normalizeExplorerOrder(entry.order),
      editable: this.isOwnAuthor(entry.authorId),
      data: entry,
    });
    return node;
  }

  private createCardNode(
    scenarioNode: ExplorerNode,
    cardId: string,
    cardTitle: string,
    cardKind: string,
    order?: number,
  ): ExplorerNode {
    return this.createNode({
      kind: 'card',
      id: cardId,
      parentId: scenarioNode.key,
      title: cardTitle,
      meta: `Карточка · ${cardKind}`,
      order: normalizeExplicitOrder(order),
      shared: true,
      data: { kind: cardKind },
    });
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  private isOwnAuthor(authorId: string): boolean {
    const user = this.authStore.user();
    if (!user) {
      return false;
    }
    return isEditableContentAuthor(authorId, user.id, user.roles);
  }

  private courseMeta(course: CourseWithPrograms): string {
    const pair = course.languagePair;
    const status = course.published ? 'опубликован' : 'черновик';
    return `Каталог · ${pair?.known ?? '?'}→${pair?.learning ?? '?'} · ${status}`;
  }

  private courseMetaFromEntry(entry: CourseIndexEntry): string {
    const status = entry.published ? 'опубликован' : 'черновик';
    return `Каталог · ${entry.languagePairSummary} · ${status}`;
  }

  /** Meta line for a lesson node (shared by initial load and refresh). */
  private lessonMeta(lesson: Lesson): string {
    return `Урок · ${lesson.scenarioIds.length} сценарий(ев)`;
  }

  private scenarioMeta(scenario: Scenario): string {
    if (!scenario.cardSource) {
      return `Сценарий · 0 карточек · ${scenario.published ? 'опубликован' : 'черновик'}`;
    }
    const count = scenario.cardCount ?? this.cardCountOf(scenario.cardSource);
    return `Сценарий · ${count} карточек · ${scenario.published ? 'опубликован' : 'черновик'}`;
  }

  private cardCountOf(source: ScenarioCardSource): number {
    if (source.mode === 'criteria') {
      return source.limit ?? 0;
    }
    return source.cardIds?.length ?? 0;
  }
}
