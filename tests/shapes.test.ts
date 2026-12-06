import { describe, it, expect } from 'vitest';
import { SCENES, getScene } from '../src/shapes/registry';
import { PALETTES } from '../src/themes/palettes';

const BUILD_CONTEXT = {
  seed: 7,
  geometryBudget: 5400,
} as const;

describe('SCENES', () => {
  it('provides one provider per scene id', () => {
    expect(SCENES.map((scene) => scene.id).sort()).toEqual([
      'melody',
      'twelveGods',
      'wedding',
    ]);
  });

  it('resolves a scene by id', () => {
    expect(getScene('wedding').id).toBe('wedding');
    expect(getScene('twelveGods').label.length).toBeGreaterThan(0);
  });
});

describe.each(SCENES)('ShapeProvider $id', (provider) => {
  it('respects the geometry budget', () => {
    const cloud = provider.buildGeometry({
      ...BUILD_CONTEXT,
      palette: provider.palette,
    });
    expect(cloud.count).toBeLessThanOrEqual(BUILD_CONTEXT.geometryBudget);
    expect(cloud.count).toBeGreaterThan(1000);
    expect(cloud.positions).toHaveLength(cloud.count * 3);
    expect(cloud.colors).toHaveLength(cloud.count * 3);
  });

  it('produces a stable point order for the same seed', () => {
    const first = provider.buildGeometry({
      ...BUILD_CONTEXT,
      palette: provider.palette,
    });
    const second = provider.buildGeometry({
      ...BUILD_CONTEXT,
      palette: provider.palette,
    });
    expect(Array.from(first.positions)).toEqual(Array.from(second.positions));
  });

  it('produces a different layout for a different seed', () => {
    const first = provider.buildGeometry({
      ...BUILD_CONTEXT,
      palette: provider.palette,
    });
    const second = provider.buildGeometry({
      ...BUILD_CONTEXT,
      seed: 99,
      palette: provider.palette,
    });
    expect(Array.from(first.positions)).not.toEqual(Array.from(second.positions));
  });

  it('declares finite, ordered bounds', () => {
    const { min, max } = provider.bounds;
    for (const value of [min.x, min.y, min.z, max.x, max.y, max.z]) {
      expect(Number.isFinite(value)).toBe(true);
    }
    expect(min.x).toBeLessThan(max.x);
    expect(min.y).toBeLessThan(max.y);
    expect(min.z).toBeLessThan(max.z);
  });

  it('declares a usable text anchor', () => {
    expect(provider.textAnchor.maxWidth).toBeGreaterThan(0);
    expect(Number.isFinite(provider.textAnchor.position.x)).toBe(true);
    expect(Number.isFinite(provider.textAnchor.position.y)).toBe(true);
    expect(Number.isFinite(provider.textAnchor.position.z)).toBe(true);
    expect(provider.textAnchor.titleScale).toBeGreaterThan(0);
  });

  it('keeps the decoration pool within its cap', () => {
    const cloud = provider.buildDecoration({
      ...BUILD_CONTEXT,
      palette: provider.palette,
    });
    expect(cloud.count).toBeGreaterThanOrEqual(0);
    expect(cloud.count).toBeGreaterThan(100);
    expect(cloud.count).toBeLessThanOrEqual(2400);
    expect(cloud.positions).toHaveLength(cloud.count * 3);
  });
});

describe('palettes', () => {
  it('gives the twelve gods scene twelve month colours', () => {
    const palette = PALETTES.find((item) => item.id === 'twelveGods');
    expect(palette).toBeDefined();
    expect(palette?.particle).toHaveLength(12);
  });

  it('keeps every palette colour as a hex string', () => {
    for (const palette of PALETTES) {
      for (const color of palette.particle) {
        expect(color).toMatch(/^#[0-9A-Fa-f]{6}$/);
      }
    }
  });
});

describe('default copy', () => {
  it('uses both names in the wedding title', () => {
    expect(getScene('wedding').defaultCopy.title).toContain('{name1}');
    expect(getScene('wedding').defaultCopy.title).toContain('{name2}');
  });

  it('uses the first name in the other two scenes', () => {
    expect(getScene('twelveGods').defaultCopy.title).toContain('{name1}');
    expect(getScene('melody').defaultCopy.title).toContain('{name1}');
  });
});
