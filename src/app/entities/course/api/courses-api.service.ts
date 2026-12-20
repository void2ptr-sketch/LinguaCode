import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import type {
  CourseIndexEntry,
  CourseSearchCriteria,
  CourseSearchPage,
  CourseWithPrograms,
} from '../model';
import type { ApiResponse, ApiListResponse } from '../../../shared/api/api.types';
import { buildApiUrl } from '../../../shared/api/api-url';
import { CoursesService } from '../../../shared/api/generated/courses';
import type { CourseExportResponse } from '../../../shared/api/generated/models';
import { buildCourseSearchParams } from './mock/courses-api.params.utils';
import type {
  CourseCatalogPort,
  CourseExportBundle,
  CourseExportCourse,
  CourseExportWarning,
  CourseWritePayload,
} from '../repository/course-catalog.port';
import { AuthStore } from '../../auth/services/auth.store';
import type { Card, CardIndexMetaOverride } from '../../card/model';
import { CardBackendAdapter } from '../../card/model/card-backend-adapter';
import type { BackendCardDto } from '../../card/model/card-backend-dto.types';
import type { ContentLanguage } from '../../card/model/card-index.types';
import type { Program } from '../../program/model';
import type { Scenario } from '../../scenario/model';
import { buildCourseAuthoringFromApi } from '../utils/course-authoring.utils';
import type { Lesson } from '../model';
import { LanguagePairsApiService } from '../../language-pair/api';
import type { LanguagePair } from '../../language-pair/model/language-pair.types';
import { formatLanguagePair } from '../../language-pair/utils/language-pair.utils';
import { AppLoggerService } from '../../../shared/logger/app-logger.service';

/** Backend DTO for a course (matches `CourseDto`). */
type BackendCourseDto = {
  id: number;
  title: string;
  slug: string;
  courseDescription: string;
  authorId: number;
  languagePairId: number | null;
  published: boolean;
  createdAt: string;
  updatedAt: string;
  programCount?: number;
};

/**
 * Maps a backend course DTO to a frontend `CourseIndexEntry`.
 *
 * @remarks
 * `programCount` is now provided by the backend search endpoint;
 * `languagePairSummary` is derived client-side.
 * `languagePairId` is resolved to `knownLanguage`/`learningLanguage`
 * via the `LanguagePairsApiService` cache.
 */
function toIndexEntry(
  dto: BackendCourseDto,
  pairCache: Record<number, { known: ContentLanguage; learning: ContentLanguage }>,
): CourseIndexEntry {
  const pairId = dto.languagePairId;
  const cached = pairId ? pairCache[pairId] : null;
  const known = cached?.known ?? 'ru';
  const learning = cached?.learning ?? 'en';

  return {
    id: String(dto.id),
    title: dto.title,
    slug: dto.slug ?? '',
    authorId: String(dto.authorId),
    programCount: dto.programCount ?? 0,
    published: dto.published,
    updatedAt: dto.updatedAt,
    languagePairSummary: formatLanguagePair({ known, learning }),
    knownLanguage: known,
    learningLanguage: learning,
  };
}

/**
 * Serialises course practice settings for the backend JSONB column.
 *
 * @remarks
 * The backend DTO expects a JSON string, but values coming from the fallback
 * course loader may already be strings. Re-serialising an existing string
 * would double-encode the JSONB payload, so strings pass through unchanged.
 */
function serializePracticeSettings(value: unknown): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/** Payload бандла: generated-ответ + legacy `cardIndexMeta`. */
type ExportBundlePayload = CourseExportResponse & {
  cardIndexMeta?: Record<string, CardIndexMetaOverride>;
};

/** Разворачивает `{ data: ... }`-обёртку, если backend/mock её прислал. */
function unwrapExportResponse(response: unknown): ExportBundlePayload {
  if (
    response &&
    typeof response === 'object' &&
    'data' in response &&
    (response as { data?: unknown }).data &&
    typeof (response as { data: unknown }).data === 'object'
  ) {
    return (response as { data: ExportBundlePayload }).data;
  }
  return response as ExportBundlePayload;
}

/** Извлекает непустую строку (числовые backend-ID приводятся к строке). */
function asString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return value.length > 0 ? value : undefined;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return undefined;
}

/** Извлекает число. */
function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** Извлекает boolean. */
function asBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

