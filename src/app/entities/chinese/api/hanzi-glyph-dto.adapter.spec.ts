import type { HanziGlyphDto } from '../model';
import { toHanziCharacterJson } from './hanzi-glyph-dto.adapter';

const BASE_DTO: HanziGlyphDto = {
  glyph: '人',
  strokes: ['M 475 485 Z'],
  medians: [
    [
      [483, 736],
      [508, 702],
    ],
  ],
};

describe('toHanziCharacterJson', () => {
  it('maps strokes and medians', () => {
    const json = toHanziCharacterJson(BASE_DTO);

    expect(json.strokes).toEqual(['M 475 485 Z']);
    expect(json.medians).toEqual([
      [
        [483, 736],
        [508, 702],
      ],
    ]);
  });

  it('parses medians returned by the backend as JSON strings', () => {
    const json = toHanziCharacterJson({
      ...BASE_DTO,
      medians: ['[[483, 736], [508, 702]]', '[[474, 477], [477, 459]]'],
    });

    expect(json.medians).toEqual([
      [
        [483, 736],
        [508, 702],
      ],
      [
        [474, 477],
        [477, 459],
      ],
    ]);
  });

  it('degrades malformed median strings to empty strokes', () => {
    const json = toHanziCharacterJson({
      ...BASE_DTO,
      medians: ['not-json', ''],
    });

    expect(json.medians).toEqual([[], []]);
  });

  it('normalises null radStrokes to undefined', () => {
    const json = toHanziCharacterJson({ ...BASE_DTO, radStrokes: null });

    expect(json.radStrokes).toBeUndefined();
    expect('radStrokes' in json).toBe(false);
  });

  it('preserves radical stroke indices', () => {
    const json = toHanziCharacterJson({ ...BASE_DTO, radStrokes: [0, 1] });

    expect(json.radStrokes).toEqual([0, 1]);
  });
});
