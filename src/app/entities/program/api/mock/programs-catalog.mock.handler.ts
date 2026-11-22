import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import type {
  Program,
  ProgramIndexEntry,
  ProgramSearchCriteria,
  ProgramSearchPage,
  ProgramWithLessons,
} from '../../model';
import type { ProgramWritePayload } from '../../repository/program-catalog.port';
import { paginateArray } from '../../../../shared/utils/pagination';
import { ContentSeedRepository } from '../../../content-seed/content-seed.repository';
import { loadCourseCatalogFromStorage } from '../../../course/storage/courses-storage';

import type { CourseCatalogState } from '../../../course/storage/courses-storage';
import { saveCourseCatalogToStorage } from '../../../course/storage/courses-storage';

/**
 * Mock handler for program catalog operations.
 *
 * @remarks
 * Provides in-memory search, CRUD, and retrieval for programs using
 * `ContentSeedRepository` as the data source. Used by
 * `programsApiMockInterceptor` to simulate API responses during development.
 */
@Injectable({ providedIn: 'root' })
export class ProgramsCatalogMockHandler {
  private readonly contentSeed = inject(ContentSeedRepository);

  private catalog: CourseCatalogState | null = null;

  /**
   * Searches programs by criteria and returns a paginated result.
   *
   * @param criteria - The search criteria to filter programs.
   * @returns A `ProgramSearchPage` containing the filtered programs.
   */
  async search(criteria: ProgramSearchCriteria): Promise<ProgramSearchPage> {
    await this.ensureData();

    const allPrograms = this.catalog!.programs ?? [];
    const filtered: ProgramIndexEntry[] = allPrograms
      .filter((program) => {
        // Filter by courseId if specified
        if (criteria.courseId && program.courseId !== criteria.courseId) {
          return false;
        }

        // Filter by query (title search)
        if (criteria.query) {
          const queryLower = criteria.query.toLowerCase();
          if (!program.title.toLowerCase().includes(queryLower)) {
            return false;
          }
        }

        return true;
      })
      .map((program) => ({
        id: program.id,
        courseId: program.courseId,
        title: program.title,
        order: program.order,
        lessonCount: program.lessonIds?.length ?? 0,
        updatedAt: program.updatedAt,
      }));

    return paginateArray(filtered, criteria.page);
  }

  /**
   * Retrieves a program with its lessons fully resolved.
   *
   * @param programId - The unique identifier of the program.
   * @returns The matching `ProgramWithLessons` object.
   * @throws `HttpErrorResponse` with status 404 if no program is found.
   */
  async getById(programId: string): Promise<ProgramWithLessons> {
    await this.ensureData();

    const program = (this.catalog!.programs ?? []).find((p) => p.id === programId);
    if (!program) {
      throw notFound(`Программа '${programId}' не найдена`);
    }

    const lessons = (this.catalog!.lessons ?? [])
      .filter((lesson) => lesson.programId === programId)
      .sort((left, right) => left.order - right.order);

    return { ...program, lessons };
  }

  /**
   * Retrieves all programs for a given course with lessons resolved.
   *
   * @param courseId - The course ID.
   * @returns Array of programs with lessons in the course, sorted by order.
   * @throws `HttpErrorResponse` with status 404 if no course is found.
   */
  async getByCourse(courseId: string): Promise<readonly ProgramWithLessons[]> {
    await this.ensureData();

    // Verify course exists
    if (!this.catalog!.courses.some((c) => c.id === courseId)) {
      throw notFound(`Курс '${courseId}' не найден`);
    }

    const programs = (this.catalog!.programs ?? [])
      .filter((p) => p.courseId === courseId)
      .sort((left, right) => left.order - right.order);

    return programs.map((program) => {
      const lessons = (this.catalog!.lessons ?? [])
        .filter((lesson) => lesson.programId === program.id)
        .sort((left, right) => left.order - right.order);
      return { ...program, lessons };
    });
  }

  /**
   * Creates a new program within a course.
   *
   * @param payload - The program creation payload.
   * @returns The created program.
   */
  async create(payload: ProgramWritePayload): Promise<Program> {
    await this.ensureData();

    const id = payload.id ?? `program-${Date.now()}`;
    const newProgram: Program = {
      id,
      courseId: payload.courseId,
      title: payload.title,
      description: payload.description,
      lessonIds: payload.lessonIds,
      order: payload.order,
      requiredTier: payload.requiredTier,
      languagePairId: payload.languagePairId,
      published: payload.published,
      authoringIdea: payload.authoringIdea,
      updatedAt: new Date().toISOString(),
    };

    this.catalog!.programs ??= [];
    this.catalog!.programs.push(newProgram);
    this.persist();

    return newProgram;
  }