/** Приводит ID-массив (массив, JSON-строка, comma-separated) к `string[]`. */
function normalizeIdArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item) => item !== null && item !== undefined).map((item) => String(item));
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return [];
    }
    if (trimmed.startsWith('[')) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        return Array.isArray(parsed)
          ? parsed.filter((item) => item !== null && item !== undefined).map((item) => String(item))
          : [];
      } catch {
        return [];
      }
    }
    return trimmed
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }

  return [];
}

export type {
  CourseWritePayload,
  LessonWritePayload,
  ProgramWritePayload,
} from '../repository/course-catalog.port';

// ── Program operations are now in ProgramsApiService ──

/**
 * HTTP API service for course operations.
 *
 * @remarks
 * Wraps the backend courses API with Promise-based methods. Implements the
 * `CourseCatalogPort` data-access contract.
 */
@Injectable({ providedIn: 'root' })
export class CoursesApiService implements CourseCatalogPort {
  private readonly http = inject(HttpClient);
  private readonly coursesService = inject(CoursesService);
  private readonly authStore = inject(AuthStore);
  private readonly languagePairsApi = inject(LanguagePairsApiService);
  private readonly logger = inject(AppLoggerService);

  /** Cache: languagePairId → { known, learning } resolved from `/language-pairs`. */
  private pairCache: Record<number, { known: ContentLanguage; learning: ContentLanguage }> = {};
  private pairCacheLoaded = false;

  private async ensurePairCache(): Promise<void> {
    if (this.pairCacheLoaded) return;

    try {
      const pairs = await this.languagePairsApi.listAll();
      for (const p of pairs) {
        this.pairCache[p.id] = {
          known: p.knownCode as ContentLanguage,
          learning: p.learningCode as ContentLanguage,
        };
      }
    } catch {
      // /language-pairs may require auth (403) — fallback to default mapping
      this.pairCache[1] = { known: 'ru' as ContentLanguage, learning: 'en' as ContentLanguage };
    }

    this.pairCacheLoaded = true;
  }

  /**
   * Attaches `languagePair` to a course payload when it only carries a numeric
   * `languagePairId`.
   *
   * @remarks
   * Backend course responses (including the journey payload) reference the
   * language pair by `languagePairId` and may not include the
   * `{ known, learning }` object. Callers such as the journey map and the
   * card-select page activate the course's pair via `course.languagePair`,
   * so a missing object silently disables that activation.
   */
  private async attachLanguagePair(data: Record<string, unknown>): Promise<void> {
    if (data['languagePair'] || typeof data['languagePairId'] !== 'number') {
      return;
    }

    await this.ensurePairCache();
    const codes = this.pairCache[data['languagePairId'] as number];
    if (codes) {
      data['languagePair'] = codes;
    }
  }

  /**
   * Parses `practiceSettings` from a JSONB string into an object.
   *
   * @remarks
   * The backend stores `practiceSettings` as a JSONB column and may return
   * it as a raw JSON string. This method parses it into a plain object so
   * that consumers can spread/merge the settings correctly.
   */
  private parsePracticeSettings(data: Record<string, unknown>): void {
    let value: unknown = data['practiceSettings'];
    if (value === undefined || value === null) {
      return;
    }

    // Parse repeatedly: legacy records may contain a double-encoded JSON string
    // (JSON.stringify applied to an already-stringified value).
    for (let attempt = 0; typeof value === 'string' && attempt < 3; attempt++) {
      try {
        value = JSON.parse(value);
      } catch {
        // Invalid JSON — downstream code will fall back to defaults
        value = null;
        break;
      }
    }

    data['practiceSettings'] = value;
  }

