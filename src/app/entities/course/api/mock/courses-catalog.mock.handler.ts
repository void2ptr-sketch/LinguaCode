import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import type {
  Course,
  CourseIndexEntry,
  CourseSearchCriteria,
  CourseSearchPage,
  CourseWithPrograms,
} from '../../model';
import type { ContentLanguage } from '../../../card/model/card-index.types';
import { LanguagePairsApiService } from '../../../language-pair/api/language-pairs-api.service';
import type { ProgramWithLessons } from '../../../program/model/program.types';
import { paginateArray } from '../../../../shared/utils/pagination';
import { UserStore } from '../../../user/model/user.store';
import { AuthStore } from '../../../auth/services/auth.store';

import { normalizeCourseAuthoring } from '../../utils/course-authoring.utils';
import { courseToIndexEntry } from '../../mapping/course-index.mapper';
import { filterCourseIndex } from '../../search/course-search.utils';
import { ContentSeedRepository } from '../../../content-seed/content-seed.repository';
import { DEFAULT_LANGUAGE_PAIR } from '../../../language-pair/model/language-pair.types';
import { isEditableContentAuthor, isSystemAuthor } from '../../../user/lib/system-author.constants';
import {
  loadCourseCatalogFromStorage,
  saveCourseCatalogToStorage,
  type CourseCatalogState,
} from '../../storage/courses-storage';
import { CardRepository } from '../../../card/repository/card.repository';
import { loadCardIndexMetaOverrides } from '../../../card/storage/card-index-meta.storage';
import { loadScenariosFromStorage } from '../../../scenario/storage/scenarios-storage';

import type { CourseExportBundle, CourseWritePayload } from '../../repository/course-catalog.port';
import type { CourseAuthoring } from '../../model';

/**
 * Reconstructs a nested `CourseAuthoring` from flat payload fields.
 *
 * @remarks
 * The backend contract uses flat fields (`authoringStatus`, `authoringIdea`, …)
 * but the mock handler stores the nested `CourseAuthoring` shape. This helper
 * bridges the gap.
 */
function buildAuthoringFromFlat(payload: CourseWritePayload): CourseAuthoring | undefined {
  const status = payload.authoringStatus as
    'draft' | 'planned' | 'generating' | 'materialized' | 'failed' | undefined;
  if (!status) return undefined;

  return {
    idea: payload.authoringIdea ?? '',
    status,
    ideaUpdatedAt: payload.ideaUpdatedAt,
    materializedAt: payload.materializedAt,
    lastError: payload.lastError,
  };
}

/**
 * Mock handler for course catalog operations.
 *
 * Provides in-memory search, CRUD, and retrieval for courses using
 * `ContentSeedRepository` as the data source. Used by
 * `coursesApiMockInterceptor` to simulate API responses during development.
 */
@Injectable({ providedIn: 'root' })
export class CoursesCatalogMockHandler {
  private readonly userStore = inject(UserStore);
  private readonly authStore = inject(AuthStore);
  private readonly contentSeed = inject(ContentSeedRepository);
  private readonly cardRepository = inject(CardRepository);
  private readonly languagePairsApi = inject(LanguagePairsApiService);

  private catalog: CourseCatalogState | null = null;

  /** Cache of numeric pair ID → `{ known, learning }` codes. */
  private pairIdCache: Map<number, { known: ContentLanguage; learning: ContentLanguage }> | null =
    null;

  /**
   * Searches the course index by the given criteria and returns a paginated result.
   *
   * @param criteria - The search criteria to filter courses.
   * @returns A `CourseSearchPage` containing the filtered courses.
   */
  async search(criteria: CourseSearchCriteria): Promise<CourseSearchPage> {
    await this.ensureData();

    // The backend contract filters by numeric `languagePairIds`. Seed courses
    // have no numeric pair IDs, so translate them into `{ known, learning }`
    // code pairs and apply an ANY-match filter client-side.
    const languagePairs = await this.resolvePairCodes(criteria.languagePairIds);

    const filtered = filterCourseIndex(
      this.catalog!.courses.map((course) => courseToIndexEntry(course, course.programIds.length)),
      { ...criteria, languagePairs: languagePairs ?? undefined },
      this.userStore.user().id,
    );

    return paginateArray(filtered, criteria.page);
  }

