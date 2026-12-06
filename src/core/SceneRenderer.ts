import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { gsap } from 'gsap';
import type { Vec3 } from '../types';
import { ParticleSystem } from './ParticleSystem';
import { computeBloomSettings } from './renderParams';

export interface Bounds {
  min: Vec3;
  max: Vec3;
}

/** 取景时四周留出的余量 */
const CAMERA_PADDING = 1.15;

/**
 * 视口安全区：右侧被 UI（如控制面板）占用的部分不参与取景。
 */
export interface ViewportSafeArea {
  /** 视口宽度（像素） */
  viewportWidthPx: number;
  /** 右侧被 UI 占用的宽度（像素） */
  safeRightPx: number;
}

/** 一次取景的结果：相机距离与水平偏移 */
export interface CameraFraming {
  /** 相机到场景中心的距离（世界单位） */
  distance: number;
  /** 相机的水平偏移（世界单位，负值表示向左），把灯牌对准可用区中心 */
  offsetX: number;
}

/**
 * 由场景包围盒计算取景：距离与水平偏移。
 *
 * 右侧被面板占用时，灯牌不应该被面板挡住，但也不该为此把相机退到很远
 * （窄屏上会缩成一个小点）。这里的做法是：
 * 1. 按可用区宽度（视口宽度减去面板宽度）略微后退，保证灯牌完整可见；
 * 2. 同时把相机向左偏移，让灯牌落在可用区中心。
 */
export function computeCameraFraming(
  bounds: Bounds,
  fovDeg: number,
  aspect: number,
  safe: ViewportSafeArea = { viewportWidthPx: 0, safeRightPx: 0 }
): CameraFraming {
  const height = Math.abs(bounds.max.y - bounds.min.y);
  const width = Math.abs(bounds.max.x - bounds.min.x);
  const safeAspect = Math.max(aspect, 0.0001);
  const vFov = (fovDeg * Math.PI) / 180;
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * safeAspect);
  const distV = height / 2 / Math.tan(vFov / 2);
  const distH = width / 2 / Math.tan(hFov / 2);
  let distance = Math.max(distV, distH);

  // 右侧被 UI 占用时，可用区变窄：相机按可用区比例后退
  const ratio =
    safe.safeRightPx > 0 && safe.viewportWidthPx > 0
      ? Math.min(0.5, safe.safeRightPx / safe.viewportWidthPx)
      : 0;
  const usable = 1 - ratio;
  if (ratio > 0) {
    const visibleWidth = 2 * Math.tan(hFov / 2) * distance;
    const required = width / usable;
    if (visibleWidth < required) {
      distance = (distance * required) / visibleWidth;
    }
  }

  distance *= CAMERA_PADDING;

  // 灯牌对准可用区中心：视口中心向左偏移半个面板宽度
  const visibleWidth = 2 * Math.tan(hFov / 2) * distance;
  const offsetX = 0 - (ratio * visibleWidth) / 2;

  return { distance, offsetX };
}

/**
 * 由场景包围盒计算相机距离：取垂直与水平方向所需距离的较大者。
 *
 * @param bounds 场景包围盒
 * @param fovDeg 相机垂直视场角（度）
 * @param aspect 视口宽高比
 */
export function computeCameraDistance(
  bounds: Bounds,
  fovDeg: number,
  aspect: number
): number {
  return computeCameraFraming(bounds, fovDeg, aspect).distance;
}

/**
 * 浏览器是否具备 WebGL 能力。
 *
 * jsdom 等无 WebGL 的环境直接返回 false，避免创建渲染器时产生噪声错误。
 */
export function isWebGLAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const hasContext =
    typeof window.WebGLRenderingContext !== 'undefined' ||
    typeof window.WebGL2RenderingContext !== 'undefined';
  if (!hasContext) return false;
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * Three.js 渲染层：场景、相机、辉光后处理与粒子系统。
 *
 * WebGL 不可用时（如 jsdom、无 GPU 的环境）自动降级为 no-op 模式：
 * 场景、相机与粒子对象照常创建，render() 不做任何事，保证测试与降级环境不崩溃。
 */
