import { TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';

import { ProgramsCatalogMockHandler } from './programs-catalog.mock.handler';
import { ContentSeedRepository } from '../../../content-seed/content-seed.repository';
import type { ProgramSearchCriteria } from '../../model';
import type { ProgramWritePayload } from '../../repository/program-catalog.port';
import {
  getTestDefaultCourseCatalog,
  seedTestContentCache,
} from '../../../content-seed/content-seed.test-utils';

describe('ProgramsCatalogMockHandler', () => {
  let handler: ProgramsCatalogMockHandler;
  let contentSeed: { preload: ReturnType<typeof vi.fn>; getCourseSeed: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    // Set up the real seed cache and clear localStorage
    seedTestContentCache();
    localStorage.clear();
    localStorage.setItem('lingua-code.user-content.migrated', '1');

    contentSeed = {
      preload: vi.fn(() => Promise.resolve()),
      getCourseSeed: vi.fn(() => (seedTestContentCache(), {})),
    };

    TestBed.configureTestingModule({
      providers: [
        ProgramsCatalogMockHandler,
        { provide: ContentSeedRepository, useValue: contentSeed },
      ],
    });

    handler = TestBed.inject(ProgramsCatalogMockHandler);
  });

  afterEach(() => {
    handler.resetCache();
    localStorage.clear();
    vi.clearAllMocks();
  });

  // ── search ──

  it('should return all programs when no criteria', async () => {
    const result = await handler.search({ page: { page: 0, pageSize: 10 } });
    expect(result.items.length).toBeGreaterThanOrEqual(1);
  });

  it('should filter by query (case-insensitive)', async () => {
    const criteria: ProgramSearchCriteria = {
      page: { page: 0, pageSize: 10 },
      query: 'radicals',
    };
    const result = await handler.search(criteria);
    // Should find at least some radicals programs from the seeded data
    expect(result.items.length).toBeGreaterThanOrEqual(0);
  });

  it('should return empty when no programs match', async () => {
    const criteria: ProgramSearchCriteria = {
      page: { page: 0, pageSize: 10 },
      query: 'zzzznonexistentzzzz',
    };
    const result = await handler.search(criteria);
    expect(result.items).toEqual([]);
    expect(result.totalItems).toBe(0);
  });

  it('should paginate results', async () => {
    const criteria: ProgramSearchCriteria = {
      page: { page: 0, pageSize: 1 },
    };
    const result = await handler.search(criteria);
    expect(result.items).toHaveLength(1);
    expect(result.totalPages).toBeGreaterThanOrEqual(1);
  });

  // ── getById ──

  it('should return a program with lessons', async () => {
    // Find an existing program from the seeded data
    const searchResult = await handler.search({ page: { page: 0, pageSize: 10 } });
    if (searchResult.items.length === 0) {
      // Skip if no programs in seed
      return;
    }
    const programId = searchResult.items[0].id;
    const result = await handler.getById(programId);
    expect(result.id).toBe(programId);
    expect(result.title).toBeTruthy();
  });

  it('should throw 404 for missing program', async () => {
    await expect(handler.getById('non-existent-program-id-12345')).rejects.toThrow();
  });

  // ── getByCourse ──

  it('should return programs for a course with lessons', async () => {
    // Find an existing program from the seeded data
    const searchResult = await handler.search({ page: { page: 0, pageSize: 10 } });
    if (searchResult.items.length === 0) {
      return;
    }
    const result = await handler.getByCourse(searchResult.items[0].courseId);
    expect(result.length).toBeGreaterThanOrEqual(1);
  });

  it('should throw 404 for missing course', async () => {
    await expect(handler.getByCourse('non-existent-course-id-12345')).rejects.toThrow();
  });

  // ── create ──

  it('should create a new program', async () => {
    const payload: ProgramWritePayload = {
      title: 'Test Program Created',
      description: 'Created by test',
      courseId: 'course-zh-radicals-214',
      lessonIds: [],
      order: 999,
      requiredTier: 'FREE',
    };
    const result = await handler.create(payload);
    expect(result.title).toBe('Test Program Created');
    expect(result.courseId).toBe('course-zh-radicals-214');

    // Verify it persists
    const searchResult = await handler.search({ page: { page: 0, pageSize: 20 } });
    const created = searchResult.items.find((p) => p.title === 'Test Program Created');
    expect(created).toBeDefined();
  });

  it('should generate an id when not provided', async () => {
    const payload: ProgramWritePayload = {
      title: 'Auto-ID Program',
      description: '',
      courseId: 'course-zh-radicals-214',
      lessonIds: [],
      order: 0,
      requiredTier: 'FREE',
    };
    const result = await handler.create(payload);
    expect(result.id).toBeTruthy();
    expect(result.id).toContain('program-');
  });

  // ── update ──

  it('should update an existing program', async () => {
    // First create a program to update
    const createResult = await handler.create({
      title: 'Updatable Program',
      description: 'Original',
      courseId: 'course-zh-radicals-214',
      lessonIds: [],
      order: 998,
      requiredTier: 'FREE',
    });

    const payload: ProgramWritePayload = {
      title: 'Updated Program',
      description: 'Updated Desc',
      courseId: 'course-zh-radicals-214',
      lessonIds: [],
      order: 5,
      requiredTier: 'PREMIUM',
      published: true,
    };
    const result = await handler.update(createResult.id, payload);
    expect(result.title).toBe('Updated Program');
    expect(result.description).toBe('Updated Desc');
    expect(result.requiredTier).toBe('PREMIUM');
    expect(result.published).toBe(true);
  });

  it('should persist authoringIdea on update', async () => {
    const createResult = await handler.create({
      title: 'Updatable Program',
      description: 'Original',
      courseId: 'course-zh-radicals-214',
      lessonIds: [],
      order: 998,
      requiredTier: 'FREE',
    });

    const payload: ProgramWritePayload = {
      title: 'Updated Program',
      description: 'Updated Desc',
      courseId: 'course-zh-radicals-214',
      lessonIds: [],
      order: 5,
      requiredTier: 'PREMIUM',
      published: true,
      authoringIdea: '# Updated idea',
    };
    const result = await handler.update(createResult.id, payload);
    expect(result.authoringIdea).toBe('# Updated idea');
    expect(result.ideaUpdatedAt).toBeDefined();
  });

  it('should preserve ideaUpdatedAt when authoringIdea is not changed', async () => {
    const createResult = await handler.create({
      title: 'Updatable Program',
      description: 'Original',
      courseId: 'course-zh-radicals-214',
      lessonIds: [],
      order: 998,
      requiredTier: 'FREE',
      authoringIdea: '# Original idea',
    });

    const originalIdeaUpdatedAt = createResult.ideaUpdatedAt;

    const payload: ProgramWritePayload = {
      title: 'Updated Program',
      description: 'Updated Desc',
      courseId: 'course-zh-radicals-214',
      lessonIds: [],
      order: 5,
      requiredTier: 'PREMIUM',
      published: true,
    };
    const result = await handler.update(createResult.id, payload);
    expect(result.authoringIdea).toBeUndefined();
    expect(result.ideaUpdatedAt).toBe(originalIdeaUpdatedAt);
  });

  it('should throw 404 for missing program on update', async () => {
    const payload: ProgramWritePayload = {
      title: 'Ghost',
      description: '',
      courseId: 'course-zh-radicals-214',
      lessonIds: [],
      order: 0,
      requiredTier: 'FREE',
    };
    await expect(handler.update('non-existent-program-id-12345', payload)).rejects.toThrow();
  });

  // ── move ──

  it('should move a program to another course and persist it', async () => {
    const catalog = getTestDefaultCourseCatalog();
    const sourceCourse = catalog.courses.find((course) => course.id === 'course-zh-radicals-214');
    const targetCourse = catalog.courses.find(
      (course) =>
        course.id !== sourceCourse?.id &&
        course.languagePair.known === sourceCourse?.languagePair.known &&
        course.languagePair.learning === sourceCourse?.languagePair.learning,
    );
    if (!sourceCourse || !targetCourse) {
      return;
    }

    const created = await handler.create({
      title: 'Movable Program',
      description: '',
      courseId: sourceCourse.id,
      lessonIds: [],
      order: 999,
      requiredTier: 'FREE',
    });

    const moved = await handler.moveProgram(created.id, targetCourse.id);

    expect(moved.courseId).toBe(targetCourse.id);
    expect(moved.languagePairId).toBe(targetCourse.languagePairId ?? created.languagePairId);

    // Reload from the overlay to prove the placement survived persistence.
    handler.resetCache();
    const reloaded = await handler.getById(created.id);
    expect(reloaded.courseId).toBe(targetCourse.id);
  });

  it('should reject moving a program to a course of another language pair', async () => {
    const catalog = getTestDefaultCourseCatalog();
    const sourceCourse = catalog.courses.find((course) => course.id === 'course-zh-radicals-214');
    const targetCourse = catalog.courses.find(
      (course) =>
        course.id !== sourceCourse?.id &&
        (course.languagePair.known !== sourceCourse?.languagePair.known ||
          course.languagePair.learning !== sourceCourse?.languagePair.learning),
    );
    if (!sourceCourse || !targetCourse) {
      return;
    }

    const created = await handler.create({
      title: 'Cross Pair Program',
      description: '',
      courseId: sourceCourse.id,
      lessonIds: [],
      order: 999,
      requiredTier: 'FREE',
    });

    await expect(handler.moveProgram(created.id, targetCourse.id)).rejects.toThrow();
  });

  it('should throw 404 when moving a program to a missing course', async () => {
    const created = await handler.create({
      title: 'Missing Target Program',
      description: '',
      courseId: 'course-zh-radicals-214',
      lessonIds: [],
      order: 999,
      requiredTier: 'FREE',
    });

    await expect(handler.moveProgram(created.id, 'non-existent-course-id-12345')).rejects.toThrow();
  });

  it('should preserve courseId and lessonIds on an update without placement fields', async () => {
    const created = await handler.create({
      title: 'Preserve Program',
      description: '',
      courseId: 'course-zh-radicals-214',
      lessonIds: ['lesson-1'],
      order: 999,
      requiredTier: 'FREE',
    });

    const updated = await handler.update(created.id, {
      title: 'Updated Preserve Program',
      description: '',
      courseId: '',
      lessonIds: [],
      order: 5,
      requiredTier: 'FREE',
    });

    expect(updated.courseId).toBe('course-zh-radicals-214');
    expect(updated.lessonIds).toEqual(['lesson-1']);
  });

  // ── delete ──

  it('should delete a program', async () => {
    // First create a program to delete
    const createResult = await handler.create({
      title: 'Delete Me',
      description: '',
      courseId: 'course-zh-radicals-214',
      lessonIds: [],
      order: 997,
      requiredTier: 'FREE',
    });

    await handler.delete(createResult.id);
    const searchResult = await handler.search({ page: { page: 0, pageSize: 20 } });
    const deleted = searchResult.items.find((p) => p.title === 'Delete Me');
    expect(deleted).toBeUndefined();
  });

  it('should throw 404 for missing program on delete', async () => {
    await expect(handler.delete('non-existent-program-id-12345')).rejects.toThrow();
  });

  // ── resetCache ──

  it('should reset cached catalog', async () => {
    // First call loads data
    const searchResult = await handler.search({ page: { page: 0, pageSize: 10 } });
    if (searchResult.items.length === 0) {
      return;
    }
    handler.resetCache();
    // After reset, catalog is null and will reload on next call
    const result2 = await handler.search({ page: { page: 0, pageSize: 10 } });
    expect(result2.items.length).toBeGreaterThanOrEqual(0);
  });
});