  /**
   * Retrieves a single course with its programs by ID.
   *
   * @param courseId - The unique identifier of the course.
   * @returns The matching `CourseWithPrograms` object with programs and lessons.
   * @throws `HttpErrorResponse` with status 404 if no course is found.
   */
  async getById(courseId: string): Promise<CourseWithPrograms> {
    await this.ensureData();

    const course = this.findCourse(courseId);
    if (!course) {
      throw notFound('Курс не найден');
    }

    const programs = await this.programsWithLessonsForCourse(course);
    return { ...course, programs };
  }

  /**
   * Creates a new course with the given programs.
   *
   * Assigns a new UUID, normalises the language pair, and persists the catalog.
   *
   * @param payload - The course creation payload including title, programs, and metadata.
   * @returns The created `CourseWithPrograms` object.
   */
  async create(payload: CourseWritePayload): Promise<CourseWithPrograms> {
    await this.ensureData();

    const languagePairId = payload.languagePairId;
    const languagePair = await this.resolveLanguagePair(languagePairId);
    const courseId = crypto.randomUUID();
    const programs = this.normalizePrograms(courseId, payload.programs);

    const course: Course = {
      id: courseId,
      title: payload.title,
      slug: payload.title
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^a-zа-яё0-9-]/g, ''),
      description: payload.description,
      authorId: this.userStore.user().id,
      languagePairId,
      languagePair: languagePair ?? DEFAULT_LANGUAGE_PAIR,
      programIds: programs.map((p) => p.id),
      published: payload.published,
      updatedAt: new Date().toISOString(),
      authoring: normalizeCourseAuthoring(buildAuthoringFromFlat(payload)),
      practiceSettings: payload.practiceSettings,
    };

    this.catalog = {
      courses: [...this.catalog!.courses, course],
      programs: [...(this.catalog!.programs ?? []), ...programs],
      lessons: [...(this.catalog!.lessons ?? [])],
    };
    this.persist();
    return { ...course, programs };
  }

  /**
   * Updates an existing course with the given payload.
   *
   * Verifies edit permissions and distinguishes between system-authored and
   * user-authored courses to apply the appropriate update logic.
   *
   * @param courseId - The unique identifier of the course to update.
   * @param payload - The updated course data.
   * @returns The updated `CourseWithPrograms` object.
   * @throws `HttpErrorResponse` with status 404 if not found, 403 if not authorised.
   */
  async update(courseId: string, payload: CourseWritePayload): Promise<CourseWithPrograms> {
    await this.ensureData();

    const current = this.findCourse(courseId);
    if (!current) {
      throw notFound('Курс не найден');
    }
    const resolvedId = current.id;

    this.assertCanEdit(current);
    const languagePairId = payload.languagePairId ?? current.languagePairId;
    const languagePair = (await this.resolveLanguagePair(languagePairId)) ?? current.languagePair;

    if (isSystemAuthor(current.authorId)) {
      const updated: Course = {
        ...current,
        title: payload.title,
        slug: payload.slug ?? current.slug,
        description: payload.description,
        published: payload.published,
        updatedAt: new Date().toISOString(),
        authoring: normalizeCourseAuthoring(buildAuthoringFromFlat(payload) ?? current.authoring),
        practiceSettings: payload.practiceSettings ?? current.practiceSettings,
      };
      const programs = await this.programsWithLessonsForCourse(updated);

      this.catalog = {
        courses: this.catalog!.courses.map((item) => (item.id === resolvedId ? updated : item)),
        programs: this.catalog!.programs,
        lessons: this.catalog!.lessons,
      };
      this.persist();
      return { ...updated, programs };
    }

    const programs = this.normalizePrograms(resolvedId, payload.programs);

    const updated: Course = {
      ...current,
      title: payload.title,
      slug: payload.slug ?? current.slug,
      description: payload.description,
      published: payload.published,
      languagePairId,
      languagePair,
      programIds: programs.map((p) => p.id),
      updatedAt: new Date().toISOString(),
      authoring: normalizeCourseAuthoring(buildAuthoringFromFlat(payload) ?? current.authoring),
      practiceSettings: payload.practiceSettings ?? current.practiceSettings,
    };

    this.catalog = {
      courses: this.catalog!.courses.map((item) => (item.id === resolvedId ? updated : item)),
      programs: programs,
      lessons: this.catalog!.lessons,
    };
    this.persist();
    return { ...updated, programs };
  }

  /**
   * Deletes a course and its associated programs and lessons.
   *
   * Verifies edit permissions before removing the course from the catalog.
   *
   * @param courseId - The unique identifier of the course to delete.
   * @throws `HttpErrorResponse` with status 404 if not found, 403 if not authorised.
   */
  async delete(courseId: string): Promise<void> {
    await this.ensureData();

    const current = this.findCourse(courseId);
    if (!current) {
      throw notFound('Курс не найден');
    }
    const resolvedId = current.id;

    this.assertCanEdit(current);
    this.catalog = {
      courses: this.catalog!.courses.filter((item) => item.id !== resolvedId),
      programs: this.catalog!.programs?.filter((p) => p.courseId !== resolvedId) ?? [],
      lessons:
        this.catalog!.lessons?.filter((l) => {
          const program = this.catalog!.programs?.find((p) => p.id === l.programId);
          return !program || program.courseId !== resolvedId;
        }) ?? [],
    };
    this.persist();
  }

  /**
   * Finds all courses that use the given scenario in any of their lessons.
   *
   * @param scenarioId - The unique identifier of the scenario.
   * @returns An array of `CourseIndexEntry` for matching courses.
   */
  async findUsingScenario(scenarioId: string): Promise<readonly CourseIndexEntry[]> {
    await this.ensureData();

    return this.catalog!.courses.filter((course) => {
      const programs = this.catalog!.programs?.filter((p) => p.courseId === course.id) ?? [];
      for (const program of programs) {
        const lessons = this.catalog!.lessons?.filter((l) => l.programId === program.id) ?? [];
        if (lessons.some((lesson) => lesson.scenarioIds.includes(scenarioId))) {
          return true;
        }
      }
      return false;
    }).map((course) =>
      courseToIndexEntry(
        course,
        this.catalog!.programs?.filter((p) => p.courseId === course.id).length ?? 0,
      ),
    );
  }

  /**
   * Retrieves a self-contained export bundle for a course.
   *
   * @param courseId - The course ID.
   * @returns The export bundle with the resolved catalog, scenarios, cards, and metadata.
   * @throws `HttpErrorResponse` with status 404 if no course is found.
   */
  async getBundle(courseId: string): Promise<CourseExportBundle> {
    await this.ensureData();

    if (!this.findCourse(courseId)) {
      throw notFound('Курс не найден');
    }

    return {
      courses: this.catalog!.courses,
      programs: this.catalog!.programs,
      lessons: this.catalog!.lessons,
      scenarios: loadScenariosFromStorage(),
      cards: this.cardRepository.loadStored(),
      cardIndexMeta: loadCardIndexMetaOverrides(),
    };
  }

  /**
   * Clears the cached catalog data, forcing a reload on the next operation.
   */
  resetCache(): void {
    this.catalog = null;
  }

  private async ensureData(): Promise<void> {
    await this.contentSeed.preload();
    this.catalog = loadCourseCatalogFromStorage();
  }

  /**
   * Находит курс по ID, slug или title.
   *
   * Seed-контент v4 использует стабильный slug как ID, но overlay и старые
   * ссылки могут приходить по любому из трёх ключей.
   */
  private findCourse(courseId: string): Course | undefined {
    return (
      this.catalog!.courses.find((item) => item.id === courseId) ??
      this.catalog!.courses.find((item) => item.slug === courseId) ??
      this.catalog!.courses.find((item) => item.title === courseId)
    );
  }

  private persist(): void {
    saveCourseCatalogToStorage(this.catalog!);
  }

  private async programsWithLessonsForCourse(course: Course): Promise<ProgramWithLessons[]> {
    const programs = this.catalog!.programs?.filter((p) => course.programIds.includes(p.id)) ?? [];
    const results: ProgramWithLessons[] = [];

    for (const program of programs) {
      const lessons = (this.catalog!.lessons ?? [])
        .filter((lesson) => lesson.programId === program.id)
        .sort((left, right) => left.order - right.order);
      results.push({ ...program, lessons });
    }

    return results;
  }

  /**
   * Resolves a numeric `languagePairId` to a `LanguagePair` code pair
   * using the cached `/language-pairs` endpoint.
   */
  private async resolveLanguagePair(
    languagePairId: number | undefined,
  ): Promise<import('../../../language-pair/model/language-pair.types').LanguagePair | undefined> {
    if (languagePairId == null) return undefined;

    if (!this.pairIdCache) {
      try {
        const all = await this.languagePairsApi.listAll();
        this.pairIdCache = new Map(
          all.map((pair) => [
            pair.id,
            {
              known: pair.knownCode as ContentLanguage,
              learning: pair.learningCode as ContentLanguage,
            },
          ]),
        );
      } catch {
        this.pairIdCache = new Map();
      }
    }

    const result = this.pairIdCache.get(languagePairId);
    return result ?? undefined;
  }

  /**
   * Translates numeric `languagePairIds` into `{ known, learning }` code pairs
   * using the `/language-pairs` endpoint (mocked in dev). Returns `null` when
   * the filter is absent or nothing can be resolved — callers then skip the
   * pair filter entirely.
   */
  private async resolvePairCodes(
    languagePairIds: readonly number[] | undefined,
  ): Promise<readonly { known: ContentLanguage; learning: ContentLanguage }[] | null> {
    if (!languagePairIds || languagePairIds.length === 0) {
      return null;
    }

    if (!this.pairIdCache) {
      try {
        const all = await this.languagePairsApi.listAll();
        this.pairIdCache = new Map(
          all.map((pair) => [
            pair.id,
            {
              known: pair.knownCode as ContentLanguage,
              learning: pair.learningCode as ContentLanguage,
            },
          ]),
        );
      } catch {
        // Pair list unavailable — skip the pair filter rather than return an empty page.
        this.pairIdCache = new Map();
      }
    }

    const pairs: { known: ContentLanguage; learning: ContentLanguage }[] = [];
    for (const id of languagePairIds) {
      const codes = this.pairIdCache.get(id);
      if (codes) {
        pairs.push(codes);
      }
    }

    return pairs.length > 0 ? pairs : null;
  }

  private normalizePrograms(
    courseId: string,
    drafts: CourseWritePayload['programs'],
  ): ProgramWithLessons[] {
    return drafts.map((draft, pIndex) => {
      const programId = draft.id ?? crypto.randomUUID();
      const lessons = (draft.lessons ?? []).map(
        (
          lessonDraft: import('../../repository/course-catalog.port').LessonWritePayload,
          lIndex: number,
        ) => ({
          id: lessonDraft.id ?? crypto.randomUUID(),
          programId,
          title: lessonDraft.title,
          description: lessonDraft.description,
          scenarioIds: [...new Set(lessonDraft.scenarioIds.filter(Boolean))],
          prerequisiteLessonIds: [
            ...new Set((lessonDraft.prerequisiteLessonIds ?? []).filter(Boolean)),
          ],
          order: lessonDraft.order ?? lIndex,
          updatedAt: new Date().toISOString(),
        }),
      );

      return {
        id: programId,
        courseId,
        title: draft.title,
        description: draft.description,
        lessonIds: lessons.map((l) => l.id),
        order: draft.order ?? pIndex,
        updatedAt: new Date().toISOString(),
        lessons,
      };
    });
  }

  private assertCanEdit(course: Course): void {
    const user = this.authStore.user();
    if (!user || !isEditableContentAuthor(course.authorId, user.id, user.roles)) {
      throw forbidden('Нельзя изменять чужой курс');
    }
  }
}

function notFound(message: string): HttpErrorResponse {
  return new HttpErrorResponse({ status: 404, statusText: 'Not Found', error: { message } });
}

function forbidden(message: string): HttpErrorResponse {
  return new HttpErrorResponse({ status: 403, statusText: 'Forbidden', error: { message } });
}
