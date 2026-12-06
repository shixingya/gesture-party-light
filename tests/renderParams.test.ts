import { describe, expect, it } from 'vitest';
import {
  computeBloomSettings,
  peakParticleLuminance,
  BLOOM_RADIUS,
  BLOOM_THRESHOLD,
  INNER_GLOW,
  SPARKLE_GAIN,
} from '../src/core/renderParams';

describe('renderParams', () => {
  it('粒子着色器的峰值亮度受限，避免整片文字被推成纯白', () => {
    expect(peakParticleLuminance(1)).toBeLessThanOrEqual(1.5);
    expect(peakParticleLuminance(1)).toBeGreaterThan(1);
  });

  it('提亮增益与内发光都很克制', () => {
    expect(SPARKLE_GAIN).toBeLessThanOrEqual(0.35);
    expect(INNER_GLOW).toBeLessThanOrEqual(0.15);
  });

  it('bloom 阈值不低于 0.9，只有最亮的粒子核心参与泛光', () => {
    expect(BLOOM_THRESHOLD).toBeGreaterThanOrEqual(0.9);
    expect(computeBloomSettings(2.4).threshold).toBe(BLOOM_THRESHOLD);
  });

  it('bloom 半径收窄，避免文字周围出现大范围光晕', () => {
    expect(BLOOM_RADIUS).toBeLessThanOrEqual(0.35);
    expect(computeBloomSettings(2.4).radius).toBe(BLOOM_RADIUS);
  });

  it('bloom 强度沿用调色板给定的值', () => {
    expect(computeBloomSettings(2.4).strength).toBe(2.4);
    expect(computeBloomSettings(1.8).strength).toBe(1.8);
  });
});