  /**
   * Normalises a raw backend course payload into the frontend `Course` shape.
   *
   * @remarks
   * The backend uses `courseDescription`, flat authoring fields and a JSON
   * string for `practiceSettings`, while the frontend entity expects
   * `description`, a nested `authoring` object and parsed settings. Keeping
   * this conversion in one place makes the journey, `getById` and fallback
   * (`CourseSearchService.getById`) paths consistent.
   */
  async normalizeCourseData(data: Record<string, unknown>): Promise<Record<string, unknown>> {
    // Normalize languagePairId to number BEFORE attachLanguagePair — it expects
    // a numeric value; the backend may return it as a string (JSON number
    // serialized through a generic serializer).
    if (typeof data['languagePairId'] === 'string') {
      data['languagePairId'] = Number(data['languagePairId']);
    }

    await this.attachLanguagePair(data);
    this.parsePracticeSettings(data);
    data['authoring'] = buildCourseAuthoringFromApi(
      data as unknown as Parameters<typeof buildCourseAuthoringFromApi>[0],
    );

    // Backend field name → frontend entity field name
    if (typeof data['description'] !== 'string' && typeof data['courseDescription'] === 'string') {
      data['description'] = data['courseDescription'];
    }
    if (typeof data['authorId'] === 'number') {
      data['authorId'] = String(data['authorId']);
    }

    return data;
  }

  /**
   * Resolves a frontend `{ known, learning }` pair to the backend numeric ID.
   *
   * @remarks
   * Course create/update requests accept `languagePairId` (BIGINT). The
   * frontend stores pairs as codes, so the ID is looked up in
   * `/language-pairs`. Returns `undefined` when the pair is missing or cannot
   * be resolved (the field is optional on the backend).
   */
  private async resolveLanguagePairId(pair: LanguagePair | undefined): Promise<number | undefined> {
    if (!pair) {
      return undefined;
    }

    try {
      const pairs = await this.languagePairsApi.listAll();
      return pairs.find(
        (candidate) =>
          candidate.knownCode === pair.known && candidate.learningCode === pair.learning,
      )?.id;
    } catch (error) {
      this.logger.warn('CoursesApiService: failed to resolve languagePairId', error);
      return undefined;
    }
  }

  /**
   * Searches courses by criteria.
   *
   * @param criteria - The search criteria.
   * @returns A page of course index entries.
   */
  search(criteria: CourseSearchCriteria): Promise<CourseSearchPage> {
    return this.ensurePairCache().then(() =>
      firstValueFrom(
        this.http.get<ApiListResponse<BackendCourseDto>>(buildApiUrl('/courses/search'), {
          params: buildCourseSearchParams(criteria),
        }),
      ).then((response) => {
        const dtos = response.data;
        const totalItems = response.total ?? dtos.length;
        const pageSize = criteria.page.pageSize;
        const page = criteria.page.page;
        const totalPages = pageSize > 0 ? Math.ceil(totalItems / pageSize) : 0;

        return {
          items: dtos.map((dto) => toIndexEntry(dto, this.pairCache)),
          page,
          pageSize,
          totalItems,
          totalPages,
        };
      }),
    );
  }

  /**
   * Retrieves a course with its programs by ID.
   *
   * @param courseId - The course ID.
   * @returns The course with programs.
   */
  getById(courseId: string): Promise<CourseWithPrograms> {
    return firstValueFrom(
      this.http.get<ApiResponse<CourseWithPrograms>>(buildApiUrl(`/courses/${courseId}`)),
    ).then(async (response) => {
      const data = await this.normalizeCourseData(
        response.data as unknown as Record<string, unknown>,
      );
      return data as unknown as CourseWithPrograms;
    });
  }

  /**
   * Retrieves a course with its programs and lessons for the journey map.
   *
   * @remarks
   * Uses the `/courses/{id}/journey` endpoint which returns the full
   * course structure with programs and lessons resolved.
   *
   * @param courseId - The course ID.
   * @returns The course with programs and lessons.
   */
  getJourney(courseId: string): Promise<CourseWithPrograms> {
    return firstValueFrom(
      this.http.get<ApiResponse<CourseWithPrograms>>(buildApiUrl(`/courses/${courseId}/journey`)),
    ).then(async (response) => {
      const data = await this.normalizeCourseData(
        response.data as unknown as Record<string, unknown>,
      );
      // Backend returns numeric IDs — convert to strings for frontend consistency
      if (Array.isArray(data['programs'])) {
        data['programs'] = (data['programs'] as Record<string, unknown>[]).map((p) => {
          const lessons = Array.isArray(p['lessons']) ? p['lessons'] : [];
          return {
            ...p,
            id: String(p['id']),
            order: Number(p['order'] ?? 0),
            lessons: lessons.map((l: Record<string, unknown>) => ({
              ...l,
              id: String(l['id']),
              scenarioIds: Array.isArray(l['scenarioIds'])
                ? (l['scenarioIds'] as number[]).map((s) => String(s))
                : [],
              prerequisiteLessonIds: Array.isArray(l['prerequisiteLessonIds'])
                ? (l['prerequisiteLessonIds'] as number[]).map((s) => String(s))
                : [],
            })),
          };
        });
      }
      return data as unknown as CourseWithPrograms;
    });
  }

