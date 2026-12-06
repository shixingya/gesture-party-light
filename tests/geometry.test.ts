import { describe, it, expect } from 'vitest';
import {
  cloudsFromPoints,
  createRng,
  mergeClouds,
  resamplePoints,
  sampleEllipseRing,
  sampleHeart,
  samplePetal,
} from '../src/shapes/geometry';

describe('createRng', () => {
  it('is reproducible for the same seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 100 }, () => a());
    const seqB = Array.from({ length: 100 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  it('differs across seeds', () => {
    const a = Array.from({ length: 50 }, createRng(42));
    const b = Array.from({ length: 50 }, createRng(43));
    expect(a).not.toEqual(b);
  });

  it('stays within [0, 1)', () => {
    const rand = createRng(7);
    for (let i = 0; i < 500; i++) {
      const value = rand();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('sampleEllipseRing', () => {
  it('returns the requested number of points inside the ellipse bounds', () => {
    const points = sampleEllipseRing(50, 10, 5);
    expect(points).toHaveLength(50);
    for (const p of points) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(10 + 1e-6);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(5 + 1e-6);
    }
  });
});

describe('samplePetal', () => {
  it('produces a petal extending from origin to length along +Y', () => {
    const points = samplePetal(200, 4, 2);
    expect(points).toHaveLength(200);
    const maxY = Math.max(...points.map((p) => p.y));
    const minY = Math.min(...points.map((p) => p.y));
    expect(maxY).toBeGreaterThan(3.6);
    expect(maxY).toBeLessThanOrEqual(4.0001);
    expect(minY).toBeGreaterThanOrEqual(-0.0001);
    expect(Math.max(...points.map((p) => Math.abs(p.x)))).toBeLessThanOrEqual(2.0001);
  });
});

describe('sampleHeart', () => {
  it('is symmetric about the Y axis', () => {
    const points = sampleHeart(64, 3);
    expect(points).toHaveLength(64);
    for (const p of points) {
      const mirrored = points.find((q) => Math.abs(q.x + p.x) < 1e-6 && Math.abs(q.y - p.y) < 1e-6);
      expect(mirrored).toBeDefined();
    }
  });

  it('scales with size', () => {
    const small = sampleHeart(32, 2);
    const large = sampleHeart(32, 6);
    const span = (pts: { y: number }[]) => Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y));
    expect(span(large)).toBeGreaterThan(span(small) * 2.5);
  });
});

describe('resamplePoints', () => {
  it('returns the requested number of evenly spaced points', () => {
    const source = Array.from({ length: 100 }, (_, i) => ({ x: i, y: 0, z: 0 }));
    const result = resamplePoints(source, 10);
    expect(result).toHaveLength(10);
    expect(result[0].x).toBeCloseTo(source[0].x, 5);
    expect(result[9].x).toBeCloseTo(source[99].x, 5);
  });

  it('keeps every point when the source is not longer than the target', () => {
    const source = Array.from({ length: 5 }, (_, i) => ({ x: i, y: 0, z: 0 }));
    expect(resamplePoints(source, 10)).toHaveLength(5);
  });
});

describe('cloudsFromPoints', () => {
  it('produces a color buffer of three floats per point', () => {
    const points = [
      { x: 0, y: 0, z: 0 },
      { x: 1, y: 2, z: 3 },
    ];
    const cloud = cloudsFromPoints(points, '#ff8800', createRng(1));
    expect(cloud.count).toBe(2);
    expect(cloud.positions).toHaveLength(6);
    expect(cloud.colors).toHaveLength(6);
    expect(cloud.positions[4]).toBe(2);
  });
});

describe('mergeClouds', () => {
  it('concatenates point clouds', () => {
    const a = {
      positions: new Float32Array([0, 0, 0, 1, 1, 1]),
      colors: new Float32Array([1, 0, 0, 0, 1, 0]),
      count: 2,
    };
    const b = {
      positions: new Float32Array([2, 2, 2]),
      colors: new Float32Array([0, 0, 1]),
      count: 1,
    };
    const merged = mergeClouds([a, b]);
    expect(merged.count).toBe(3);
    expect(merged.positions).toHaveLength(9);
    expect(merged.colors).toHaveLength(9);
    expect(merged.positions[6]).toBe(2);
  });
});
