import type { Quality } from '../types';

export interface QualityPreset {
  /** 粒子总数 */
  total: number;
  /** 参与 morph 的粒子数（灯牌几何 + 文字） */
  morph: number;
  /** 场景装饰池粒子数 */
  decoration: number;
  /** 特效池上限 */
  effectCap: number;
  /** 渲染器像素比上限 */
  pixelRatio: number;
}

/** 三档粒子配额，数值来自设计文档 §9，不得随意改动 */
export const QUALITY_PRESETS: Record<Quality, QualityPreset> = {
  low: { total: 6000, morph: 4800, decoration: 800, effectCap: 1000, pixelRatio: 1.25 },
  medium: { total: 12000, morph: 9900, decoration: 1400, effectCap: 1800, pixelRatio: 2 },
  high: { total: 20000, morph: 16500, decoration: 2200, effectCap: 2800, pixelRatio: 1.5 },
};

export const QUALITY_ORDER: Quality[] = ['low', 'medium', 'high'];

/** 粒子缓冲容量恒定，切档位只改变有效目标点数，避免跳变 */
export const PARTICLE_CAPACITY = QUALITY_PRESETS.high.total;
