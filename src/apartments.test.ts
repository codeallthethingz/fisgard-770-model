import { describe, expect, it } from 'vitest';
import { apartmentsOn, corridor, squareMetres } from './apartments';
import { area, courtyard, outline, type Rectangle } from './building-dimensions';

const overlap = (a: Rectangle, b: Rectangle) =>
  Math.max(0, Math.min(a.east, b.east) - Math.max(a.west, b.west)) * Math.max(0, Math.min(a.south, b.south) - Math.max(a.north, b.north));
const find = (level: number, name: string) => apartmentsOn(level).find((a) => a.name === name)!;

describe('apartments', () => {
  it.each([2, 3, 4])('level %i has 46 apartments, all inside the walls', (level) => {
    const all = apartmentsOn(level);
    expect(all).toHaveLength(46);
    for (const { parts } of all) for (const p of parts) {
      expect(area(p)).toBeGreaterThan(30);
      expect(p.west).toBeGreaterThanOrEqual(outline.west);
      expect(p.south).toBeLessThanOrEqual(outline.south + 1e-6);
      expect(overlap(p, courtyard)).toBeLessThan(1e-6);
    }
  });

  it.each([2, 3, 4, 5, 6])('no two apartments on level %i overlap', (level) => {
    const parts = apartmentsOn(level).flatMap((a) => a.parts);
    parts.forEach((a, i) => parts.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBeLessThan(1e-6)));
  });

  it('keeps the corridor loop free', () => {
    const { outer, inner } = corridor;
    const sides = [{ ...outer, south: inner.north }, { ...outer, north: inner.south }, { ...outer, east: inner.west }, { ...outer, west: inner.east }];
    for (const { parts } of apartmentsOn(3)) for (const p of parts) for (const side of sides) expect(overlap(p, side)).toBeLessThan(1e-6);
  });

  it('faces the way the listings say', () => {
    expect(find(3, '301').faces).toBe('south and east');
    expect(find(3, '304').faces).toContain('south');
    expect(find(3, '313').faces).toBe('east, courtyard');
    expect(find(4, '416').faces).toContain('west');
    expect(find(3, '327').faces).toBe('south, courtyard');
    expect(find(4, '429').faces).toBe('south, courtyard');
    expect(find(2, '239').faces).toBe('west, courtyard');
  });

  it('gives unit 313 about its measured 546 square feet', () => {
    expect(squareMetres(find(3, '313')) * 10.764).toBeGreaterThan(500);
    expect(squareMetres(find(3, '313')) * 10.764).toBeLessThan(600);
  });
});
