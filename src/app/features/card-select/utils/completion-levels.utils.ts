import type { CourseWithPrograms, Lesson } from '../../../entities/course/model';
import type { ProgramWithLessons } from '../../../entities/program/model';
import type { CompletionLevel } from '../types';

/**
 * Numeric rank of each completion level (higher = wider scope).
 *
 * @remarks
 * Used to pick the maximum completed level: `course > program > lesson > scenario`.
 */
export const COMPLETION_LEVEL_RANK: Record<CompletionLevel, number> = {
  scenario: 0,
  lesson: 1,
  program: 2,
  course: 3,
};

/** A lesson paired with the program it belongs to. */
export type CourseLessonEntry = {
  lesson: Lesson;
  program: ProgramWithLessons;
};

/**
 * Flattens a course into ordered `(program, lesson)` entries.
 *
 * @param course - The resolved course (may be `null`).
 * @returns Lessons ordered by program order and then by lesson order.
 */
export function flattenCourseLessons(
  course: CourseWithPrograms | null,
): readonly CourseLessonEntry[] {
  if (!course) {
    return [];
  }

  const programs = [...course.programs].sort((left, right) => left.order - right.order);
  const entries: CourseLessonEntry[] = [];

  for (const program of programs) {
    const lessons = [...(program.lessons ?? [])].sort((left, right) => left.order - right.order);
    for (const lesson of lessons) {
      entries.push({ lesson, program });
    }
  }

  return entries;
}

/**
 * Finds a lesson entry (lesson + parent program) by lesson ID.
 *
 * @param course - The resolved course.
 * @param lessonId - The lesson ID to find.
 * @returns The matching entry or `null`.
 */
export function findLessonEntry(
  course: CourseWithPrograms | null,
  lessonId: string,
): CourseLessonEntry | null {
  if (!lessonId) {
    return null;
  }
  return flattenCourseLessons(course).find((entry) => entry.lesson.id === lessonId) ?? null;
}

/**
 * Finds the program containing a given lesson.
 *
 * @param course - The resolved course.
 * @param lessonId - The lesson ID.
 * @returns The parent program or `null`.
 */
export function findProgramByLesson(
  course: CourseWithPrograms | null,
  lessonId: string,
): ProgramWithLessons | null {
  return findLessonEntry(course, lessonId)?.program ?? null;
}

/**
 * Finds a program by ID within the course.
 *
 * @param course - The resolved course.
 * @param programId - The program ID.
 * @returns The matching program or `null`.
 */
export function findProgramById(
  course: CourseWithPrograms | null,
  programId: string,
): ProgramWithLessons | null {
  if (!course || !programId) {
    return null;
  }
  return course.programs.find((program) => program.id === programId) ?? null;
}

/**
 * Returns the next lesson after the given one, crossing program boundaries.
 *
 * @param course - The resolved course.
 * @param lessonId - The current lesson ID.
 * @returns The next lesson entry or `null` when the lesson is the last one.
 */
export function findNextLessonEntry(
  course: CourseWithPrograms | null,
  lessonId: string,
): CourseLessonEntry | null {
  const entries = flattenCourseLessons(course);
  const index = entries.findIndex((entry) => entry.lesson.id === lessonId);
  if (index < 0 || index >= entries.length - 1) {
    return null;
  }
  return entries[index + 1] ?? null;
}

/**
 * Returns the next lesson within the same program.
 *
 * @param course - The resolved course.
 * @param lessonId - The current lesson ID.
 * @returns The next lesson entry inside the same program, or `null` when the
 * lesson is the last one in its program.
 */
export function findNextLessonInProgram(
  course: CourseWithPrograms | null,
  lessonId: string,
): CourseLessonEntry | null {
  const entry = findLessonEntry(course, lessonId);
  if (!entry) {
    return null;
  }

  const lessons = [...(entry.program.lessons ?? [])].sort(
    (left, right) => left.order - right.order,
  );
  const index = lessons.findIndex((lesson) => lesson.id === lessonId);
  if (index < 0 || index >= lessons.length - 1) {
    return null;
  }

  return { lesson: lessons[index + 1]!, program: entry.program };
}

/**
 * Returns the next program after the given one.
 *
 * @param course - The resolved course.
 * @param programId - The current program ID.
 * @returns The next program or `null` when the current program is the last one.
 */
export function findNextProgram(
  course: CourseWithPrograms | null,
  programId: string,
): ProgramWithLessons | null {
  if (!course) {
    return null;
  }
  const programs = [...course.programs].sort((left, right) => left.order - right.order);
  const index = programs.findIndex((program) => program.id === programId);
  if (index < 0 || index >= programs.length - 1) {
    return null;
  }
  return programs[index + 1] ?? null;
}

/**
 * Returns the first lesson of a program.
 *
 * @param program - The program with resolved lessons.
 * @returns The first lesson or `null` when the program has no lessons.
 */
export function findFirstLessonOfProgram(program: ProgramWithLessons | null): Lesson | null {
  if (!program) {
    return null;
  }
  const lessons = [...(program.lessons ?? [])].sort((left, right) => left.order - right.order);
  return lessons[0] ?? null;
}

/**
 * Picks the widest completed level.
 *
 * @param levels - Completed levels (may be empty).
 * @returns The maximum level; defaults to `scenario` when nothing is provided.
 */
export function maxCompletionLevel(levels: readonly CompletionLevel[]): CompletionLevel {
  let max: CompletionLevel = 'scenario';
  for (const level of levels) {
    if (COMPLETION_LEVEL_RANK[level] > COMPLETION_LEVEL_RANK[max]) {
      max = level;
    }
  }
  return max;
}
