import { describe, it, expect } from 'vitest';
import { SceneRenderer, computeCameraFraming } from '../src/core/SceneRenderer';

function makeContainer(): HTMLElement {
  const element = document.createElement('div');
  document.body.appendChild(element);
  return element;
}

describe('场景图结构', () => {
  it('粒子挂在灯牌组下，旋转才能作用到粒子', () => {
    const renderer = new SceneRenderer(makeContainer(), 64);

    expect(renderer.lightGroup.children.length).toBeGreaterThan(0);
    expect(renderer.particles.object3D.parent).toBe(renderer.lightGroup);
    renderer.dispose();
  });

  it('旋转灯牌组时粒子的世界矩阵随之改变', () => {
    const renderer = new SceneRenderer(makeContainer(), 64);
    renderer.particles.update(1 / 60, 1, () => 0.5);

    const before = renderer.particles.object3D.matrixWorld.elements.slice();
    renderer.lightGroup.rotation.y = Math.PI / 2;
    renderer.lightGroup.updateMatrixWorld(true);
    renderer.particles.object3D.updateMatrixWorld(true);
    const after = renderer.particles.object3D.matrixWorld.elements.slice();

    expect(after.some((value, index) => Math.abs(value - before[index]) > 1e-6)).toBe(
      true
    );
    renderer.dispose();
  });
});

describe('像素比上限', () => {
  it('像素比上限可设置并生效', () => {
    const renderer = new SceneRenderer(makeContainer(), 64);

    renderer.setPixelRatioCap(1.25);
    expect(renderer.pixelRatioCap).toBe(1.25);
    renderer.dispose();
  });
});

describe('相机安全区', () => {
  const bounds = { min: { x: -16, y: -10, z: 0 }, max: { x: 16, y: 10, z: 0 } };

  it('右侧被面板占用时相机后退，标题不被面板遮挡', () => {
    const withoutPanel = computeCameraFraming(bounds, 60, 1920 / 1080, {
      viewportWidthPx: 1920,
      safeRightPx: 0,
    });
    const withPanel = computeCameraFraming(bounds, 60, 1920 / 1080, {
      viewportWidthPx: 1920,
      safeRightPx: 288,
    });

    expect(withPanel.distance).toBeGreaterThan(withoutPanel.distance);
  });

  it('窄视口下扣除面板占位后场景仍完整可见', () => {
    const aspect = 540 / 960;
    const viewportWidthPx = 540;
    const safeRightPx = 288;
    const framing = computeCameraFraming(bounds, 60, aspect, {
      viewportWidthPx,
      safeRightPx,
    });

    const visibleWidth = Math.tan((60 * Math.PI) / 360) * framing.distance * aspect * 2;
    const ratio = Math.min(0.5, safeRightPx / viewportWidthPx);
    const usable = 1 - ratio;

    expect(visibleWidth * usable).toBeGreaterThanOrEqual(
      bounds.max.x - bounds.min.x
    );
    // 灯牌整体落在可用区（视口中心左侧）之内，不会被面板遮住
    expect(
      framing.offsetX + (bounds.max.x - bounds.min.x) / 2
    ).toBeLessThanOrEqual(0);
  });
});