  /**
   * Creates a new course.
   *
   * @param payload - The course write payload.
   * @returns The created course with programs.
   */
  async create(payload: CourseWritePayload): Promise<CourseWithPrograms> {
    const body: Record<string, unknown> = {
      title: payload.title,
      courseDescription: payload.description,
      published: payload.published,
    };
    // Send numeric authorId from authenticated user (backend derives it from JWT token)
    const userId = this.authStore.user()?.id;
    if (userId && /^\d+$/.test(userId)) {
      body['authorId'] = Number(userId);
    }
    // Backend expects the numeric language pair ID (BIGINT)
    // Prefer explicit languagePairId from payload; fall back to resolving from languagePair codes
    const explicitPairId = (payload as { languagePairId?: number }).languagePairId;
    if (explicitPairId !== undefined) {
      body['languagePairId'] = explicitPairId;
    } else {
      const resolvedId = await this.resolveLanguagePairId(payload.languagePair);
      if (resolvedId !== undefined) {
        body['languagePairId'] = resolvedId;
      }
    }
    // Programs are sent for mock handler compatibility (backend creates them separately)
    if (payload.programs && payload.programs.length > 0) {
      body['programs'] = payload.programs;
    }
    // Authoring fields (flat — matches backend CourseCreateRequest).
    // `!== undefined` (not truthiness) so an empty idea/status can clear a value.
    if (payload.authoringStatus !== undefined) {
      body['authoringStatus'] = payload.authoringStatus;
    }
    if (payload.authoringIdea !== undefined) {
      body['authoringIdea'] = payload.authoringIdea;
    }
    if (payload.ideaUpdatedAt) {
      body['ideaUpdatedAt'] = payload.ideaUpdatedAt;
    }
    if (payload.materializedAt) {
      body['materializedAt'] = payload.materializedAt;
    }
    if (payload.lastError !== undefined && payload.lastError !== null) {
      body['lastError'] = payload.lastError;
    }
    // practiceSettings is a JSONB column — the backend DTO expects a JSON string.
    // Values coming from the fallback loader may already be strings; do not double-encode.
    const practiceSettings = serializePracticeSettings(payload.practiceSettings);
    if (practiceSettings !== undefined) {
      body['practiceSettings'] = practiceSettings;
    }
    if (payload.requiredTier !== undefined) {
      body['requiredTier'] = payload.requiredTier;
    }
    if (payload.slug !== undefined) {
      body['slug'] = payload.slug;
    }
    const response = await firstValueFrom(
      this.http.post<ApiResponse<CourseWithPrograms>>(buildApiUrl('/courses'), body),
    );
    return (await this.normalizeCourseData(
      response.data as unknown as Record<string, unknown>,
    )) as unknown as CourseWithPrograms;
  }

