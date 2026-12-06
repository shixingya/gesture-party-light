import { describe, it, expect } from 'vitest';
import {
  buildExplosionCloud,
  buildExplosionClouds,
  mergeMorphClouds,
  splitMorphBudget,
} from '../src/core/SceneBuilder';
import { createRng } from '../src/shapes/geometry';
import type { PointCloud } from '../src/types';

function cloudOf(count: number, offset = 0): PointCloud {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = i + offset;
    positions[i * 3 + 1] = i + offset;
    positions[i * 3 + 2] = 0;
    colors[i * 3] = 1;
    colors[i * 3 + 1] = 0.5;
    colors[i * 3 + 2] = 0.25;
  }
  return { positions, colors, count };
}

describe('splitMorphBudget', () => {
  it('splits the morph budget into geometry and text without losing points', () => {
    const budget = splitMorphBudget(9900);
    expect(budget.geometry + budget.title + budget.subtitle).toBe(9900);
  });

  it('gives geometry 45% and the text 55%', () => {
    const budget = splitMorphBudget(10000);
    expect(budget.geometry).toBe(4500);
    expect(budget.title + budget.subtitle).toBe(5500);
  });

  it('gives the title 75% of the text budget', () => {
    const budget = splitMorphBudget(10000);
    expect(budget.title).toBe(Math.floor(5500 * 0.75));
    expect(budget.subtitle).toBe(5500 - budget.title);
  });

  it('never returns a negative budget', () => {
    const budget = splitMorphBudget(0);
    expect(budget.geometry).toBe(0);
    expect(budget.title).toBe(0);
    expect(budget.subtitle).toBe(0);
  });
});

describe('mergeMorphClouds', () => {
  it('concatenates the parts in order', () => {
    const merged = mergeMorphClouds([
      { cloud: cloudOf(2) },
      { cloud: cloudOf(3, 100) },
    ]);

    expect(merged.count).toBe(5);
    expect(merged.positions[0]).toBe(0);
    expect(merged.positions[6]).toBe(100);
    expect(merged.colors[3]).toBe(1);
  });

  it('applies the offset of every part', () => {
    const merged = mergeMorphClouds([
      { cloud: cloudOf(1) },
      { cloud: cloudOf(1), offset: { x: 10, y: -5, z: 2 } },
    ]);

    expect(merged.positions[3]).toBe(10);
    expect(merged.positions[4]).toBe(-5);
    expect(merged.positions[5]).toBe(2);
  });

  it('keeps the geometry in front of the text', () => {
    const merged = mergeMorphClouds([
      { cloud: cloudOf(1) },
      { cloud: cloudOf(1), offset: { x: 10, y: 0, z: 0 } },
    ]);

    expect(merged.positions[0]).toBe(0);
    expect(merged.positions[3]).toBe(10);
  });

  it('returns an empty cloud for no parts', () => {
    const merged = mergeMorphClouds([]);
    expect(merged.count).toBe(0);
    expect(merged.positions).toHaveLength(0);
  });
});

describe('buildExplosionClouds', () => {
  it('文字的散开目标与几何点数无关，切换场景时不会乱窜', () => {
    const small = buildExplosionClouds(cloudOf(10), cloudOf(20));
    const large = buildExplosionClouds(cloudOf(500), cloudOf(20));

    expect(Array.from(small.text.positions.slice(0, 6))).toEqual(
      Array.from(large.text.positions.slice(0, 6))
    );
  });

  it('几何与文字各自生成完整数量的散开点', () => {
    const result = buildExplosionClouds(cloudOf(30), cloudOf(40));
    expect(result.geometry.count).toBe(30);
    expect(result.text.count).toBe(40);
  });
});

describe('buildExplosionCloud', () => {
  it('keeps the same number of particles', () => {
    const explosion = buildExplosionCloud(cloudOf(100), createRng(7), 60);
    expect(explosion.count).toBe(100);
  });

  it('spreads the particles on a shell around the origin', () => {
    const explosion = buildExplosionCloud(cloudOf(200), createRng(7), 60);
    for (let i = 0; i < explosion.count; i++) {
      const x = explosion.positions[i * 3];
      const y = explosion.positions[i * 3 + 1];
      const z = explosion.positions[i * 3 + 2];
      const radius = Math.hypot(x, y, z);
      expect(Math.abs(radius - 60)).toBeLessThan(60 * 0.2);
    }
  });

  it('is deterministic for the same seed', () => {
    const source = cloudOf(50);
    const first = buildExplosionCloud(source, createRng(11), 60);
    const second = buildExplosionCloud(source, createRng(11), 60);
    expect(Array.from(first.positions)).toEqual(Array.from(second.positions));
  });

  it('keeps the colors of the source cloud', () => {
    const explosion = buildExplosionCloud(cloudOf(10), createRng(3), 60);
    expect(explosion.colors[0]).toBe(1);
    expect(explosion.colors[1]).toBe(0.5);
  });
});