  /**
   * Updates an existing program.
   *
   * @param programId - The program ID.
   * @param payload - The program update payload.
   * @returns The updated program.
   * @throws `HttpErrorResponse` with status 404 if not found.
   */
  async update(programId: string, payload: ProgramWritePayload): Promise<Program> {
    await this.ensureData();

    const programs = this.catalog!.programs ?? [];
    const idx = programs.findIndex((p) => p.id === programId);
    if (idx === -1) {
      throw notFound(`Программа '${programId}' не найдена`);
    }

    const existing = programs[idx];
    const updated: Program = {
      ...existing,
      // The regular update payload does not carry placement: preserve the
      // current course/language pair unless they are explicitly provided.
      courseId: payload.courseId || existing.courseId,
      title: payload.title,
      description: payload.description,
      // Lesson composition is managed elsewhere; an omitted list must not wipe it.
      lessonIds: payload.lessonIds.length > 0 ? payload.lessonIds : existing.lessonIds,
      order: payload.order,
      requiredTier: payload.requiredTier,
      languagePairId: payload.languagePairId ?? existing.languagePairId,
      published: payload.published,
      updatedAt: new Date().toISOString(),
      authoringIdea: payload.authoringIdea,
      ideaUpdatedAt: payload.authoringIdea ? new Date().toISOString() : existing.ideaUpdatedAt,
    };

    programs[idx] = updated;
    this.persist();

    return updated;
  }

  /**
   * Moves a program to another course.
   *
   * @remarks
   * Mirrors `PATCH /programs/{programId}/move`: the program ID, lessons,
   * scenarios, cards and learning results are preserved; the language pair is
   * derived from the target course. Moving to a course of another language
   * pair is rejected with `409 Conflict`.
   *
   * @param programId - The program ID.
   * @param courseId - The target course ID.
   * @returns The moved program with lessons resolved.
   * @throws `HttpErrorResponse` with status 404 if the program or course is
   *   missing, or 409 if the target course belongs to another language pair.
   */
  async moveProgram(programId: string, courseId: string): Promise<ProgramWithLessons> {
    await this.ensureData();

    const programs = this.catalog!.programs ?? [];
    const idx = programs.findIndex((p) => p.id === programId);
    if (idx === -1) {
      throw notFound(`Программа '${programId}' не найдена`);
    }

    const targetCourse = this.catalog!.courses.find((course) => course.id === courseId);
    if (!targetCourse) {
      throw notFound(`Курс '${courseId}' не найден`);
    }

    const existing = programs[idx];
    const targetLanguagePairId = targetCourse.languagePairId ?? existing.languagePairId;
    const sourceCourse = this.catalog!.courses.find((course) => course.id === existing.courseId);
    const pairMismatchById =
      existing.languagePairId !== undefined &&
      targetLanguagePairId !== undefined &&
      existing.languagePairId !== targetLanguagePairId;
    // Seeded fixtures may not carry numeric `languagePairId`; fall back to the
    // language-pair codes so the mock still mirrors the backend 409 rule.
    const pairMismatchByCodes =
      (existing.languagePairId === undefined || targetCourse.languagePairId === undefined) &&
      sourceCourse?.languagePair !== undefined &&
      (sourceCourse.languagePair.known !== targetCourse.languagePair.known ||
        sourceCourse.languagePair.learning !== targetCourse.languagePair.learning);

    if (pairMismatchById || pairMismatchByCodes) {
      throw conflict('Нельзя перенести программу в курс другой языковой пары');
    }

    const updated: Program = {
      ...existing,
      courseId,
      languagePairId: targetLanguagePairId,
      updatedAt: new Date().toISOString(),
    };
    programs[idx] = updated;

    this.catalog!.lessons = (this.catalog!.lessons ?? []).map((lesson) =>
      lesson.programId === programId
        ? {
            ...lesson,
            courseId,
            ...(targetLanguagePairId !== undefined ? { languagePairId: targetLanguagePairId } : {}),
          }
        : lesson,
    );

    this.persist();

    const lessons = this.catalog!.lessons.filter((lesson) => lesson.programId === programId).sort(
      (left, right) => left.order - right.order,
    );
    return { ...updated, lessons };
  }

  /**
   * Deletes a program by ID.
   *
   * @param programId - The program ID.
   * @throws `HttpErrorResponse` with status 404 if not found.
   */
  async delete(programId: string): Promise<void> {
    await this.ensureData();

    const programs = this.catalog!.programs ?? [];
    const idx = programs.findIndex((p) => p.id === programId);
    if (idx === -1) {
      throw notFound(`Программа '${programId}' не найдена`);
    }

    programs.splice(idx, 1);
    this.persist();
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

  private persist(): void {
    saveCourseCatalogToStorage(this.catalog!);
  }
}

function notFound(message: string): HttpErrorResponse {
  return new HttpErrorResponse({ status: 404, statusText: 'Not Found', error: { message } });
}

function conflict(message: string): HttpErrorResponse {
  return new HttpErrorResponse({ status: 409, statusText: 'Conflict', error: { message } });
}