  /**
   * Updates an existing course.
   *
   * @param courseId - The course ID.
   * @param payload - The course write payload.
   * @returns The updated course with programs.
   */
  async update(courseId: string, payload: CourseWritePayload): Promise<CourseWithPrograms> {
    const body: Record<string, unknown> = {
      title: payload.title,
      courseDescription: payload.description,
      published: payload.published,
    };
    // Backend expects the numeric language pair ID (BIGINT)
    // Prefer explicit languagePairId from payload; fall back to resolving from languagePair codes
    const explicitPairId = (payload as { languagePairId?: number }).languagePairId;
    if (explicitPairId !== undefined) {
      body['languagePairId'] = explicitPairId;
    } else {
      const resolvedId = await this.resolveLanguagePairId(payload.languagePair);
      if (resolvedId !== undefined) {
        body['languagePairId'] = resolvedId;
      }
    }
    // NOTE: This endpoint updates only the `education_courses` table. Nested
    // programs/lessons are persisted through ProgramsApiService/LessonsApiService,
    // so they must not be part of the course update body (the backend rejects the
    // internal ProgramWritePayload shape).
    // Authoring fields (flat — matches backend CourseUpdateRequest).
    // `!== undefined` (not truthiness) so an empty idea/status can clear a value.
    if (payload.authoringStatus !== undefined) {
      body['authoringStatus'] = payload.authoringStatus;
    }
    if (payload.authoringIdea !== undefined) {
      body['authoringIdea'] = payload.authoringIdea;
    }
    if (payload.ideaUpdatedAt) {
      body['ideaUpdatedAt'] = payload.ideaUpdatedAt;
    }
    if (payload.materializedAt) {
      body['materializedAt'] = payload.materializedAt;
    }
    if (payload.lastError !== undefined && payload.lastError !== null) {
      body['lastError'] = payload.lastError;
    }
    // practiceSettings is a JSONB column — the backend DTO expects a JSON string.
    // Values coming from the fallback loader may already be strings; do not double-encode.
    const practiceSettings = serializePracticeSettings(payload.practiceSettings);
    if (practiceSettings !== undefined) {
      body['practiceSettings'] = practiceSettings;
    }
    if (payload.requiredTier !== undefined) {
      body['requiredTier'] = payload.requiredTier;
    }
    if (payload.slug !== undefined) {
      body['slug'] = payload.slug;
    }
    const response = await firstValueFrom(
      this.http.put<ApiResponse<CourseWithPrograms>>(buildApiUrl(`/courses/${courseId}`), body),
    );
    return (await this.normalizeCourseData(
      response.data as unknown as Record<string, unknown>,
    )) as unknown as CourseWithPrograms;
  }

  /**
   * Deletes a course by ID.
   *
   * @param courseId - The course ID.
   *
   * @example
   * ```ts
   * await coursesApi.delete('course-123');
   * ```
   */
  delete(courseId: string): Promise<void> {
    return firstValueFrom(
      this.http.delete<ApiResponse<null>>(buildApiUrl(`/courses/${courseId}`)),
    ).then(() => undefined);
  }

  /**
   * Finds all courses that reference a given scenario.
   *
   * @param scenarioId - The scenario ID.
   * @returns Array of course index entries that use this scenario.
   */
  findUsingScenario(scenarioId: string): Promise<readonly CourseIndexEntry[]> {
    return firstValueFrom(
      this.http.get<ApiResponse<readonly CourseIndexEntry[]>>(
        buildApiUrl(`/courses/by-scenario/${scenarioId}`),
      ),
    ).then((response) => response.data);
  }

  /**
   * Retrieves a self-contained export bundle for a course.
   *
   * @remarks
   * Backend отдаёт курсы в DTO-форме (`courseDescription`, `practiceSettings`
   * строкой, плоские `authoring*`, `languagePairId` без кодов). Здесь они
   * приводятся к доменной форме так же, как в `getById`, иначе course-root
   * экспорт в v4 теряет `description`/`practiceSettings`/`authoring`, а
   * `languagePair` подменяется дефолтом `ru/en`.
   *
   * @param courseId - The course ID.
   * @returns The export bundle with flat arrays: courses, programs, lessons, scenarios, cards, cardIndexMeta, warnings.
   *
   * @example
   * ```ts
   * const bundle = await coursesApi.getBundle('course-123');
   * ```
   */
  async getBundle(courseId: string): Promise<CourseExportBundle> {
    // Generated endpoint типизирует ответ как `CourseExportResponse`. Реальный
    // backend и mock-интерсептор могут оборачивать payload в `{ data }`,
    // поэтому поддерживаем обе формы.
    const response = await firstValueFrom<ApiResponse<CourseExportBundle>>(
      this.http.get<{ data: CourseExportBundle }>(buildApiUrl(`/courses/${courseId}/bundle`)),
    );
    const data = unwrapExportResponse(response);

    const courses = await Promise.all(
      (data.courses ?? []).map((course) =>
        this.normalizeBundleCourse(course as unknown as Record<string, unknown>),
      ),
    );

    const rawPrograms = (data.programs ?? []) as unknown as readonly Record<string, unknown>[];
    const rawScenarios = (data.scenarios ?? []) as unknown as readonly Record<string, unknown>[];
    const rawLessons = this.flattenBundleLessons(data.lessons, rawPrograms);

    const lessons = this.normalizeBundleLessons(rawLessons);
    const programs = this.normalizeBundlePrograms(rawPrograms, lessons);
    const scenarios = this.normalizeBundleScenarios(rawScenarios, lessons, programs);
    const lessonsWithScenarios = this.fillLessonScenarioIds(lessons, scenarios);
    const programsWithLessons = this.fillProgramLessonIds(programs, lessonsWithScenarios);
    const cards = this.normalizeBundleCards(
      (data.cards ?? []) as unknown as readonly Record<string, unknown>[],
    );

    return {
      courses,
      programs: programsWithLessons,
      lessons: lessonsWithScenarios,
      scenarios,
      cards,
      cardIndexMeta: data.cardIndexMeta,
      warnings: (data.warnings ?? []) as readonly CourseExportWarning[],
    };
  }

