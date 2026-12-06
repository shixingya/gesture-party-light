import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { ParticleSystem } from '../src/core/ParticleSystem';
import type { PointCloud } from '../src/types';

function createCloud(positions: number[], colors: number[]): PointCloud {
  return {
    positions: new Float32Array(positions),
    colors: new Float32Array(colors),
    count: positions.length / 3,
  };
}

function morphPositions(system: ParticleSystem): Float32Array {
  const points = system.object3D.children[0] as THREE.Points;
  return points.geometry.getAttribute('position').array as Float32Array;
}

describe('ParticleSystem', () => {
  it('registers its object in the scene and removes it on dispose', () => {
    const scene = new THREE.Scene();
    const system = new ParticleSystem(64, scene);
    expect(scene.children).toContain(system.object3D);
    system.dispose();
    expect(scene.children).not.toContain(system.object3D);
  });

  it('moves the active particles towards their targets', () => {
    const scene = new THREE.Scene();
    const system = new ParticleSystem(64, scene);
    system.setMorphTargets(
      createCloud([4, 0, 0], [1, 1, 1]),
      1
    );
    const before = Array.from(morphPositions(system));

    for (let step = 0; step < 30; step++) {
      system.update(1 / 60, 1, () => 0.5);
    }

    const after = morphPositions(system);
    expect(after[0]).toBeGreaterThan(before[0]);
    // 弹簧模型会围绕目标小幅振荡，只要求距离显著缩小
    expect(Math.abs(after[0] - 4)).toBeLessThan(Math.abs(before[0] - 4) * 0.5);
  });

  it('keeps inactive particles untouched', () => {
    const scene = new THREE.Scene();
    const system = new ParticleSystem(64, scene);
    system.setMorphTargets(createCloud([4, 0, 0], [1, 1, 1]), 1);
    const before = Array.from(morphPositions(system));

    for (let step = 0; step < 10; step++) {
      system.update(1 / 60, 1, () => 0.5);
    }

    const after = morphPositions(system);
    expect(after[3]).toBe(before[3]);
    expect(after[4]).toBe(before[4]);
  });

  it('stores the decoration pool in its own points object', () => {
    const scene = new THREE.Scene();
    const system = new ParticleSystem(64, scene);
    system.setDecoration(
      createCloud([1, 2, 3, 4, 5, 6], [1, 1, 1, 1, 1, 1])
    );
    const decoration = system.object3D.children[1] as THREE.Points;
    const attribute = decoration.geometry.getAttribute('position');
    expect(attribute.count).toBe(2);
    expect(attribute.array[4]).toBe(5);
  });

  it('never allocates more particles than the configured capacity', () => {
    const scene = new THREE.Scene();
    const system = new ParticleSystem(16, scene);
    const positions: number[] = [];
    const colors: number[] = [];
    for (let i = 0; i < 100; i++) {
      positions.push(i, 0, 0);
      colors.push(1, 1, 1);
    }
    system.setMorphTargets(createCloud(positions, colors), 100);
    const attribute = (system.object3D.children[0] as THREE.Points).geometry.getAttribute(
      'position'
    );
    expect(attribute.count).toBe(16);
  });
});
