import { describe, it, expect } from 'vitest';
import {
  computeCameraDistance,
  computeCameraFraming,
  isWebGLAvailable,
  SceneRenderer,
} from '../src/core/SceneRenderer';

interface TestBounds {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
}

function makeBounds(
  minY: number,
  maxY: number,
  minX = -10,
  maxX = 10
): TestBounds {
  return {
    min: { x: minX, y: minY, z: -1 },
    max: { x: maxX, y: maxY, z: 1 },
  };
}

function makeContainer(): HTMLElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  return container;
}

describe('computeCameraDistance', () => {
  it('returns a positive distance', () => {
    expect(computeCameraDistance(makeBounds(-10, 10), 60, 16 / 9)).toBeGreaterThan(0);
  });

  it('pulls the camera farther back for taller bounds', () => {
    const near = computeCameraDistance(makeBounds(-10, 10), 60, 16 / 9);
    const far = computeCameraDistance(makeBounds(-20, 20), 60, 16 / 9);
    expect(far).toBeGreaterThan(near);
  });

  it('pulls the camera farther back for wider bounds', () => {
    const narrow = computeCameraDistance(makeBounds(-10, 10, -5, 5), 60, 16 / 9);
    const wide = computeCameraDistance(makeBounds(-10, 10, -20, 20), 60, 16 / 9);
    expect(wide).toBeGreaterThan(narrow);
  });

  it('gets closer when the viewport is wider', () => {
    const portrait = computeCameraDistance(makeBounds(-10, 10, -20, 20), 60, 0.5);
    const landscape = computeCameraDistance(makeBounds(-10, 10, -20, 20), 60, 2);
    expect(landscape).toBeLessThan(portrait);
  });
});

describe('computeCameraFraming', () => {
  const bounds = makeBounds(-10, 10, -10, 10);

  it('没有面板占用时不做水平偏移', () => {
    const framing = computeCameraFraming(bounds, 60, 16 / 9, {
      viewportWidthPx: 1600,
      safeRightPx: 0,
    });

    expect(framing.offsetX).toBe(0);
  });

  it('右侧被面板占用时相机向左偏移，把灯牌对准可用区中心', () => {
    const framing = computeCameraFraming(bounds, 60, 16 / 9, {
      viewportWidthPx: 1600,
      safeRightPx: 288,
    });

    expect(framing.offsetX).toBeLessThan(0);
  });

  it('面板越宽，偏移越多', () => {
    const narrow = computeCameraFraming(bounds, 60, 16 / 9, {
      viewportWidthPx: 1600,
      safeRightPx: 288,
    });
    const wide = computeCameraFraming(bounds, 60, 16 / 9, {
      viewportWidthPx: 1600,
      safeRightPx: 500,
    });

    expect(Math.abs(wide.offsetX)).toBeGreaterThan(Math.abs(narrow.offsetX));
  });

  it('窄屏时不会把灯牌缩得过小（相机最多后退一倍）', () => {
    const full = computeCameraFraming(bounds, 60, 1, {
      viewportWidthPx: 400,
      safeRightPx: 0,
    });
    const narrow = computeCameraFraming(bounds, 60, 1, {
      viewportWidthPx: 400,
      safeRightPx: 288,
    });

    expect(narrow.distance).toBeLessThan(full.distance * 2.01);
  });

  it('灯牌始终完整落在可用区内', () => {
    const viewportWidthPx = 1200;
    const safeRightPx = 300;
    const framing = computeCameraFraming(bounds, 60, 16 / 9, {
      viewportWidthPx,
      safeRightPx,
    });

    // 视口在当前取景下的世界宽度
    const vFov = (60 * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * (16 / 9));
    const visibleWidth = 2 * Math.tan(hFov / 2) * framing.distance;
    // 可用区（去掉面板后）的世界宽度
    const usableWidth = visibleWidth * (1 - safeRightPx / viewportWidthPx);

    expect(usableWidth / 2).toBeGreaterThan(10);
  });
});

describe('SceneRenderer', () => {
  it('detects that WebGL is unavailable in this environment', () => {
    expect(isWebGLAvailable()).toBe(false);
  });

  it('constructs without throwing when WebGL is unavailable', () => {
    const renderer = new SceneRenderer(makeContainer());
    expect(renderer.available).toBe(false);
  });

  it('renders, resizes and disposes without throwing when WebGL is unavailable', () => {
    const renderer = new SceneRenderer(makeContainer());
    expect(() => renderer.render()).not.toThrow();
    expect(() => renderer.resize()).not.toThrow();
    expect(() => renderer.setBloomStrength(2)).not.toThrow();
    expect(() => renderer.dispose()).not.toThrow();
  });

  it('places the camera according to the bounds', () => {
    const renderer = new SceneRenderer(makeContainer());
    const small = makeBounds(-10, 10);
    const large = makeBounds(-20, 20);

    renderer.setCameraForBounds(small, false);
    const smallDistance = renderer.camera.position.z;
    expect(smallDistance).toBeCloseTo(
      computeCameraDistance(small, 60, renderer.camera.aspect),
      5
    );

    renderer.setCameraForBounds(large, false);
    expect(renderer.camera.position.z).toBeGreaterThan(smallDistance);
    renderer.dispose();
  });

  it('keeps the bloom strength even when there is no composer', () => {
    const renderer = new SceneRenderer(makeContainer());
    renderer.setBloomStrength(2);
    expect(renderer.bloomStrength).toBe(2);
    renderer.dispose();
  });

  it('updates the pixel ratio cap without throwing', () => {
    const renderer = new SceneRenderer(makeContainer());
    renderer.setPixelRatioCap(1);
    expect(renderer.pixelRatioCap).toBe(1);
    renderer.dispose();
  });

  it('exposes a scene, a camera and a light group', () => {
    const renderer = new SceneRenderer(makeContainer());
    expect(renderer.scene).toBeTruthy();
    expect(renderer.camera).toBeTruthy();
    expect(renderer.lightGroup).toBeTruthy();
    expect(renderer.particles).toBeTruthy();
    renderer.dispose();
  });
});
