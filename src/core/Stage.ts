import type { Intent, SceneId } from '../types';
import { SCENES, getSceneIndex } from '../shapes/registry';
import { applyWithOwnership, type Channel } from './arbitration';

export type SceneTransitionPhase = 'idle' | 'scattering' | 'rebinding' | 'gathering';

/** 散开（散开成星尘）时长（秒） */
const SCATTER_DURATION = 0.3;
/** 重建目标点阵的停顿时长（秒） */
const REBIND_DURATION = 0.05;
/** 聚合成灯牌的时长（秒） */
const GATHER_DURATION = 0.6;

function smoothstep(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/**
 * 场景与意图状态机：手势与鼠标的唯一写入点。
 *
 * - 场景切换用显式相位机推进（不依赖 GSAP 时间线），保证测试可确定复现。
 * - 属性级归属仲裁：跨通道写入默认拒绝，仅「最近活跃通道」可接管。
 */
export class Stage {
  readonly intent: Intent;
  sceneId: SceneId;
  phase: SceneTransitionPhase = 'idle';
  onRebind?: (id: SceneId) => void;
  onGathered?: (id: SceneId) => void;

  private owners: Record<string, Channel> = {};
  private activeChannel: Channel | null = null;
  private phaseElapsed = 0;

  constructor(sceneId: SceneId) {
    this.sceneId = sceneId;
    this.intent = {
      morphStrength: 1,
      rotation: { x: 0, y: 0 },
      pan: { x: 0, y: 0 },
      zoom: 1,
      sceneIndex: getSceneIndex(sceneId),
      petalRain: false,
      fireworks: 0,
      showText: true,
      presetReplay: 0,
    };
  }

  /** 标记某通道最近产生了输入，使它有权接管自己尚未拥有的属性 */
  activate(channel: Channel): void {
    this.activeChannel = channel;
  }

  write(channel: Channel, patch: Partial<Intent>): void {
    const next: Partial<Intent> = { ...patch };

    // 计数型字段：递增去重，两通道同时触发只会多放一次
    if (typeof next.fireworks === 'number') {
      this.intent.fireworks += next.fireworks;
      delete next.fireworks;
    }
    if (typeof next.presetReplay === 'number') {
      this.intent.presetReplay += next.presetReplay;
      delete next.presetReplay;
    }

    // 场景索引转成场景切换
    if (typeof next.sceneIndex === 'number') {
      const scene = SCENES[next.sceneIndex] ?? SCENES[0];
      delete next.sceneIndex;
      this.setScene(scene.id);
    }

    // 过渡期间 morph 强度由状态机独占
    if (this.phase !== 'idle') {
      delete next.morphStrength;
    }

    const result = applyWithOwnership(this.intent, this.owners, next, channel, this.activeChannel);
    this.owners = result.owners;
    Object.assign(this.intent, result.value);
  }

  setScene(id: SceneId): void {
    this.sceneId = id;
    this.intent.sceneIndex = getSceneIndex(id);
    this.intent.morphStrength = 1;
    this.phase = 'scattering';
    this.phaseElapsed = 0;
    // 过渡期间 morph 由状态机接管，切换后由首个写入方重新获得归属
    delete this.owners.morphStrength;
  }

  update(dt: number): void {
    if (this.phase === 'idle') return;
    this.phaseElapsed += dt;

    if (this.phase === 'scattering') {
      const t = this.phaseElapsed / SCATTER_DURATION;
      this.intent.morphStrength = 1 - smoothstep(t);
      if (t >= 1) {
        this.intent.morphStrength = 0;
        this.phase = 'rebinding';
        this.phaseElapsed = 0;
        this.onRebind?.(this.sceneId);
      }
      return;
    }

    if (this.phase === 'rebinding') {
      this.intent.morphStrength = 0;
      if (this.phaseElapsed >= REBIND_DURATION) {
        this.phase = 'gathering';
        this.phaseElapsed = 0;
      }
      return;
    }

    const t = this.phaseElapsed / GATHER_DURATION;
    this.intent.morphStrength = smoothstep(t);
    if (t >= 1) {
      this.intent.morphStrength = 1;
      this.phase = 'idle';
      this.phaseElapsed = 0;
      this.onGathered?.(this.sceneId);
    }
  }
}
