import { describe, it, expect } from 'vitest';
import { PALETTE, pickNextColor } from '@/lib/utils/palette';

describe('pickNextColor', () => {
  it('returns the first unused palette color, ignoring case and nulls', () => {
    expect(pickNextColor([])).toBe(PALETTE[0].color);
    expect(pickNextColor([PALETTE[0].color.toUpperCase(), null])).toBe(PALETTE[1].color);
  });

  it('cycles once every color is taken', () => {
    const all = PALETTE.map((p) => p.color);
    expect(PALETTE.map((p) => p.color)).toContain(pickNextColor(all));
  });
});
