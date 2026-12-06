import { describe, it, expect } from 'vitest';
import {
  selectSamplePoints,
  sampleTextPoints,
  TEXT_FONT_FAMILY,
} from '../src/shapes/TextPoints';

function solidMask(width: number, height: number): Uint8Array {
  return new Uint8Array(width * height).fill(1);
}

describe('selectSamplePoints', () => {
  it('returns an empty array for an all-zero mask', () => {
    const mask = new Uint8Array(100 * 40);
    expect(selectSamplePoints(mask, 100, 40, 50)).toEqual([]);
  });

  it('spreads the sampled points across the whole hit area instead of truncating it', () => {
    const mask = solidMask(100, 40);
    const points = selectSamplePoints(mask, 100, 40, 50);
    expect(points.length).toBeGreaterThan(0);
    expect(points.length).toBeLessThanOrEqual(50);
    const xs = points.map((p) => p.x);
    expect(Math.min(...xs)).toBeLessThan(5);
    expect(Math.max(...xs)).toBeGreaterThan(94);
  });

  it('returns exactly the hit pixels when the budget exceeds them', () => {
    const mask = new Uint8Array(10 * 10);
    mask[0] = 1;
    mask[1] = 1;
    mask[2] = 1;
    const points = selectSamplePoints(mask, 10, 10, 100);
    expect(points).toHaveLength(3);
  });

  it('keeps a thin vertical stroke rather than dropping the whole column', () => {
    const width = 20;
    const height = 40;
    const mask = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      mask[y * width + 4] = 1;
      mask[y * width + 5] = 1;
    }
    const points = selectSamplePoints(mask, width, height, 30);
    expect(points.length).toBeGreaterThan(0);
    expect(points.some((p) => p.x === 4 || p.x === 5)).toBe(true);
  });

  it('keeps every returned coordinate inside the canvas', () => {
    const mask = solidMask(64, 48);
    const points = selectSamplePoints(mask, 64, 48, 100);
    for (const p of points) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThan(64);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThan(48);
    }
  });

  it('returns nothing when the budget is zero', () => {
    expect(selectSamplePoints(solidMask(20, 20), 20, 20, 0)).toEqual([]);
  });
});

/** jsdom 没有 canvas 2D 上下文，用桩件模拟"居中的实心墨块" */
function createStubCanvas(): HTMLCanvasElement {
  let measuredWidth = 0;
  const context = {
    font: '',
    fillStyle: '',
    textAlign: '',
    textBaseline: '',
    measureText: (text: string) => {
      measuredWidth = text.length * 20;
      return (
        {
          width: measuredWidth,
          actualBoundingBoxAscent: 120,
          actualBoundingBoxDescent: 40,
        } as TextMetrics
      );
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

/** 按字号测量宽度的桩件，并记录 fillText 的每一行 */
function createFontAwareCanvas(): {
  canvas: HTMLCanvasElement;
  lines: string[];
} {
  const lines: string[] = [];
  const context = {
    font: '',
    fillStyle: '',
    textAlign: '',
    textBaseline: '',
    measureText: (text: string) => {
      const size = Number(/(\d+)px/.exec(context.font)?.[1] ?? '240');
      return {
        width: text.length * size,
        actualBoundingBoxAscent: size,
        actualBoundingBoxDescent: 0,
      } as TextMetrics;
    },
    fillText: (text: string) => {
      lines.push(text);
    },
    clearRect: () => undefined,
    getImageData: (_x: number, _y: number, width: number, height: number) => {
      const data = new Uint8ClampedArray(width * height * 4);
      for (let i = 0; i < width * height; i++) {
        data[i * 4] = 255;
        data[i * 4 + 1] = 255;
        data[i * 4 + 2] = 255;
        data[i * 4 + 3] = 255;
      }
      return { data, width, height } as ImageData;
    },
  };

  const canvas = {
    width: 300,
    height: 200,
    getContext: () => context,
  } as unknown as HTMLCanvasElement;

  return { canvas, lines };
}

describe('超长文案', () => {
  it('自动换行，文字不会被画布边界裁掉', () => {
    const { canvas, lines } = createFontAwareCanvas();
    const text = '祝'.repeat(60);

    sampleTextPoints(text, { budget: 500, canvas, fontSize: 240, maxWidth: 18 });

    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('')).toBe(text);
  });

  it('最多折成两行，多出的文字并入最后一行', () => {
    const { canvas, lines } = createFontAwareCanvas();
    const text = '祝'.repeat(120);

    sampleTextPoints(text, { budget: 500, canvas, fontSize: 240, maxWidth: 18 });

    expect(lines.length).toBe(2);
    expect(lines.join('')).toBe(text);
  });
});

describe('sampleTextPoints', () => {
  it('maps the rendered text into world units centred on the origin', () => {
    const cloud = sampleTextPoints('祝小明生日快乐', {
      budget: 200,
      canvas: createStubCanvas(),
      maxWidth: 18,
    });
    expect(cloud.count).toBeGreaterThan(0);
    expect(cloud.count).toBeLessThanOrEqual(200);
    expect(cloud.positions).toHaveLength(cloud.count * 3);
    expect(cloud.colors).toHaveLength(cloud.count * 3);

    const xs: number[] = [];
    for (let i = 0; i < cloud.count; i++) xs.push(cloud.positions[i * 3]);
    const span = Math.max(...xs) - Math.min(...xs);
    expect(span).toBeLessThanOrEqual(18 + 1e-3);
    // 网格降采样后左右端点未必完全对称，容差取一个像素的世界尺度
    expect(Math.abs((Math.max(...xs) + Math.min(...xs)) / 2)).toBeLessThan(0.2);
  });

  it('returns an empty cloud for empty text', () => {
    const cloud = sampleTextPoints('', { budget: 100, canvas: createStubCanvas() });
    expect(cloud.count).toBe(0);
    expect(cloud.positions).toHaveLength(0);
  });
});

describe('TEXT_FONT_FAMILY', () => {
  it('prefers a CJK capable system font stack', () => {
    expect(TEXT_FONT_FAMILY).toContain('PingFang SC');
    expect(TEXT_FONT_FAMILY).toContain('Microsoft YaHei');
    expect(TEXT_FONT_FAMILY).toContain('Noto Sans SC');
  });
});
