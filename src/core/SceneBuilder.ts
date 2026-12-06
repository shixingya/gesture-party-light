import type { PointCloud, Vec3 } from '../types';
import { createRng } from '../shapes/geometry';

/** 几何与文字的配额比例（设计文档 §5.4、§11-5） */
const GEOMETRY_RATIO = 0.45;
/** 文字配额中主标题的占比 */
const TITLE_RATIO = 0.75;
/** 散开态的球壳半径（世界单位） */
export const EXPLOSION_RADIUS = 45;
/** 几何散开态的固定种子 */
const GEOMETRY_EXPLOSION_SEED = 9101;
/** 文字散开态的固定种子（与几何分开，保证文字散开不随几何点数变化） */
const TEXT_EXPLOSION_SEED = 9202;

export interface MorphBudget {
  geometry: number;
  title: number;
  subtitle: number;
}

export interface CloudPart {
  cloud: PointCloud;
  /** 该部件在世界中的位置偏移 */
  offset?: Vec3;
}

/** 把 morph 总配额拆分为几何 / 主标题 / 副标题三份 */
export function splitMorphBudget(morphBudget: number): MorphBudget {
  const total = Math.max(0, Math.floor(morphBudget));
  const geometry = Math.floor(total * GEOMETRY_RATIO);
  const text = total - geometry;
  const title = Math.floor(text * TITLE_RATIO);
  return { geometry, title, subtitle: text - title };
}

/**
 * 把若干点阵合并为一个点阵（几何在前、文字在后，索引保持稳定）。
 */
export function mergeMorphClouds(parts: CloudPart[]): PointCloud {
  let count = 0;
  let hasSizes = false;
  for (const part of parts) {
    count += part.cloud.count;
    if (part.cloud.sizes) hasSizes = true;
  }

  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = hasSizes ? new Float32Array(count) : undefined;
  let cursor = 0;

  for (const part of parts) {
    const { cloud, offset } = part;
    const ox = offset?.x ?? 0;
    const oy = offset?.y ?? 0;
    const oz = offset?.z ?? 0;
    for (let i = 0; i < cloud.count; i++) {
      const target = (cursor + i) * 3;
      positions[target] = cloud.positions[i * 3] + ox;
      positions[target + 1] = cloud.positions[i * 3 + 1] + oy;
      positions[target + 2] = cloud.positions[i * 3 + 2] + oz;
      colors[target] = cloud.colors[i * 3];
      colors[target + 1] = cloud.colors[i * 3 + 1];
      colors[target + 2] = cloud.colors[i * 3 + 2];
      if (sizes && cloud.sizes) sizes[cursor + i] = cloud.sizes[i];
    }
    cursor += cloud.count;
  }

  return sizes ? { positions, colors, count, sizes } : { positions, colors, count };
}

/**
 * 由目标点阵生成散开态：粒子落在以原点为中心的球壳上。
 *
 * 同样的随机种子得到完全一致的结果，保证 morph 过程可复现。
 */
export function buildExplosionCloud(
  source: PointCloud,
  rand: () => number,
  radius: number = EXPLOSION_RADIUS
): PointCloud {
  const count = source.count;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const u = rand() * 2 - 1;
    const theta = rand() * Math.PI * 2;
    const ring = Math.sqrt(Math.max(0, 1 - u * u));
    const r = radius * (0.85 + rand() * 0.15);

    positions[i * 3] = r * ring * Math.cos(theta);
    positions[i * 3 + 1] = r * ring * Math.sin(theta);
    positions[i * 3 + 2] = r * u;

    colors[i * 3] = source.colors[i * 3];
    colors[i * 3 + 1] = source.colors[i * 3 + 1];
    colors[i * 3 + 2] = source.colors[i * 3 + 2];
  }

  return { positions, colors, count };
}

/**
 * 生成几何与文字各自的散开态点阵。
 *
 * 两个池使用互不相干的固定种子：文字的散开目标与几何点数无关，
 * 切换场景（几何点数变化）时文字不会跟着乱窜。
 */
export function buildExplosionClouds(
  geometry: PointCloud,
  text: PointCloud
): { geometry: PointCloud; text: PointCloud } {
  return {
    geometry: buildExplosionCloud(geometry, createRng(GEOMETRY_EXPLOSION_SEED)),
    text: buildExplosionCloud(text, createRng(TEXT_EXPLOSION_SEED)),
  };
}