  /**
   * Возвращает плоский список уроков.
   *
   * @remarks
   * `CourseExportResponse` содержит flat `lessons[]`; если backend отдал
   * только вложенные `programs[].lessons`, разворачиваем их здесь, чтобы
   * exporter не потерял иерархию.
   */
  private flattenBundleLessons(
    flatLessons: readonly unknown[] | undefined,
    rawPrograms: readonly Record<string, unknown>[],
  ): readonly Record<string, unknown>[] {
    if (flatLessons && flatLessons.length > 0) {
      return flatLessons as unknown as readonly Record<string, unknown>[];
    }

    const nested: Record<string, unknown>[] = [];
    for (const program of rawPrograms) {
      const lessons = program['lessons'];
      if (Array.isArray(lessons)) {
        for (const lesson of lessons) {
          if (lesson && typeof lesson === 'object') {
            nested.push(lesson as Record<string, unknown>);
          }
        }
      }
    }
    return nested;
  }

  /**
   * Нормализует программы бандла.
   *
   * @remarks
   * `ProgramExport` не содержит `lessonIds` — список уроков выводится из
   * `programId` уроков (flat-массив бандла) либо заполняется позже.
   */
  private normalizeBundlePrograms(
    rawPrograms: readonly Record<string, unknown>[],
    lessons: readonly Lesson[],
  ): readonly Program[] {
    return rawPrograms.map((raw, index) => {
      const record = { ...raw };
      const id = asString(record['id']) ?? `program-${index}`;
      const lessonIds = normalizeIdArray(record['lessonIds']);
      const derivedLessonIds = lessons
        .filter((lesson) => String(lesson.programId) === id)
        .map((lesson) => lesson.id);

      return {
        ...record,
        id,
        courseId: asString(record['courseId']) ?? '',
        title: asString(record['title']) ?? '',
        description:
          asString(record['description']) ?? asString(record['programDescription']) ?? '',
        slug: asString(record['slug']),
        lessonIds: lessonIds.length > 0 ? lessonIds : derivedLessonIds,
        order: asNumber(record['order']) ?? index,
        requiredTier: record['requiredTier'] as Program['requiredTier'],
        published: asBoolean(record['published']),
        createdAt: asString(record['createdAt']),
        updatedAt: asString(record['updatedAt']) ?? '',
        visibility: record['visibility'] as Program['visibility'],
        prerequisiteProgramIds: normalizeIdArray(record['prerequisiteProgramIds']),
        authorId: asString(record['authorId']),
        authoringIdea: asString(record['authoringIdea']),
        ideaUpdatedAt: asString(record['ideaUpdatedAt']),
      } as Program;
    });
  }

  /** Нормализует уроки бандла (`prerequisiteLessonIds` может быть JSON-строкой). */
  private normalizeBundleLessons(
    rawLessons: readonly Record<string, unknown>[],
  ): readonly Lesson[] {
    return rawLessons.map((raw, index) => {
      const record = { ...raw };
      return {
        ...record,
        id: asString(record['id']) ?? `lesson-${index}`,
        programId: asString(record['programId']) ?? '',
        courseId: asString(record['courseId']),
        title: asString(record['title']) ?? '',
        description: asString(record['description']) ?? asString(record['lessonDescription']) ?? '',
        slug: asString(record['slug']),
        scenarioIds: normalizeIdArray(record['scenarioIds']),
        prerequisiteLessonIds: normalizeIdArray(record['prerequisiteLessonIds']),
        order: asNumber(record['order']) ?? index,
        published: asBoolean(record['published']),
        requiredTier: record['requiredTier'] as Lesson['requiredTier'],
        createdAt: asString(record['createdAt']),
        updatedAt: asString(record['updatedAt']) ?? '',
        visibility: record['visibility'] as Lesson['visibility'],
        authorId: asString(record['authorId']),
        authoringIdea: asString(record['authoringIdea']),
        ideaUpdatedAt: asString(record['ideaUpdatedAt']),
      } as Lesson;
    });
  }