export class SceneRenderer {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly particles: ParticleSystem;
  readonly lightGroup: THREE.Group;
  /** 是否具备真实渲染能力 */
  readonly available: boolean;
  /** 当前辉光强度（无论是否有 composer 都保留） */
  bloomStrength = 2.2;
  /** 渲染器像素比上限（随质量档位变化） */
  pixelRatioCap = 2;

  private readonly container: HTMLElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;

  constructor(container: HTMLElement, capacity = 12000) {
    this.container = container;
    this.available = false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);
    this.scene.fog = new THREE.FogExp2(0x000000, 0.02);

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
    this.camera.position.set(0, 0, 35);
    this.camera.lookAt(0, 0, 0);

    this.lightGroup = new THREE.Group();
    this.scene.add(this.lightGroup);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.3);
    this.scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.5);
    directionalLight.position.set(5, 10, 5);
    this.scene.add(directionalLight);

    // 粒子挂在灯牌组下：旋转与平移作用于该组，粒子才能跟着转
    this.particles = new ParticleSystem(capacity, this.lightGroup);

    try {
      if (!isWebGLAvailable()) throw new Error('WebGL unavailable');
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.pixelRatioCap));
      renderer.setClearColor(0x000000);
      container.appendChild(renderer.domElement);
      this.renderer = renderer;

      const composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = computeBloomSettings(this.bloomStrength);
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(1, 1),
        bloom.strength,
        bloom.radius,
        bloom.threshold
      );
      composer.addPass(bloomPass);
      this.composer = composer;
      this.bloomPass = bloomPass;
      this.available = true;
    } catch {
      // WebGL 不可用：保留无渲染的降级模式
      this.renderer = null;
      this.composer = null;
      this.bloomPass = null;
    }

    this.resize();
  }

  /** 根据场景包围盒自动取景 */
  setCameraForBounds(bounds: Bounds, animate: boolean): void {
    const distance = computeCameraDistance(bounds, this.camera.fov, this.camera.aspect);
    const centerY = (bounds.min.y + bounds.max.y) / 2;

    if (!animate) {
      this.camera.position.set(0, centerY, distance);
      this.camera.lookAt(0, centerY, 0);
      return;
    }

    const proxy = { y: this.camera.position.y };
    gsap.to(this.camera.position, {
      z: distance,
      duration: 0.8,
      ease: 'power2.out',
    });
    gsap.to(proxy, {
      y: centerY,
      duration: 0.8,
      ease: 'power2.out',
      onUpdate: () => {
        this.camera.position.y = proxy.y;
        this.camera.lookAt(0, centerY, 0);
      },
    });
  }

  /** 设置渲染器像素比上限（质量档位变化时调用） */
  setPixelRatioCap(cap: number): void {
    this.pixelRatioCap = cap;
    const ratio = Math.min(window.devicePixelRatio || 1, cap);
    this.renderer?.setPixelRatio(ratio);
    // 后处理链有自己的像素比，不同步的话辉光会按旧分辨率计算
    this.composer?.setPixelRatio(ratio);
  }

  setBloomStrength(value: number): void {
    this.bloomStrength = value;
    if (this.bloomPass) {
      const bloom = computeBloomSettings(value);
      this.bloomPass.strength = bloom.strength;
      this.bloomPass.radius = bloom.radius;
      this.bloomPass.threshold = bloom.threshold;
    }
  }

  resize(): void {
    const width = this.container.clientWidth || window.innerWidth || 1;
    const height = this.container.clientHeight || window.innerHeight || 1;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const ratio = Math.min(window.devicePixelRatio || 1, this.pixelRatioCap);
    this.renderer?.setPixelRatio(ratio);
    this.renderer?.setSize(width, height);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(width, height);
    this.bloomPass?.setSize(width, height);
  }

  render(): void {
    if (!this.composer) return;
    this.composer.render();
  }

  dispose(): void {
    this.particles.dispose();
    this.composer?.dispose();
    this.bloomPass?.dispose();
    this.renderer?.dispose();
    if (this.renderer?.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}