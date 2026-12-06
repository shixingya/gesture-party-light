import type { PointCloud, Palette, SceneId, Vec3 } from '../types';
import { cloudsFromPoints, mergeClouds, resamplePoints } from './geometry';

/** 构建几何时的上下文 */
export interface ShapeBuildContext {
  /** 固定随机种子，保证每次重建点序一致（morph 不抽搐） */
  seed: number;
  /** 本次几何点配额 */
  geometryBudget: number;
  palette: Palette;
}

/** 文字锚点：每个场景自行定义，避免全局统一禁入区绑死造型 */
export interface TextAnchor {
  position: Vec3;
  /** 标题的世界宽度 */
  maxWidth: number;
  /** 标题字号比例 */
  titleScale: number;
}

export interface ShapeProvider {
  id: SceneId;
  label: string;
  palette: Palette;
  buildGeometry(ctx: ShapeBuildContext): PointCloud;
  buildDecoration(ctx: ShapeBuildContext): PointCloud;
  defaultCopy: { title: string; subtitle: string };
  textAnchor: TextAnchor;
  bounds: { min: Vec3; max: Vec3 };
}

export interface PointGroup {
  points: Vec3[];
  color: string;
}

/**
 * 按权重把点数配额分配给各个部件。
 * 返回的每项为该部件应取的点数，总和不超过预算。
 */
export function distributeBudget(budget: number, weights: number[]): number[] {
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  if (totalWeight <= 0 || budget <= 0) return weights.map(() => 0);
  const minimum = budget >= weights.length ? 1 : 0;
  const counts = weights.map((weight) =>
    Math.max(minimum, Math.floor((budget * weight) / totalWeight))
  );
  let sum = counts.reduce((acc, count) => acc + count, 0);
  for (let i = counts.length - 1; sum > budget && i >= 0; i--) {
    const excess = sum - budget;
    const cut = Math.min(counts[i] - minimum, excess);
    counts[i] -= cut;
    sum -= cut;
  }
  return counts;
}

/**
 * 把若干「点集 + 颜色」分组合并为一个点阵。
 * maxCount 给出时按比例等比缩减，保证不超过配额。
 */
export function combineGroups(
  groups: PointGroup[],
  rand: () => number,
  maxCount?: number
): PointCloud {
  let scaled = groups.map((group) => group.points);
  if (maxCount !== undefined) {
    const total = scaled.reduce((sum, points) => sum + points.length, 0);
    if (total > maxCount) {
      scaled = scaled.map((points) =>
        points.length === 0
          ? points
          : resamplePoints(points, Math.max(1, Math.floor((maxCount * points.length) / total)))
      );
      let sum = scaled.reduce((acc, points) => acc + points.length, 0);
      for (let i = scaled.length - 1; sum > maxCount && i >= 0; i--) {
        const excess = sum - maxCount;
        const cut = Math.min(scaled[i].length, excess);
        scaled[i] = scaled[i].slice(0, scaled[i].length - cut);
        sum -= cut;
      }
    }
  }
  const clouds = groups.map((group, index) =>
    cloudsFromPoints(scaled[index], group.color, rand)
  );
  return mergeClouds(clouds);
}
