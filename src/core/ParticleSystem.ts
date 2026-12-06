import * as THREE from 'three';
import type { PointCloud } from '../types';
import {
  DEFAULT_MORPH_PARAMS,
  updateMorphParticles,
  type MorphParams,
} from './physics';
import {
  INNER_GLOW,
  SPARKLE_GAIN,
  TEXT_PARTICLE_SIZE,
} from './renderParams';

const particleVertexShader = `
  attribute float size;
  attribute float alpha;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSize;

  void main() {
    vColor = color;
    vAlpha = alpha;
    vSize = size;

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * (300.0 / -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const particleFragmentShader = `
  uniform float time;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSize;

  void main() {
    vec2 center = gl_PointCoord - vec2(0.5);
    float dist = length(center);

    float alpha = vAlpha * (1.0 - smoothstep(0.0, 0.6, dist));

    // 多频闪烁，模拟星尘的呼吸感
    float twinkle1 = sin(time * 4.0 + vSize * 15.0) * 0.4 + 0.6;
    float twinkle2 = sin(time * 6.5 + vSize * 8.0) * 0.3 + 0.7;
    float twinkle3 = sin(time * 2.0 + vSize * 20.0) * 0.2 + 0.8;
    float combinedTwinkle = (twinkle1 + twinkle2 + twinkle3) / 3.0;

    float isGold = step(0.5, vColor.r + vColor.g - vColor.b);
    vec3 goldenBoost = vec3(1.0, 0.9, 0.6);
    vec3 colorBoost = mix(vColor, vColor * goldenBoost, isGold * 0.6);

    vec3 sparkleColor = colorBoost * (1.0 + combinedTwinkle * ${SPARKLE_GAIN.toFixed(3)});

    float innerGlow = 1.0 - smoothstep(0.0, 0.3, dist);
    sparkleColor += vec3(1.0, 1.0, 1.0) * innerGlow * ${INNER_GLOW.toFixed(3)};

    alpha *= (0.8 + combinedTwinkle * 0.4);

    gl_FragColor = vec4(sparkleColor, alpha);
  }
