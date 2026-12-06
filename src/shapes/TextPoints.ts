import type { PointCloud } from '../types';
import { createRng } from './geometry';
import { TEXT_BASE_LUMINANCE, TEXT_PARTICLE_SIZE } from '../core/renderParams';

export const TEXT_FONT_FAMILY =
  '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif';

const ALPHA_THRESHOLD = 0.3;
const MAX_CANVAS_WIDTH = 4096;
const DEFAULT_FONT_SIZE = 240;
const DEFAULT_MAX_WIDTH = 18;
const MIN_FONT_SIZE = 100;
/** 标题最多折成两行（规格 §5.4） */
const MAX_TEXT_LINES = 2;
/** 折成两行时允许进一步缩到的字号，保证文字不被画布裁掉 */
const MIN_FONT_SIZE_TWO_LINES = 60;

export interface TextSampleOptions {
  fontSize?: number;
  maxWidth?: number;
  budget: number;
  fontFamily?: string;
  canvas?: HTMLCanvasElement;
}

export interface PixelPoint {
  x: number;
  y: number;
}

/**
 * 从二值掩码中按配额取点。
 *
 * 全局均匀网格降采样（而非按顺序截断），保证细笔画与边缘字符不会被整块丢掉。
 * 配额是上限：命中点不足时原样返回，不凭空造点。
 */
export function selectSamplePoints(
  mask: Uint8Array,
  width: number,
  height: number,
  budget: number
): PixelPoint[] {
  if (budget <= 0 || width <= 0 || height <= 0) return [];

  const hits: PixelPoint[] = [];
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      if (mask[rowOffset + x]) hits.push({ x, y });
    }
  }

  const hitCount = hits.length;
  if (hitCount === 0) return [];
  if (hitCount <= budget) return hits;

  const step = Math.min(3, Math.ceil(Math.sqrt(hitCount / budget)));
  const grid = hits.filter((p) => p.x % step === 0 && p.y % step === 0);
  if (grid.length <= budget) return grid;
  return downsampleEvenly(grid, budget);
}

/** 按索引等间隔下采样，保证首尾保留 */
function downsampleEvenly(points: PixelPoint[], count: number): PixelPoint[] {
  if (points.length <= count) return points;
  const result: PixelPoint[] = [];
  for (let i = 0; i < count; i++) {
    const index = Math.round((i * (points.length - 1)) / (count - 1));
    result.push(points[Math.min(points.length - 1, index)]);
  }
  return result;
}

/**
 * 把一段文字渲染成粒子点阵。
 *
 * 画布字号默认 240px，宽度自适应（上限 4096px，超宽自动缩号）；
 * 缩到最小字号仍放不下时改为多行折行，文字不会被画布边界裁掉。
 * 像素按「maxWidth 世界单位 ÷ 最宽行实际像素宽」线性映射并居中于原点。
 */
