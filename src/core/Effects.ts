import * as THREE from 'three';
import type { PointCloud, Vec3 } from '../types';
import { createRng, hexToRgb } from '../shapes/geometry';

export interface FireworkOptions {
  position: Vec3;
  /** 爆炸层数，默认 3 */
  layers?: number;
  /** 每层粒子数，不传时按层递减（200 / 150 / 100） */
  particlesPerLayer?: number;
  /** 存活秒数，默认 3 */
  lifetime?: number;
}

/** 烟花点阵：在点阵基础上额外携带初速度 */
export interface FireworkCloud extends PointCloud {
  velocities: Float32Array;
}

/** 各层默认粒子数与初速度系数（沿用基线项目的多层爆炸） */
const DEFAULT_LAYER_COUNTS = [200, 150, 100];
const DEFAULT_LAYER_SPEEDS = [0.8, 0.5, 0.3];
/** 层与层的颜色渐变：暖黄 → 粉 → 蓝 */
const LAYER_COLORS = ['#ffe9a8', '#ff9ec7', '#9ad8ff'];
/** 速度系数换算为世界单位 */
const SPEED_SCALE = 12;
const DEFAULT_LIFETIME = 3;

const PETAL_TOP = 40;
const PETAL_BOTTOM = -26;
const PETAL_FALL_SPEED = 3;
const PETAL_X_RANGE = 30;
const PETAL_Z_RANGE = 18;

const FIREWORK_DRAG = 0.985;
const FIREWORK_GRAVITY = 2.4;

/**
 * 生成一次多层爆炸的烟花点阵。
 *
 * 所有粒子共享同一个爆炸起点，速度方向在球面上均匀分布，
 * 同一层的速度模长一致、不同层依次递减，形成层层绽放的效果。
 */
export function createFirework(
  opts: FireworkOptions,
  rng: () => number
): FireworkCloud {
  const layers = Math.max(1, Math.floor(opts.layers ?? 3));
  const counts: number[] = [];
  let total = 0;

  for (let layer = 0; layer < layers; layer++) {
    const count =
      opts.particlesPerLayer ??
      DEFAULT_LAYER_COUNTS[Math.min(layer, DEFAULT_LAYER_COUNTS.length - 1)];
    counts.push(count);
    total += count;
  }

  const positions = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const velocities = new Float32Array(total * 3);

  let index = 0;
  for (let layer = 0; layer < layers; layer++) {
    const count = counts[layer];
    const speed =
      DEFAULT_LAYER_SPEEDS[Math.min(layer, DEFAULT_LAYER_SPEEDS.length - 1)] *
      SPEED_SCALE;
    const [r, g, b] = hexToRgb(
      LAYER_COLORS[Math.min(layer, LAYER_COLORS.length - 1)]
    );

    for (let i = 0; i < count; i++) {
      const i3 = index * 3;
      positions[i3] = opts.position.x;
      positions[i3 + 1] = opts.position.y;
      positions[i3 + 2] = opts.position.z;

      // 球面均匀采样：极角均匀、余弦均匀
      const theta = rng() * Math.PI * 2;
      const cosPhi = rng() * 2 - 1;
      const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
      velocities[i3] = Math.cos(theta) * sinPhi * speed;
      velocities[i3 + 1] = Math.sin(theta) * sinPhi * speed;
      velocities[i3 + 2] = cosPhi * speed;

      const shade = 0.75 + (i / Math.max(1, count - 1)) * 0.5;
      colors[i3] = Math.min(1, r * shade);
      colors[i3 + 1] = Math.min(1, g * shade);
      colors[i3 + 2] = Math.min(1, b * shade);

      index++;
    }
  }

  return { positions, colors, count: total, velocities };
}

/** 生成飘落的花瓣点阵，高度分布在 [0, 40] */
export function createPetalRain(count: number, rng: () => number): PointCloud {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const [r, g, b] = hexToRgb('#ffd7e6');

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    positions[i3] = (rng() * 2 - 1) * PETAL_X_RANGE;
    positions[i3 + 1] = 5 + rng() * (PETAL_TOP - 5);
    positions[i3 + 2] = (rng() * 2 - 1) * PETAL_Z_RANGE;

    const shade = 0.8 + rng() * 0.35;
    colors[i3] = Math.min(1, r * shade);
    colors[i3 + 1] = Math.min(1, g * shade);
    colors[i3 + 2] = Math.min(1, b * shade);
  }

  return { positions, colors, count };
}

interface ActiveFirework {
  points: THREE.Points;
  geometry: THREE.BufferGeometry;
  material: THREE.PointsMaterial;
  positions: Float32Array;
  velocities: Float32Array;
  count: number;
  age: number;
  lifetime: number;
}

