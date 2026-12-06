import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Effects } from '../src/core/Effects';
import { EffectController } from '../src/core/EffectController';
import type { Intent } from '../src/types';

function makeIntent(patch: Partial<Intent> = {}): Intent {
  return {
    morphStrength: 1,
    rotation: { x: 0, y: 0 },
    pan: { x: 0, y: 0 },
    zoom: 1,
    sceneIndex: 0,
    petalRain: false,
    fireworks: 0,
    showText: true,
    presetReplay: 0,
    ...patch,
  };
}

describe('EffectController', () => {
  it('烟花计数增加时触发一次烟花', () => {
    const scene = new THREE.Scene();
    const effects = new Effects(scene, 200);
    const intent = makeIntent({ fireworks: 1 });
    const controller = new EffectController(effects, () => intent);
    const before = scene.children.length;

    controller.update(0.016);

    expect(scene.children.length).toBe(before + 1);
    effects.dispose();
  });

  it('烟花计数不变时不重复触发', () => {
    const scene = new THREE.Scene();
    const effects = new Effects(scene, 200);
    const intent = makeIntent({ fireworks: 1 });
    const controller = new EffectController(effects, () => intent);

    controller.update(0.016);
    const afterFirst = scene.children.length;
    controller.update(0.016);
    controller.update(0.016);

    expect(scene.children.length).toBe(afterFirst);
    effects.dispose();
  });

  it('烟花计数再次增加时再次触发', () => {
    const scene = new THREE.Scene();
    const effects = new Effects(scene, 200);
    let fireworks = 0;
    const controller = new EffectController(effects, () =>
      makeIntent({ fireworks })
    );

    controller.update(0.016);
    const afterFirst = scene.children.length;
    fireworks = 2;
    controller.update(0.016);

    expect(scene.children.length).toBe(afterFirst + 1);
    effects.dispose();
  });

  it('花瓣雨开关跟随意图变化', () => {
    const scene = new THREE.Scene();
    const effects = new Effects(scene, 200);
    let petalRain = false;
    const controller = new EffectController(effects, () =>
      makeIntent({ petalRain })
    );

    controller.update(0.016);
    expect(effects.petalRainActive).toBe(false);

    petalRain = true;
    controller.update(0.016);
    expect(effects.petalRainActive).toBe(true);

    petalRain = false;
    controller.update(0.016);
    expect(effects.petalRainActive).toBe(false);

    effects.dispose();
  });

  it('每帧都会推进特效自身的更新', () => {
    const scene = new THREE.Scene();
    const effects = new Effects(scene, 200);
    const controller = new EffectController(effects, () => makeIntent());

    effects.setPetalRain(true);
    const before = effects.getPetalPosition(0).y;
    controller.update(0.5);

    expect(effects.getPetalPosition(0).y).toBeLessThan(before);
    effects.dispose();
  });
});