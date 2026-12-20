import { describe, expect, it } from 'vitest';
import type { CourseWithPrograms, Lesson } from '../../../entities/course/model';
import type { ProgramWithLessons } from '../../../entities/program/model';
import {
  findFirstLessonOfProgram,
  findLessonEntry,
  findNextLessonEntry,
  findNextLessonInProgram,
  findNextProgram,
  findProgramById,
  findProgramByLesson,
  flattenCourseLessons,
  maxCompletionLevel,
} from './completion-levels.utils';

const makeLesson = (id: string, order: number, scenarioIds: readonly string[] = []): Lesson =>
  ({
    id,
    programId: 'unused',
    title: `Lesson ${id}`,
    description: '',
    scenarioIds,
    prerequisiteLessonIds: [],
    order,
    updatedAt: '2026-01-01T00:00:00.000Z',
  }) as Lesson;

const makeProgram = (id: string, order: number, lessons: readonly Lesson[]): ProgramWithLessons =>
  ({
    id,
    courseId: 'course-1',
    title: `Program ${id}`,
    description: '',
    order,
    updatedAt: '2026-01-01T00:00:00.000Z',
    lessons,
  }) as ProgramWithLessons;

const makeCourse = (programs: readonly ProgramWithLessons[]): CourseWithPrograms =>
  ({
    id: 'course-1',
    title: 'Course',
    description: '',
    programIds: programs.map((program) => program.id),
    programs,
    languagePair: { known: 'ru', learning: 'en' },
    order: 0,
    updatedAt: '2026-01-01T00:00:00.000Z',
  }) as unknown as CourseWithPrograms;

const course = makeCourse([
  makeProgram('p2', 2, [makeLesson('l3', 1, ['s3'])]),
  makeProgram('p1', 1, [makeLesson('l2', 2, ['s2']), makeLesson('l1', 1, ['s1'])]),
]);

describe('completion-levels.utils', () => {
  it('flattens lessons ordered by program and lesson order', () => {
    expect(flattenCourseLessons(course).map((entry) => entry.lesson.id)).toEqual([
      'l1',
      'l2',
      'l3',
    ]);
  });

  it('returns an empty list for a null course', () => {
    expect(flattenCourseLessons(null)).toEqual([]);
  });

  it('finds a lesson entry and its parent program', () => {
    const entry = findLessonEntry(course, 'l2');
    expect(entry?.lesson.id).toBe('l2');
    expect(entry?.program.id).toBe('p1');
    expect(findLessonEntry(course, 'missing')).toBeNull();
    expect(findLessonEntry(course, '')).toBeNull();
  });

  it('finds the program by lesson and by ID', () => {
    expect(findProgramByLesson(course, 'l3')?.id).toBe('p2');
    expect(findProgramById(course, 'p1')?.id).toBe('p1');
    expect(findProgramById(course, 'missing')).toBeNull();
  });

  it('returns the next lesson across program boundaries', () => {
    expect(findNextLessonEntry(course, 'l1')?.lesson.id).toBe('l2');
    expect(findNextLessonEntry(course, 'l2')?.lesson.id).toBe('l3');
    expect(findNextLessonEntry(course, 'l3')).toBeNull();
  });

  it('returns the next lesson within the same program only', () => {
    expect(findNextLessonInProgram(course, 'l1')?.lesson.id).toBe('l2');
    expect(findNextLessonInProgram(course, 'l2')).toBeNull();
    expect(findNextLessonInProgram(course, 'l3')).toBeNull();
  });

  it('returns the next program by order', () => {
    expect(findNextProgram(course, 'p1')?.id).toBe('p2');
    expect(findNextProgram(course, 'p2')).toBeNull();
    expect(findNextProgram(course, 'missing')).toBeNull();
  });

  it('returns the first lesson of a program', () => {
    expect(findFirstLessonOfProgram(findProgramById(course, 'p1'))?.id).toBe('l1');
    expect(findFirstLessonOfProgram(null)).toBeNull();
  });

  it('picks the widest completed level', () => {
    expect(maxCompletionLevel(['scenario', 'lesson'])).toBe('lesson');
    expect(maxCompletionLevel(['scenario', 'course', 'program'])).toBe('course');
    expect(maxCompletionLevel([])).toBe('scenario');
  });
});
