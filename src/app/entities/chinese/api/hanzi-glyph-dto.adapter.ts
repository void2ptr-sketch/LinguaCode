import type { HanziCharacterJson, HanziGlyphDto, HanziGlyphMedianDto, HanziPoint } from '../model';

/** A median point in either the parsed-object or MMH tuple representation. */
type HanziMedianPoint = HanziPoint | readonly [number, number];

/**
 * Normalises a single stroke's medians from the backend representation.
 *
 * @remarks
 * The backend serialises medians as a JSON-encoded string per stroke, while the
 * drawing pipeline expects a nested array. Malformed/empty values degrade to an
 * empty stroke instead of throwing, so one bad stroke cannot break the glyph.
 */
const parseMedianStroke = (stroke: HanziGlyphMedianDto): readonly HanziMedianPoint[] => {
  if (Array.isArray(stroke)) {
    return stroke as readonly HanziMedianPoint[];
  }

  if (typeof stroke !== 'string' || stroke.trim() === '') {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(stroke);
    return Array.isArray(parsed) ? (parsed as readonly HanziMedianPoint[]) : [];
  } catch {
    return [];
  }
};

/**
 * Converts a backend glyph DTO into the {@link HanziCharacterJson} shape used by
 * the drawing/quiz pipeline.
 *
 * @param dto - The glyph DTO returned by `/hanzi/glyph/**`.
 * @returns The MMH-compatible character JSON.
 *
 * @remarks
 * `medians` are normalised from the backend's per-stroke JSON strings into point
 * arrays. `radStrokes` is normalised to `undefined` when the backend returns
 * `null` (or omits it), so {@link buildHanziCharacterModel} keeps its current
 * behaviour.
 */
export const toHanziCharacterJson = (dto: HanziGlyphDto): HanziCharacterJson => {
  const radStrokes = dto.radStrokes ?? undefined;

  return {
    strokes: dto.strokes,
    medians: dto.medians.map(parseMedianStroke),
    ...(radStrokes ? { radStrokes } : {}),
  };
};
