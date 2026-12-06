import type { PointCloud, Vec3 } from '../types';

/** mulberry32 —— 同 seed 输出完全一致，保证点阵可复现 */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** '#RRGGBB' → [r, g, b]，分量范围 0~1 */
export function hexToRgb(hex: string): [number, number, number] {
  const normalized = hex.replace('#', '');
  const full =
    normalized.length === 3
      ? normalized
          .split('')
          .map((c) => c + c)
          .join('')
      : normalized;
  const value = parseInt(full, 16);
  if (Number.isNaN(value)) return [1, 1, 1];
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

/** 椭圆环上的点，jitter 为径向抖动比例 */
export function sampleEllipseRing(
  count: number,
  rx: number,
  ry: number,
  jitter = 0,
  rand: () => number = createRng(1)
): Vec3[] {
  const points: Vec3[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i / Math.max(1, count)) * Math.PI * 2;
    const factor = 1 + (rand() * 2 - 1) * jitter;
    points.push({ x: Math.cos(t) * rx * factor, y: Math.sin(t) * ry * factor, z: 0 });
  }
  return points;
}

/**
 * 花瓣：局部坐标，根部在原点，沿 +Y 延伸到 length，最大半宽为 width。
 * 轮廓用 sin 分布 + 二次谐波扰动，形成边缘的缺口感。
 */
export function samplePetal(
  count: number,
  length: number,
  width: number,
  rand: () => number = createRng(2024)
): Vec3[] {
  const points: Vec3[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    const y = t * length;
    const halfWidth =
      (width * Math.sin(Math.PI * t) * (1 - 0.25 * Math.cos(2 * Math.PI * t))) / 1.25;
    points.push({ x: (rand() * 2 - 1) * halfWidth, y, z: 0 });
  }
  return points;
}

/** 经典心形参数方程，关于 Y 轴严格对称 */
export function sampleHeart(count: number, size: number): Vec3[] {
  const k = size / 16;
  const points: Vec3[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2;
    const s = Math.sin(t);
    const x = 16 * s * s * s;
    const y =
      13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    points.push({ x: x * k, y: y * k, z: 0 });
  }
  return points;
}

/** 三次贝塞尔曲线采样 */
export function sampleBezier(
  p0: Vec3,
  p1: Vec3,
  p2: Vec3,
  p3: Vec3,
  count: number
): Vec3[] {
  const points: Vec3[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const c = 3 * u * t * t;
    const d = t * t * t;
    points.push({
      x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
      y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
      z: a * p0.z + b * p1.z + c * p2.z + d * p3.z,
    });
  }
  return points;
}

/** 等间隔抽样，保证首尾保留 */
export function resamplePoints(points: Vec3[], count: number): Vec3[] {
  if (points.length === 0 || count <= 0) return [];
  if (points.length <= count) return points.slice();
  const result: Vec3[] = [];
  for (let i = 0; i < count; i++) {
    const index = Math.round((i * (points.length - 1)) / (count - 1));
    result.push(points[Math.min(points.length - 1, index)]);
  }
  return result;
}

/** 把点集转换为点阵，颜色带轻微明暗抖动 */
export function cloudsFromPoints(
  points: Vec3[],
  color: string,
  rand: () => number = createRng(7)
): PointCloud {
  const [r, g, b] = hexToRgb(color);
  const positions = new Float32Array(points.length * 3);
  const colors = new Float32Array(points.length * 3);
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    positions[i * 3] = p.x;
    positions[i * 3 + 1] = p.y;
    positions[i * 3 + 2] = p.z;
    const shade = 0.85 + rand() * 0.3;
    colors[i * 3] = Math.min(1, r * shade);
    colors[i * 3 + 1] = Math.min(1, g * shade);
    colors[i * 3 + 2] = Math.min(1, b * shade);
  }
  return { positions, colors, count: points.length };
}

/** 合并多个点阵 */
export function mergeClouds(clouds: PointCloud[]): PointCloud {
  const total = clouds.reduce((sum, cloud) => sum + cloud.count, 0);
  const positions = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  let offset = 0;
  for (const cloud of clouds) {
    positions.set(cloud.positions.subarray(0, cloud.count * 3), offset * 3);
    colors.set(cloud.colors.subarray(0, cloud.count * 3), offset * 3);
    offset += cloud.count;
  }
  return { positions, colors, count: total };
}

/** 绕 Y 轴旋转点集 */
export function rotateY(points: Vec3[], angle: number): Vec3[] {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return points.map((p) => ({
    x: p.x * cos - p.z * sin,
    y: p.y,
    z: p.x * sin + p.z * cos,
  }));
}

/** 绕 Z 轴旋转点集（用于花瓣在花环上的朝向） */
export function rotateZ(points: Vec3[], angle: number): Vec3[] {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return points.map((p) => ({
    x: p.x * cos - p.y * sin,
    y: p.x * sin + p.y * cos,
    z: p.z,
  }));
}

/** 平移点集 */
export function translate(points: Vec3[], offset: Vec3): Vec3[] {
  return points.map((p) => ({
    x: p.x + offset.x,
    y: p.y + offset.y,
    z: p.z + offset.z,
  }));
}