  /**
   * Нормализует сценарии бандла.
   *
   * @remarks
   * `ScenarioExport` не содержит `lessonId`: связь восстанавливается по
   * `lesson.scenarioIds`. `cardSource` приходит JSON-строкой.
   */
  private normalizeBundleScenarios(
    rawScenarios: readonly Record<string, unknown>[],
    lessons: readonly Lesson[],
    programs: readonly Program[],
  ): readonly Scenario[] {
    const lessonByScenarioId = new Map<string, Lesson>();
    for (const lesson of lessons) {
      for (const scenarioId of lesson.scenarioIds) {
        lessonByScenarioId.set(String(scenarioId), lesson);
      }
    }

    const programById = new Map(programs.map((program) => [String(program.id), program]));

    return rawScenarios.map((raw, index) => {
      const record = { ...raw };
      const id = asString(record['id']) ?? `scenario-${index}`;
      const lesson = lessonByScenarioId.get(id);
      const lessonId = asString(record['lessonId']) ?? lesson?.id;
      const program =
        (lesson?.programId ? programById.get(String(lesson.programId)) : undefined) ??
        (asString(record['programId'])
          ? programById.get(asString(record['programId'])!)
          : undefined);

      return {
        ...record,
        id,
        title: asString(record['title']) ?? '',
        description:
          asString(record['description']) ?? asString(record['scenarioDescription']) ?? '',
        slug: asString(record['slug']),
        authorId: asString(record['authorId']) ?? '',
        cardSource: this.parseCardSource(record['cardSource']) as Scenario['cardSource'],
        published: asBoolean(record['published']) ?? false,
        requiredTier: record['requiredTier'] as Scenario['requiredTier'],
        order: asNumber(record['order']) ?? index,
        createdAt: asString(record['createdAt']),
        updatedAt: asString(record['updatedAt']) ?? '',
        visibility: record['visibility'] as Scenario['visibility'],
        courseId: asString(record['courseId']) ?? program?.courseId ?? lesson?.courseId,
        programId: asString(record['programId']) ?? program?.id ?? lesson?.programId,
        lessonId,
        authoringIdea: asString(record['authoringIdea']),
        ideaUpdatedAt: asString(record['ideaUpdatedAt']),
      } as Scenario;
    });
  }

  /** Заполняет `scenarioIds` уроков из нормализованных сценариев. */
  private fillLessonScenarioIds(
    lessons: readonly Lesson[],
    scenarios: readonly Scenario[],
  ): readonly Lesson[] {
    return lessons.map((lesson) => {
      if (lesson.scenarioIds.length > 0) {
        return lesson;
      }
      const scenarioIds = scenarios
        .filter((scenario) => String(scenario.lessonId) === String(lesson.id))
        .sort((left, right) => (left.order ?? 0) - (right.order ?? 0))
        .map((scenario) => scenario.id);
      return scenarioIds.length > 0 ? { ...lesson, scenarioIds } : lesson;
    });
  }

  /** Заполняет `lessonIds` программ из нормализованных уроков. */
  private fillProgramLessonIds(
    programs: readonly Program[],
    lessons: readonly Lesson[],
  ): readonly Program[] {
    return programs.map((program) => {
      if ((program.lessonIds?.length ?? 0) > 0) {
        return program;
      }
      const lessonIds = lessons
        .filter((lesson) => String(lesson.programId) === String(program.id))
        .sort((left, right) => left.order - right.order)
        .map((lesson) => lesson.id);
      return lessonIds.length > 0 ? { ...program, lessonIds } : program;
    });
  }