`;

/** 装饰池的漂移参数：不提供时装饰保持静止 */
export interface DecorationMotion {
  /** 每秒下坠距离 */
  drift: number;
  top: number;
  bottom: number;
}

/**
 * 单个 morph 粒子池（几何池或文字池）。
 *
 * 每个池持有自己的位置、速度、目标与散开目标缓冲，
 * 几何池用加性混合保持星尘的通透感，文字池用普通混合避免笔画叠加烧白。
 */
class ParticlePool {
  readonly points: THREE.Points;
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.ShaderMaterial;

  readonly positions: Float32Array;
  readonly velocities: Float32Array;
  readonly targets: Float32Array;
  readonly explosionTargets: Float32Array;
  readonly colors: Float32Array;
  readonly sizes: Float32Array;
  readonly alphas: Float32Array;

  count = 0;
  bound = false;
  time = 0;

  constructor(
    capacity: number,
    blending: THREE.Blending,
    defaultSize: number
  ) {
    this.positions = new Float32Array(capacity * 3);
    this.velocities = new Float32Array(capacity * 3);
    this.targets = new Float32Array(capacity * 3);
    this.explosionTargets = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 3);
    this.sizes = new Float32Array(capacity);
    this.alphas = new Float32Array(capacity);

    for (let i = 0; i < capacity; i++) {
      const phase = ((i * 2654435761) % 1000) / 1000;
      this.sizes[i] = defaultSize * (0.7 + phase * 0.7);
      this.alphas[i] = 0.6 + phase * 0.4;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.geometry.setAttribute(
      'color',
      new THREE.BufferAttribute(this.colors, 3)
    );
    this.geometry.setAttribute('size', new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute('alpha', new THREE.BufferAttribute(this.alphas, 1));
    this.geometry.setDrawRange(0, 0);

    this.material = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: particleVertexShader,
      fragmentShader: particleFragmentShader,
      blending,
      depthWrite: false,
      transparent: true,
      vertexColors: true,
    });

    this.points = new THREE.Points(this.geometry, this.material);
  }

  /** 绑定聚合态目标；useCloudSizes 为真时采用点云自带的尺寸提示 */
  setTargets(cloud: PointCloud, count: number, useCloudSizes: boolean): void {
    const bound = Math.min(count, this.positions.length / 3, cloud.count);
    for (let i = 0; i < bound; i++) {
      const i3 = i * 3;
      this.targets[i3] = cloud.positions[i3];
      this.targets[i3 + 1] = cloud.positions[i3 + 1];
      this.targets[i3 + 2] = cloud.positions[i3 + 2];
      this.colors[i3] = cloud.colors[i3];
      this.colors[i3 + 1] = cloud.colors[i3 + 1];
      this.colors[i3 + 2] = cloud.colors[i3 + 2];
      if (useCloudSizes && cloud.sizes) {
        this.sizes[i] = cloud.sizes[i];
      }
    }
    this.count = bound;

    if (!this.bound) {
      // 首次绑定：粒子从散开位置出发，等待聚合
      for (let i = 0; i < bound; i++) {
        const i3 = i * 3;
        this.positions[i3] = this.explosionTargets[i3];
        this.positions[i3 + 1] = this.explosionTargets[i3 + 1];
        this.positions[i3 + 2] = this.explosionTargets[i3 + 2];
        this.velocities[i3] = 0;
        this.velocities[i3 + 1] = 0;
        this.velocities[i3 + 2] = 0;
      }
      this.bound = true;
    }

    this.geometry.setDrawRange(0, bound);
    this.geometry.getAttribute('position').needsUpdate = true;
    this.geometry.getAttribute('color').needsUpdate = true;
    this.geometry.getAttribute('size').needsUpdate = true;
  }

  /** 绑定散开态目标 */
  setExplosionTargets(cloud: PointCloud): void {
    const count = Math.min(this.positions.length / 3, cloud.count);
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      this.explosionTargets[i3] = cloud.positions[i3];
      this.explosionTargets[i3 + 1] = cloud.positions[i3 + 1];
      this.explosionTargets[i3 + 2] = cloud.positions[i3 + 2];
    }
  }

  update(
    dt: number,
    morphStrength: number,
    params: MorphParams,
    rand: () => number
  ): void {
    this.time += dt;
    updateMorphParticles(
      this.positions,
      this.velocities,
      this.targets,
      this.explosionTargets,
      this.count,
      morphStrength,
      dt,
      params,
      rand
    );
    this.geometry.getAttribute('position').needsUpdate = true;
    this.material.uniforms.time.value = this.time;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

/**
 * 粒子系统：几何池、文字池与装饰池。
 *
 * 几何池负责灯牌造型（加性混合），文字池负责粒子文字（普通混合），
 * 两者物理上相互独立，各自收敛到自己的目标点阵。
 */
export class ParticleSystem {
  readonly object3D: THREE.Object3D;

  private readonly container: THREE.Object3D;
  private readonly capacity: number;
  private readonly params: MorphParams;

  private readonly morphPool: ParticlePool;
  private readonly textPool: ParticlePool;

  private readonly decorationMaterial: THREE.PointsMaterial;
  private readonly decorationPoints: THREE.Points;
  private decorationGeometry: THREE.BufferGeometry;
  private decorationCount = 0;
  private decorationMotion: DecorationMotion | null = null;

  constructor(
    capacity: number,
    container: THREE.Object3D,
    params: MorphParams = DEFAULT_MORPH_PARAMS
  ) {
    this.capacity = capacity;
    this.container = container;
    this.params = params;

    this.morphPool = new ParticlePool(capacity, THREE.AdditiveBlending, 1);
    this.textPool = new ParticlePool(capacity, THREE.NormalBlending, TEXT_PARTICLE_SIZE);

    this.decorationGeometry = new THREE.BufferGeometry();
    this.decorationMaterial = new THREE.PointsMaterial({
      size: 0.16,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.decorationPoints = new THREE.Points(
      this.decorationGeometry,
      this.decorationMaterial
    );

    this.object3D = new THREE.Group();
    this.object3D.add(this.morphPool.points);
    this.object3D.add(this.decorationPoints);
    this.object3D.add(this.textPool.points);
    container.add(this.object3D);
  }

  /** 绑定灯牌几何目标 */
  setMorphTargets(cloud: PointCloud, morphCount: number): void {
    this.morphPool.setTargets(cloud, morphCount, false);
  }

  /** 绑定粒子文字目标 */
  setTextTargets(cloud: PointCloud): void {
    this.textPool.setTargets(cloud, cloud.count, true);
  }

  /** 绑定几何的散开态目标 */
  setExplosionTargets(cloud: PointCloud): void {
    this.morphPool.setExplosionTargets(cloud);
  }

  /** 绑定文字的散开态目标 */
  setTextExplosionTargets(cloud: PointCloud): void {
    this.textPool.setExplosionTargets(cloud);
  }

  /** 绑定装饰池：独立 Points，不参与 morph */
  setDecoration(cloud: PointCloud, motion?: DecorationMotion): void {
    const count = Math.min(cloud.count, this.capacity);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    positions.set(cloud.positions.subarray(0, count * 3));
    colors.set(cloud.colors.subarray(0, count * 3));

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.decorationGeometry.dispose();
    this.decorationGeometry = geometry;
    this.decorationPoints.geometry = geometry;
    this.decorationCount = count;
    this.decorationMotion = motion ?? null;
  }

  update(dt: number, morphStrength: number, rand: () => number): void {
    this.morphPool.update(dt, morphStrength, this.params, rand);
    this.textPool.update(dt, morphStrength, this.params, rand);

    if (this.decorationMotion && this.decorationCount > 0) {
      const motion = this.decorationMotion;
      const drift = motion.drift * dt;
      const attribute = this.decorationGeometry.getAttribute(
        'position'
      ) as THREE.BufferAttribute;
      const array = attribute.array as Float32Array;
      for (let i = 0; i < this.decorationCount; i++) {
        const i3 = i * 3;
        let y = array[i3 + 1] - drift;
        if (y < motion.bottom) y = motion.top;
        array[i3 + 1] = y;
      }
      attribute.needsUpdate = true;
    }
  }

  dispose(): void {
    this.container.remove(this.object3D);
    this.morphPool.dispose();
    this.textPool.dispose();
    this.decorationGeometry.dispose();
    this.decorationMaterial.dispose();
  }
}