import * as THREE from 'three';
import type { PointCloud } from '../types';
import {
  DEFAULT_MORPH_PARAMS,
  updateMorphParticles,
  type MorphParams,
} from './physics';
import { INNER_GLOW, SPARKLE_GAIN } from './renderParams';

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

export class ParticleSystem {
  readonly object3D: THREE.Object3D;

  private readonly scene: THREE.Scene;
  private readonly capacity: number;
  private readonly params: MorphParams;

  private readonly positions: Float32Array;
  private readonly velocities: Float32Array;
  private readonly targets: Float32Array;
  private readonly explosionTargets: Float32Array;
  private readonly colors: Float32Array;
  private readonly sizes: Float32Array;
  private readonly alphas: Float32Array;

  private readonly morphGeometry: THREE.BufferGeometry;
  private readonly morphMaterial: THREE.ShaderMaterial;
  private readonly morphPoints: THREE.Points;

  private readonly decorationMaterial: THREE.PointsMaterial;
  private readonly decorationPoints: THREE.Points;
  private decorationGeometry: THREE.BufferGeometry;
  private decorationCount = 0;
  private decorationMotion: DecorationMotion | null = null;

  private morphCount = 0;
  private time = 0;
  private bound = false;

  constructor(
    capacity: number,
    scene: THREE.Scene,
    params: MorphParams = DEFAULT_MORPH_PARAMS
  ) {
    this.capacity = capacity;
    this.scene = scene;
    this.params = params;

    this.positions = new Float32Array(capacity * 3);
    this.velocities = new Float32Array(capacity * 3);
    this.targets = new Float32Array(capacity * 3);
    this.explosionTargets = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 3);
    this.sizes = new Float32Array(capacity);
    this.alphas = new Float32Array(capacity);

    // 尺寸与透明度按索引确定，保证每次重建的点序与外观一致
    for (let i = 0; i < capacity; i++) {
      const phase = ((i * 2654435761) % 1000) / 1000;
      this.sizes[i] = 0.7 + phase * 0.7;
      this.alphas[i] = 0.6 + phase * 0.4;
    }

    this.morphGeometry = new THREE.BufferGeometry();
    this.morphGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.morphGeometry.setAttribute(
      'color',
      new THREE.BufferAttribute(this.colors, 3)
    );
    this.morphGeometry.setAttribute('size', new THREE.BufferAttribute(this.sizes, 1));
    this.morphGeometry.setAttribute('alpha', new THREE.BufferAttribute(this.alphas, 1));
    this.morphGeometry.setDrawRange(0, 0);

    this.morphMaterial = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: particleVertexShader,
      fragmentShader: particleFragmentShader,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      vertexColors: true,
    });

    this.morphPoints = new THREE.Points(this.morphGeometry, this.morphMaterial);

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
    this.object3D.add(this.morphPoints);
    this.object3D.add(this.decorationPoints);
    scene.add(this.object3D);
  }

  /** 绑定几何目标：只写入前 morphCount 个点，其余保持不变 */
  setMorphTargets(cloud: PointCloud, morphCount: number): void {
    const count = Math.min(morphCount, this.capacity, cloud.count);
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      this.targets[i3] = cloud.positions[i3];
      this.targets[i3 + 1] = cloud.positions[i3 + 1];
      this.targets[i3 + 2] = cloud.positions[i3 + 2];
      this.colors[i3] = cloud.colors[i3];
      this.colors[i3 + 1] = cloud.colors[i3 + 1];
      this.colors[i3 + 2] = cloud.colors[i3 + 2];
    }
    this.morphCount = count;

    if (!this.bound) {
      // 首次绑定：粒子从散开位置出发，等待聚合
      for (let i = 0; i < count; i++) {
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

    this.morphGeometry.setDrawRange(0, count);
    this.morphGeometry.getAttribute('position').needsUpdate = true;
    this.morphGeometry.getAttribute('color').needsUpdate = true;
  }

  /** 绑定散开态目标 */
  setExplosionTargets(cloud: PointCloud): void {
    const count = Math.min(this.capacity, cloud.count);
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      this.explosionTargets[i3] = cloud.positions[i3];
      this.explosionTargets[i3 + 1] = cloud.positions[i3 + 1];
      this.explosionTargets[i3 + 2] = cloud.positions[i3 + 2];
    }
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
    this.time += dt;
    updateMorphParticles(
      this.positions,
      this.velocities,
      this.targets,
      this.explosionTargets,
      this.morphCount,
      morphStrength,
      dt,
      this.params,
      rand
    );
    this.morphGeometry.getAttribute('position').needsUpdate = true;
    this.morphMaterial.uniforms.time.value = this.time;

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
    this.scene.remove(this.object3D);
    this.morphGeometry.dispose();
    this.morphMaterial.dispose();
    this.decorationGeometry.dispose();
    this.decorationMaterial.dispose();
  }
}