/**
 * 场景特效：烟花与花瓣雨。
 *
 * 烟花每次触发生成一个独立 Points，寿命结束后回收几何与材质；
 * 花瓣雨是常驻 Points，开关控制可见性。
 */
export class Effects {
  /** 花瓣雨是否开启 */
  petalRainActive = false;

  private readonly scene: THREE.Scene;
  private readonly capacity: number;
  private readonly petalPositions: Float32Array;
  private readonly petalGeometry: THREE.BufferGeometry;
  private readonly petalMaterial: THREE.PointsMaterial;
  private readonly petalPoints: THREE.Points;
  private readonly active: ActiveFirework[] = [];
  private triggerCount = 0;
  private time = 0;

  constructor(scene: THREE.Scene, cap: number) {
    this.scene = scene;
    this.capacity = Math.max(0, Math.floor(cap));

    const petals = createPetalRain(this.capacity, createRng(2024));
    this.petalPositions = new Float32Array(petals.positions);

    this.petalGeometry = new THREE.BufferGeometry();
    this.petalGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(this.petalPositions, 3).setUsage(
        THREE.DynamicDrawUsage
      )
    );
    this.petalGeometry.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(petals.colors), 3)
    );

    this.petalMaterial = new THREE.PointsMaterial({
      size: 0.32,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.petalPoints = new THREE.Points(
      this.petalGeometry,
      this.petalMaterial
    );
    this.petalPoints.visible = false;
    scene.add(this.petalPoints);
  }

  /** 触发一次烟花爆炸 */
  triggerFirework(opts: FireworkOptions): void {
    const cloud = createFirework(opts, createRng(20260101 + this.triggerCount));
    this.triggerCount += 1;

    const positions = new Float32Array(cloud.positions);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage)
    );
    geometry.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(cloud.colors), 3)
    );
    geometry.setDrawRange(0, cloud.count);

    const material = new THREE.PointsMaterial({
      size: 0.55,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geometry, material);
    this.scene.add(points);

    this.active.push({
      points,
      geometry,
      material,
      positions,
      velocities: new Float32Array(cloud.velocities),
      count: cloud.count,
      age: 0,
      lifetime: opts.lifetime ?? DEFAULT_LIFETIME,
    });
  }

  /** 开关花瓣雨 */
  setPetalRain(on: boolean): void {
    this.petalRainActive = on;
    this.petalPoints.visible = on;
  }

  /** 读取某片花瓣的当前位置（供测试与调试使用） */
  getPetalPosition(index: number): Vec3 {
    const i3 = Math.max(0, index) * 3;
    return {
      x: this.petalPositions[i3],
      y: this.petalPositions[i3 + 1],
      z: this.petalPositions[i3 + 2],
    };
  }

  update(dt: number): void {
    this.time += dt;

    for (let i = this.active.length - 1; i >= 0; i--) {
      const firework = this.active[i];
      firework.age += dt;

      for (let p = 0; p < firework.count; p++) {
        const p3 = p * 3;
        firework.velocities[p3] *= FIREWORK_DRAG;
        firework.velocities[p3 + 1] =
          firework.velocities[p3 + 1] * FIREWORK_DRAG - FIREWORK_GRAVITY * dt;
        firework.velocities[p3 + 2] *= FIREWORK_DRAG;

        firework.positions[p3] += firework.velocities[p3] * dt;
        firework.positions[p3 + 1] += firework.velocities[p3 + 1] * dt;
        firework.positions[p3 + 2] += firework.velocities[p3 + 2] * dt;
      }

      const attribute = firework.geometry.getAttribute(
        'position'
      ) as THREE.BufferAttribute;
      attribute.needsUpdate = true;
      firework.material.opacity = Math.max(
        0,
        1 - firework.age / Math.max(0.001, firework.lifetime)
      );

      if (firework.age >= firework.lifetime) {
        this.scene.remove(firework.points);
        firework.geometry.dispose();
        firework.material.dispose();
        this.active.splice(i, 1);
      }
    }

    if (this.petalRainActive) {
      const fall = PETAL_FALL_SPEED * dt;
      for (let i = 0; i < this.capacity; i++) {
        const i3 = i * 3;
        this.petalPositions[i3 + 1] -= fall;
        if (this.petalPositions[i3 + 1] < PETAL_BOTTOM) {
          this.petalPositions[i3 + 1] = PETAL_TOP;
        }
        this.petalPositions[i3] += Math.sin(this.time + i) * 0.02 * dt;
      }
      const attribute = this.petalGeometry.getAttribute(
        'position'
      ) as THREE.BufferAttribute;
      attribute.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const firework of this.active) {
      this.scene.remove(firework.points);
      firework.geometry.dispose();
      firework.material.dispose();
    }
    this.active.length = 0;

    this.scene.remove(this.petalPoints);
    this.petalGeometry.dispose();
    this.petalMaterial.dispose();
  }
}