  /**
   * Нормализует карточки бандла.
   *
   * @remarks
   * Backend `CardExport` использует `content` (JSONB-строку), mock — доменную
   * форму. Backend-форма определяется по `content`/UPPER_CASE `kind` и
   * прогоняется через `CardBackendAdapter`.
   */
  private normalizeBundleCards(rawCards: readonly Record<string, unknown>[]): readonly Card[] {
    if (rawCards.length === 0) {
      return [];
    }

    const first = rawCards[0];
    const kind = first['kind'];
    const isBackendDto =
      typeof first['content'] === 'string' ||
      (typeof kind === 'string' && kind === kind.toUpperCase() && kind !== kind.toLowerCase());

    if (!isBackendDto) {
      return rawCards as unknown as readonly Card[];
    }

    const dtos = rawCards.map((card) => ({
      ...card,
      dataJson: card['content'] ?? card['dataJson'],
      authorId: card['authorId'] ?? 0,
      requiredTier: card['requiredTier'] ?? 'FREE',
      tags: card['tags'] ?? '[]',
      difficulty: card['difficulty'] ?? null,
    })) as unknown as BackendCardDto[];

    return CardBackendAdapter.toCards(dtos);
  }

  /**
   * Парсит `cardSource` (JSON-строка, режим-строка или объект) в объект.
   *
   * @remarks
   * `ScenarioExport.cardSource` — JSONB-строка; mock/legacy отдают объект.
   */
  private parseCardSource(value: unknown): Record<string, unknown> {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object') {
          return this.normalizeCardSourceIds(parsed as Record<string, unknown>);
        }
        if (typeof parsed === 'string') {
          return { mode: parsed };
        }
      } catch {
        // Не JSON — возможно, backend прислал просто режим.
      }

      if (trimmed === 'fixed' || trimmed === 'criteria' || trimmed === 'snapshot') {
        return { mode: trimmed };
      }

      return { mode: 'fixed', cardIds: [] };
    }

    if (value && typeof value === 'object') {
      return this.normalizeCardSourceIds(value as Record<string, unknown>);
    }

    return { mode: 'fixed', cardIds: [] };
  }

  /** Приводит `cardIds` внутри `cardSource` к строкам. */
  private normalizeCardSourceIds(source: Record<string, unknown>): Record<string, unknown> {
    if (!Array.isArray(source['cardIds'])) return source;
    return { ...source, cardIds: normalizeIdArray(source['cardIds']) };
  }

  /**
   * Нормализует курс бандла: DTO → доменная форма без дефолтов.
   *
   * @param course — сырой курс из `GET /courses/{id}/bundle`.
   * @returns Курс с восстановленными полями и парой (если она задана).
   */
  private async normalizeBundleCourse(
    course: Record<string, unknown>,
  ): Promise<CourseExportCourse> {
    // `normalizeCourseData` мутирует объект — копируем, чтобы не портить
    // ответ бандла, который может переиспользоваться вызывающим кодом.
    const normalized = await this.normalizeCourseData({ ...course });

    // Backend отдаёт BIGINT-идентификаторы числами, а доменная модель и
    // `collectCourseBundle` работают со строковыми ID. Без приведения
    // `id`/`programIds` к строке экспорт не находит курс/программы и падает
    // с сообщением «курс не найден или у курса не задана языковая пара».
    const normalizedId = asString(normalized['id']);
    if (normalizedId) {
      normalized['id'] = normalizedId;
    }
    normalized['programIds'] = normalizeIdArray(normalized['programIds']);

    const languagePair = this.readLanguagePair(normalized);

    if (languagePair) {
      normalized['languagePair'] = languagePair;
    } else {
      // Частичную пару не дополняем `ru/en`: экспорт должен упасть с
      // понятной ошибкой, а не записать неверные данные.
      delete normalized['languagePair'];
    }

    return normalized as unknown as CourseExportCourse;
  }

  /**
   * Читает языковую пару из нормализованного курса без подстановки дефолтов.
   *
   * @param data — нормализованный курс.
   * @returns Пара, если заданы оба кода и они различаются; иначе `undefined`.
   */
  private readLanguagePair(data: Record<string, unknown>): LanguagePair | undefined {
    const raw = data['languagePair'];
    if (!raw || typeof raw !== 'object') {
      return undefined;
    }

    const pair = raw as { known?: unknown; learning?: unknown };
    const known = typeof pair.known === 'string' ? pair.known.trim() : '';
    const learning = typeof pair.learning === 'string' ? pair.learning.trim() : '';

    if (!known || !learning || known === learning) {
      return undefined;
    }

    return {
      known: known as ContentLanguage,
      learning: learning as ContentLanguage,
    };
  }
}
