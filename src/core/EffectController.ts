import type { Intent, Vec3 } from '../types';
import { Effects } from './Effects';

/** 烟花默认爆点：灯牌上方 */
const DEFAULT_ORIGIN: Vec3 = { x: 0, y: 12, z: 0 };

/**
 * 把意图层的特效信号翻译成实际的特效行为。
 *
 * 意图中的 `fireworks` 是递增计数，`petalRain` 是布尔开关；
 * 本控制器负责把「计数变化」翻译成「触发一次烟花」，并避免重复触发。
 */
export class EffectController {
  private readonly effects: Effects;
  private readonly getIntent: () => Intent;
  private readonly origin: Vec3;

  private lastFireworks = 0;
  private lastPetalRain = false;

  constructor(
    effects: Effects,
    getIntent: () => Intent,
    origin: Vec3 = DEFAULT_ORIGIN
  ) {
    this.effects = effects;
    this.getIntent = getIntent;
    this.origin = origin;
  }

  update(dt: number): void {
    const intent = this.getIntent();

    if (intent.fireworks !== this.lastFireworks) {
      this.lastFireworks = intent.fireworks;
      this.effects.triggerFirework({ position: this.origin });
    }

    if (intent.petalRain !== this.lastPetalRain) {
      this.lastPetalRain = intent.petalRain;
      this.effects.setPetalRain(intent.petalRain);
    }

    this.effects.update(dt);
  }
}