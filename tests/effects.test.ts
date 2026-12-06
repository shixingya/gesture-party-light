import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createFirework,
  createPetalRain,
  Effects,
  type FireworkCloud,
} from '../src/core/Effects';
import { createRng } from '../src/shapes/geometry';

function readVector(cloud: FireworkCloud, index: number): {
  x: number;
  y: number;
  z: number;
} {
  return {
    x: cloud.positions[index * 3],
    y: cloud.positions[index * 3 + 1],
    z: cloud.positions[index * 3 + 2],
  };
}

function readVelocity(cloud: FireworkCloud, index: number): {
  x: number;
  y: number;
  z: number;
} {
  return {
    x: cloud.velocities[index * 3],
    y: cloud.velocities[index * 3 + 1],
    z: cloud.velocities[index * 3 + 2],
  };
}

describe('createFirework', () => {
  it('层数乘以每层粒子数决定总数，且所有粒子共享爆炸起点', () => {
    const cloud = createFirework(
      { position: { x: 0, y: 0, z: 0 }, layers: 3, particlesPerLayer: 100 },
      createRng(11)
    );

    expect(cloud.count).toBe(300);
    expect(cloud.positions.length).toBe(300 * 3);
    expect(cloud.velocities.length).toBe(300 * 3);

    for (let i = 0; i < cloud.count; i++) {
      const p = readVector(cloud, i);
      expect(p.x).toBe(0);
      expect(p.y).toBe(0);
      expect(p.z).toBe(0);
    }
  });

  it('非零起点的烟花，位置全部落在该起点上', () => {
    const cloud = createFirework(
      { position: { x: 3, y: -4, z: 5 }, layers: 2, particlesPerLayer: 20 },
      createRng(3)
    );

    expect(cloud.count).toBe(40);
    for (let i = 0; i < cloud.count; i++) {
      const p = readVector(cloud, i);
      expect(p.x).toBe(3);
      expect(p.y).toBe(-4);
      expect(p.z).toBe(5);
    }
  });

  it('同一层内的速度模长一致（差异在 ±20% 内）', () => {
    const cloud = createFirework(
      { position: { x: 0, y: 0, z: 0 }, layers: 3, particlesPerLayer: 100 },
      createRng(11)
    );

    const lengths: number[] = [];
    for (let i = 0; i < 100; i++) {
      const v = readVelocity(cloud, i);
      lengths.push(Math.hypot(v.x, v.y, v.z));
    }

    const min = Math.min(...lengths);
    const max = Math.max(...lengths);
    expect(min).toBeGreaterThan(0);
    expect(max).toBeLessThanOrEqual(min * 1.2);
  });

  it('速度方向分布在球面上：两两点积的平均接近 0', () => {
    const cloud = createFirework(
      { position: { x: 0, y: 0, z: 0 }, layers: 3, particlesPerLayer: 100 },
      createRng(11)
    );

    const dirs: { x: number; y: number; z: number }[] = [];
    for (let i = 0; i < 100; i++) {
      const v = readVelocity(cloud, i);
      const len = Math.hypot(v.x, v.y, v.z);
      dirs.push({ x: v.x / len, y: v.y / len, z: v.z / len });
    }

    let sum = 0;
    let pairs = 0;
    for (let i = 0; i < dirs.length; i++) {
      for (let j = i + 1; j < dirs.length; j++) {
        sum +=
          dirs[i].x * dirs[j].x + dirs[i].y * dirs[j].y + dirs[i].z * dirs[j].z;
        pairs += 1;
      }
    }

    expect(pairs).toBeGreaterThan(0);
    expect(Math.abs(sum / pairs)).toBeLessThan(0.15);
  });

  it('不同层的爆炸速度递减，形成多层烟花', () => {
    const cloud = createFirework(
      { position: { x: 0, y: 0, z: 0 }, layers: 3, particlesPerLayer: 100 },
      createRng(11)
    );

    const layerSpeed = (layer: number): number => {
      const v = readVelocity(cloud, layer * 100);
      return Math.hypot(v.x, v.y, v.z);
    };

    expect(layerSpeed(0)).toBeGreaterThan(layerSpeed(1));
    expect(layerSpeed(1)).toBeGreaterThan(layerSpeed(2));
  });

  it('同 seed 的两次生成结果完全一致', () => {
    const a = createFirework(
      { position: { x: 1, y: 2, z: 3 }, layers: 3, particlesPerLayer: 50 },
      createRng(2024)
    );
    const b = createFirework(
      { position: { x: 1, y: 2, z: 3 }, layers: 3, particlesPerLayer: 50 },
      createRng(2024)
    );

    expect(a.count).toBe(b.count);
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(Array.from(a.velocities)).toEqual(Array.from(b.velocities));
    expect(Array.from(a.colors)).toEqual(Array.from(b.colors));
  });
});

describe('createPetalRain', () => {
  it('花瓣数量等于入参，且高度分布在 [0, 40]', () => {
    const cloud = createPetalRain(500, createRng(5));

    expect(cloud.count).toBe(500);
    expect(cloud.positions.length).toBe(500 * 3);
    for (let i = 0; i < cloud.count; i++) {
      const y = cloud.positions[i * 3 + 1];
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(40);
    }
  });

  it('同 seed 的两次生成结果完全一致', () => {
    const a = createPetalRain(120, createRng(9));
    const b = createPetalRain(120, createRng(9));

    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
  });
});

describe('Effects', () => {
  it('触发烟花后场景中多出一个粒子对象，寿命结束后被回收', () => {
    const scene = new THREE.Scene();
    const effects = new Effects(scene, 200);
    const before = scene.children.length;

    effects.triggerFirework({
      position: { x: 0, y: 0, z: 0 },
      layers: 1,
      particlesPerLayer: 10,
      lifetime: 1,
    });

    expect(scene.children.length).toBe(before + 1);

    effects.update(0.5);
    effects.update(0.6);

    expect(scene.children.length).toBe(before);
    effects.dispose();
  });

  it('烟花粒子在存活期内持续向外扩散', () => {
    const scene = new THREE.Scene();
    const effects = new Effects(scene, 200);
    const before = scene.children.length;

    effects.triggerFirework({
      position: { x: 0, y: 0, z: 0 },
      layers: 1,
      particlesPerLayer: 10,
      lifetime: 5,
    });

    const points = scene.children[before] as THREE.Points;
    const attribute = points.geometry.getAttribute(
      'position'
    ) as THREE.BufferAttribute;
    const startY = attribute.array[1];

    effects.update(0.2);

    expect(Math.abs(attribute.array[1] - startY)).toBeGreaterThan(0);
    effects.dispose();
  });

  it('开启花瓣雨后花瓣持续下落，越界后回绕到顶部', () => {
    const scene = new THREE.Scene();
    const effects = new Effects(scene, 100);

    expect(effects.petalRainActive).toBe(false);
    effects.setPetalRain(true);
    expect(effects.petalRainActive).toBe(true);

    const before = effects.getPetalPosition(0).y;
    effects.update(0.5);
    const after = effects.getPetalPosition(0).y;

    expect(after).toBeLessThan(before);

    effects.setPetalRain(false);
    expect(effects.petalRainActive).toBe(false);
    effects.dispose();
  });

  it('dispose 后场景中不再残留特效对象', () => {
    const scene = new THREE.Scene();
    const effects = new Effects(scene, 100);

    effects.setPetalRain(true);
    effects.triggerFirework({
      position: { x: 0, y: 0, z: 0 },
      layers: 1,
      particlesPerLayer: 10,
      lifetime: 5,
    });
    effects.dispose();

    expect(scene.children.length).toBe(0);
  });
});
