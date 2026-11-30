/**
 * Спецификация JsonFormatAdapter: выбор версии, ancestors и scoped filename.
 */

import { describe, expect, it } from 'vitest';

import type { CourseBundleV3 } from '../../../../entities/course/utils/course-bundle.types';
import type { ExportContext, NormalizedEntity } from '../../core/export-context';
import type { ExportEntityKind } from '../../types';
import { JsonFormatAdapter, type JsonEnrichedContext } from './json-adapter';

function entity(
  id: string,
  kind: ExportEntityKind,
  data: Record<string, unknown>,
): NormalizedEntity {
  return { id, kind, data };
}

function makeContext(overrides: Partial<ExportContext> = {}): ExportContext {
  return {
    entityKind: 'course',
    entityId: 'course-1',
    format: 'json',
    options: {},
    scope: undefined,
    ancestors: {},
    entities: {
      cards: [],
      scenarios: [],
      lessons: [],
      programs: [],
      courses: [],
    },
    enriched: {},
    progress: { percent: 0, status: 'idle' },
    ...overrides,
  };
}

describe('JsonFormatAdapter', () => {
  it('по умолчанию выбирает v4 и строит ID-less дерево', () => {
    const context = makeContext({
      entityKind: 'program',
      entityId: 'program-1',
      scope: { kind: 'program', id: 'program-1', title: 'Программа' },
      ancestors: {
        course: entity('course-1', 'course', {
          id: 'course-1',
          title: 'Курс',
          languagePair: { known: 'ru', learning: 'en' },
          programIds: ['program-1'],
        }),
      },
      entities: {
        cards: [],
        scenarios: [],
        lessons: [],
        programs: [
          entity('program-1', 'program', {
            id: 'program-1',
            title: 'Программа',
            lessonIds: [],
          }),
        ],
        courses: [],
      },
    });

    JsonFormatAdapter.enrich(context, {});
    const enriched = context.enriched as JsonEnrichedContext;
    const bundle = enriched.bundle as unknown as {
      formatVersion: number;
      root: { kind: string; ref: string };
      scope: { path: { ref: string }[] };
      course: { programs: { ref: string }[] };
    };

    expect(enriched.version).toBe('v4');
    expect(bundle.formatVersion).toBe(4);
    expect(bundle.root).toEqual({ kind: 'program', ref: 'p0', title: 'Программа' });
    expect(bundle.scope.path.map((entry) => entry.ref)).toEqual(['c0', 'p0']);
    expect(bundle.course.programs.map((item) => item.ref)).toEqual(['p0']);
  });

  it('явно выбирает v3 и использует context.ancestors', () => {
    const context = makeContext({
      entityKind: 'program',
      entityId: 'program-1',
      scope: { kind: 'program', id: 'program-1', title: 'Программа' },
      ancestors: {
        course: entity('course-1', 'course', {
          id: 'course-1',
          title: 'Курс',
          programIds: ['program-1'],
        }),
      },
      entities: {
        cards: [],
        scenarios: [],
        lessons: [],
        programs: [
          entity('program-1', 'program', {
            id: 'program-1',
            title: 'Программа',
            lessonIds: [],
          }),
        ],
        courses: [],
      },
    });

    JsonFormatAdapter.enrich(context, { bundleVersion: 'v3' });
    const enriched = context.enriched as JsonEnrichedContext;
    const bundle = enriched.bundle as unknown as CourseBundleV3;

    expect(enriched.version).toBe('v3');
    expect(bundle.formatVersion).toBe(3);
    expect(bundle.scope.path.map((entry) => entry.id)).toEqual(['course-1', 'program-1']);
    expect(bundle.course.programIds).toEqual(['program-1']);
  });

  it('явно выбирает v2 и не требует ancestors', () => {
    const context = makeContext({
      entities: {
        cards: [],
        scenarios: [],
        lessons: [],
        programs: [],
        courses: [
          entity('course-1', 'course', {
            id: 'course-1',
            title: 'Курс',
            programIds: [],
          }),
        ],
      },
    });

    JsonFormatAdapter.enrich(context, { bundleVersion: 'v2' });
    const enriched = context.enriched as JsonEnrichedContext;

    expect(enriched.version).toBe('v2');
    expect((enriched.bundle as { formatVersion: number }).formatVersion).toBe(2);
  });

  it('сериализует v3 с node-scoped именем файла', () => {
    const context = makeContext({
      entityKind: 'program',
      entityId: 'program-1',
      scope: { kind: 'program', id: 'program-1', title: 'Program' },
      ancestors: {
        course: entity('course-1', 'course', {
          id: 'course-1',
          title: 'Курс',
          programIds: ['program-1'],
        }),
      },
      entities: {
        cards: [],
        scenarios: [],
        lessons: [],
        programs: [
          entity('program-1', 'program', {
            id: 'program-1',
            title: 'Program',
            slug: 'program-slug',
            lessonIds: [],
          }),
        ],
        courses: [],
      },
    });

    JsonFormatAdapter.enrich(context, { bundleVersion: 'v3' });
    const result = JsonFormatAdapter.serialize(context);

    expect(result.fileName).toMatch(/^program-program-slug-\d{8}\.json$/);
  });

  it('сериализует v4 с node-scoped именем файла', () => {
    const context = makeContext({
      entityKind: 'course',
      entityId: 'course-1',
      scope: { kind: 'course', id: 'course-1', title: 'Course' },
      entities: {
        cards: [],
        scenarios: [],
        lessons: [],
        programs: [],
        courses: [
          entity('course-1', 'course', {
            id: 'course-1',
            title: 'Course',
            slug: 'course-zh-a1',
            languagePair: { known: 'ru', learning: 'zh' },
            programIds: [],
          }),
        ],
      },
    });

    JsonFormatAdapter.enrich(context, { bundleVersion: 'v4' });
    const result = JsonFormatAdapter.serialize(context);

    expect(result.fileName).toMatch(/^course-course-zh-a1-\d{8}\.json$/);
  });
});
