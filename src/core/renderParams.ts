/**
 * 渲染亮度预算。
 *
 * 粒子文字要求「在 1080p 投影下能读出字」，而过强的自发光 + 低阈值 bloom
 * 会把密集文字区域推成一片纯白。这里把亮度预算收敛成可测试的常量，
 * 由粒子着色器与后处理共同引用，避免各处写死数值后失去约束。
 */

/** 三频闪烁对亮度的乘性提亮幅度 */
export const SPARKLE_GAIN = 0.3;
/** 粒子中心的内发光加值 */
export const INNER_GLOW = 0.12;
/**
 * 只有亮度高于该阈值的像素参与 bloom。
 *
 * 阈值高于 1：文字点被压在这个阈值以下，不会被泛光糊成实心白块；
 * 几何与金色高光仍高于阈值，保留辉光效果。
 */
export const BLOOM_THRESHOLD = 1.15;
/** bloom 光晕半径 */
export const BLOOM_RADIUS = 0.35;
/** 文字点的基础亮度上限：低于 bloom 阈值，保证笔画不被泛光吞没 */
export const TEXT_BASE_LUMINANCE = 0.72;
/** 文字粒子尺寸：远小于几何粒子，避免相邻笔画粘连 */
export const TEXT_PARTICLE_SIZE = 0.4;

export interface BloomSettings {
  strength: number;
  radius: number;
  threshold: number;
}

/**
 * 粒子在最强闪烁下的峰值亮度。
 *
 * base 为颜色分量（0~1），乘性提亮后再叠加内发光即为最亮像素。
 */
export function peakParticleLuminance(base: number): number {
  return base * (1 + SPARKLE_GAIN) + INNER_GLOW;
}

/** 由目标强度推导 bloom 的完整参数 */
export function computeBloomSettings(strength: number): BloomSettings {
  return {
    strength,
    radius: BLOOM_RADIUS,
    threshold: BLOOM_THRESHOLD,
  };
}