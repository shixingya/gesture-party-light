import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  BLOOM_THRESHOLD,
  TEXT_BASE_LUMINANCE,
  TEXT_PARTICLE_SIZE,
  peakParticleLuminance,
} from '../src/core/renderParams';
import { ParticleSystem } from '../src/core/ParticleSystem';
import { sampleTextPoints } from '../src/shapes/TextPoints';
import type { PointCloud } from '../src/types';

function createStubCanvas(): HTMLCanvasElement {
  let measuredWidth = 0;
  const context = {
    font: '',
    fillStyle: '',
    textAlign: '',
    textBaseline: '',
    measureText: (text: string) => {
      measuredWidth = text.length * 20;
      return {
        width: measuredWidth,
        actualBoundingBoxAscent: 120,
        actualBoundingBoxDescent: 40,
      } as TextMetrics;
    },
    fillText: () => undefined,
    clearRect: () => undefined,
    getImageData: (_x: number, _y: number, width: number, height: number) => {
      const data = new Uint8ClampedArray(width * height * 4);
      const inkWidth = Math.min(measuredWidth, width);
      const inkHeight = Math.floor(height * 0.5);
      const x0 = Math.floor((width - inkWidth) / 2);
      const y0 = Math.floor((height - inkHeight) / 2);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const index = (y * width + x) * 4;
          const inside =
            x >= x0 && x < x0 + inkWidth && y >= y0 && y < y0 + inkHeight;
          data[index] = 255;
          data[index + 1] = 255;
          data[index + 2] = 255;
          data[index + 3] = inside ? 255 : 0;
        }
      }
      return { data, width, height } as ImageData;
    },
  };

  const canvas = {
    width: 300,
    height: 200,
    getContext: () => context,
  } as unknown as HTMLCanvasElement;

  return canvas;
}

describe('文字可读性预算', () => {
  it('文字的峰值亮度低于 bloom 阈值，文字不参与泛光', () => {
    expect(peakParticleLuminance(TEXT_BASE_LUMINANCE)).toBeLessThan(
      BLOOM_THRESHOLD
    );
  });

  it('bloom 阈值高于 1，只让几何这类更亮的像素泛光', () => {
    expect(BLOOM_THRESHOLD).toBeGreaterThan(1);
  });

  it('文字粒子明显小于几何粒子，避免笔画粘连', () => {
    expect(TEXT_PARTICLE_SIZE).toBeLessThanOrEqual(0.5);
  });
});

describe('文字点阵', () => {
  it('文字点带有尺寸提示且不大于文字粒子尺寸上限', () => {
    const cloud = sampleTextPoints('祝小明生日快乐', {
      budget: 200,
      canvas: createStubCanvas(),
    });

    expect(cloud.sizes).toBeTruthy();
    expect(cloud.sizes).toHaveLength(cloud.count);
    for (const size of cloud.sizes ?? []) {
      expect(size).toBeGreaterThan(0);
      expect(size).toBeLessThanOrEqual(TEXT_PARTICLE_SIZE + 0.05);
    }
  });

  it('文字点亮度被压在阈值以下，不会烧成纯白', () => {
    const cloud = sampleTextPoints('祝小明生日快乐', {
      budget: 200,
      canvas: createStubCanvas(),
    });

    for (let i = 0; i < cloud.count; i++) {
      const r = cloud.colors[i * 3];
      const g = cloud.colors[i * 3 + 1];
      const b = cloud.colors[i * 3 + 2];
      expect(Math.max(r, g, b)).toBeLessThanOrEqual(TEXT_BASE_LUMINANCE + 1e-6);
    }
  });
});

describe('ParticleSystem 文字池', () => {
  it('文字使用独立粒子池，且采用普通混合避免叠加饱和', () => {
    const scene = new THREE.Scene();
    const system = new ParticleSystem(64, scene);

    const text = system.object3D.children[2] as THREE.Points;
    const material = text.material as THREE.Material;

    expect(text).toBeInstanceOf(THREE.Points);
    expect(material.blending).toBe(THREE.NormalBlending);
    system.dispose();
  });

  it('几何池仍然使用加性混合', () => {
    const scene = new THREE.Scene();
    const system = new ParticleSystem(64, scene);

    const morph = system.object3D.children[0] as THREE.Points;
    expect((morph.material as THREE.Material).blending).toBe(
      THREE.AdditiveBlending
    );
    system.dispose();
  });

  it('绑定文字点阵后写入独立缓冲，并采用点云给定的尺寸', () => {
    const scene = new THREE.Scene();
    const system = new ParticleSystem(64, scene);

    const cloud: PointCloud = {
      positions: new Float32Array([1, 2, 3, 4, 5, 6]),
      colors: new Float32Array([1, 1, 1, 1, 1, 1]),
      count: 2,
      sizes: new Float32Array([0.3, 0.4]),
    };
    system.setTextTargets(cloud);

    const text = system.object3D.children[2] as THREE.Points;
    const position = text.geometry.getAttribute('position');
    const size = text.geometry.getAttribute('size');

    // 首次绑定时粒子从散开位置出发，位置由 update 推进；
    // 尺寸提示则是直接写入属性缓冲的，可直接断言
    expect(position.count).toBeGreaterThanOrEqual(2);
    expect(size.array[0]).toBeCloseTo(0.3);
    expect(size.array[1]).toBeCloseTo(0.4);
    system.dispose();
  });

  it('文字池与几何池各自收敛到自己的目标', () => {
    const scene = new THREE.Scene();
    const system = new ParticleSystem(64, scene);

    system.setMorphTargets(
      {
        positions: new Float32Array([10, 0, 0]),
        colors: new Float32Array([1, 1, 1]),
        count: 1,
      },
      1
    );
    system.setTextTargets({
      positions: new Float32Array([-10, 0, 0]),
      colors: new Float32Array([1, 1, 1]),
      count: 1,
    });

    for (let step = 0; step < 60; step++) {
      system.update(1 / 60, 1, () => 0.5);
    }

    const morph = system.object3D.children[0] as THREE.Points;
    const text = system.object3D.children[2] as THREE.Points;
    const morphX = (morph.geometry.getAttribute('position').array as Float32Array)[0];
    const textX = (text.geometry.getAttribute('position').array as Float32Array)[0];

    expect(Math.abs(morphX - 10)).toBeLessThan(2);
    expect(Math.abs(textX + 10)).toBeLessThan(2);
    system.dispose();
  });
});