export function sampleTextPoints(
  text: string,
  options: TextSampleOptions
): PointCloud {
  const budget = Math.max(0, Math.floor(options.budget));
  const content = text.trim();
  if (!content || budget === 0) {
    return { positions: new Float32Array(0), colors: new Float32Array(0), count: 0 };
  }

  const maxWidth = options.maxWidth ?? DEFAULT_MAX_WIDTH;
  const fontFamily = options.fontFamily ?? TEXT_FONT_FAMILY;
  const canvas = options.canvas ?? document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('无法获取 2D 绘图上下文，文字采样不可用');
  }

  let fontSize = options.fontSize ?? DEFAULT_FONT_SIZE;
  let measured = measureTextWidth(context, content, fontSize, fontFamily);
  while (measured > MAX_CANVAS_WIDTH && fontSize > MIN_FONT_SIZE) {
    fontSize = Math.max(MIN_FONT_SIZE, fontSize - 10);
    measured = measureTextWidth(context, content, fontSize, fontFamily);
  }

  // 缩到最小字号仍超宽时拆成多行，保证文字完整可见
  let lines = wrapText(
    context,
    content,
    fontSize,
    fontFamily,
    MAX_CANVAS_WIDTH,
    MAX_TEXT_LINES
  );
  // 两行仍放不下时继续缩小字号，否则文字会被画布边界裁掉
  while (
    lines.length >= MAX_TEXT_LINES &&
    measureTextWidth(context, lines[lines.length - 1], fontSize, fontFamily) >
      MAX_CANVAS_WIDTH &&
    fontSize > MIN_FONT_SIZE_TWO_LINES
  ) {
    fontSize = Math.max(MIN_FONT_SIZE_TWO_LINES, fontSize - 10);
    lines = wrapText(
      context,
      content,
      fontSize,
      fontFamily,
      MAX_CANVAS_WIDTH,
      MAX_TEXT_LINES
    );
  }
  let widest = 0;
  for (const line of lines) {
    widest = Math.max(widest, measureTextWidth(context, line, fontSize, fontFamily));
  }

  const width = Math.min(
    MAX_CANVAS_WIDTH,
    Math.max(1, Math.ceil(widest) + fontSize)
  );
  const lineHeight = fontSize * 1.6;
  const height = Math.max(1, Math.ceil(lines.length * lineHeight));

  canvas.width = width;
  canvas.height = height;
  applyTextStyle(context, fontSize, fontFamily);
  context.clearRect(0, 0, width, height);
  lines.forEach((line, index) => {
    context.fillText(line, width / 2, lineHeight * (index + 0.5));
  });

  const imageData = context.getImageData(0, 0, width, height);
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++) {
    mask[i] = imageData.data[i * 4 + 3] / 255 >= ALPHA_THRESHOLD ? 1 : 0;
  }

  const pixels = selectSamplePoints(mask, width, height, budget);
  const positions = new Float32Array(pixels.length * 3);
  const colors = new Float32Array(pixels.length * 3);
  const sizes = new Float32Array(pixels.length);
  const rand = createRng(1337);
  const scale = widest > 0 ? maxWidth / widest : 1;

  for (let i = 0; i < pixels.length; i++) {
    const pixel = pixels[i];
    // 像素中心对齐，避免半像素偏移导致文字整体偏移
    positions[i * 3] = (pixel.x + 0.5 - width / 2) * scale;
    positions[i * 3 + 1] = (height / 2 - (pixel.y + 0.5)) * scale;
    positions[i * 3 + 2] = (rand() - 0.5) * 0.12;
    // 亮度压在 bloom 阈值之下，笔画才不会被泛光糊成实心白块
    const shade = TEXT_BASE_LUMINANCE * (0.86 + rand() * 0.14);
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade * 0.96;
    colors[i * 3 + 2] = shade * 0.84;
    // 粒子更小，避免相邻笔画粘连
    sizes[i] = TEXT_PARTICLE_SIZE * (0.9 + rand() * 0.2);
  }

  return { positions, colors, count: pixels.length, sizes };
}

function applyTextStyle(
  context: CanvasRenderingContext2D,
  fontSize: number,
  fontFamily: string
): void {
  context.font = `bold ${fontSize}px ${fontFamily}`;
  context.fillStyle = '#ffffff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
}

function measureTextWidth(
  context: CanvasRenderingContext2D,
  text: string,
  fontSize: number,
  fontFamily: string
): number {
  applyTextStyle(context, fontSize, fontFamily);
  return context.measureText(text).width;
}

/**
 * 按画布宽度折行（逐字测量，适用于没有空格的中日韩文字）。
 *
 * 每行宽度不超过 maxWidthPx；单个字符超宽时也独占一行。
 * 超过 maxLines 行时，多出的文字全部并入最后一行（内容不丢）。
 */
function wrapText(
  context: CanvasRenderingContext2D,
  text: string,
  fontSize: number,
  fontFamily: string,
  maxWidthPx: number = MAX_CANVAS_WIDTH,
  maxLines: number = MAX_TEXT_LINES
): string[] {
  applyTextStyle(context, fontSize, fontFamily);
  const lines: string[] = [];
  let current = '';

  for (const char of text) {
    const candidate = current + char;
    if (current && context.measureText(candidate).width > maxWidthPx) {
      if (lines.length + 1 >= maxLines) {
        // 已经是最后一行：剩下的文字全部并入这一行
        current = candidate;
        continue;
      }
      lines.push(current);
      current = char;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);

  return lines.length > 0 ? lines : [''];
}
