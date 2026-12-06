import type { PointCloud, Vec3 } from '../types';
import {
  combineGroups,
  type PointGroup,
  type ShapeBuildContext,
  type ShapeProvider,
} from './ShapeProvider';
import {
  createRng,
  rotateZ,
  sampleBezier,
  sampleHeart,
  samplePetal,
  translate,
} from './geometry';
import { PALETTES } from '../themes/palettes';

const OUTER_PETALS = 10;
const RING_RADIUS = 10;
const PETAL_LENGTH = 4.5;
const PETAL_WIDTH = 2.2;
const BOW_POSITION: Vec3 = { x: 0, y: 11.6, z: 0.6 };

/** 水滴形（垂耳）点阵：尖端在下，宽度在中上部最大 */
function sampleDroplet(count: number, length: number, width: number): Vec3[] {
  const points: Vec3[] = [];
  const half = Math.max(2, Math.floor(count / 2));
  for (let i = 0; i < count; i++) {
    const onRight = i < half;
    const local = onRight ? i / (half - 1) : 1 - (i - half) / (half - 1);
    const t = Math.min(1, Math.max(0, local));
    const halfWidth = (width * Math.sin(Math.PI * t) * (0.35 + 0.65 * t)) / 0.704;
    points.push({
      x: (onRight ? 1 : -1) * halfWidth,
      y: -length / 2 + t * length,
      z: 0,
    });
  }
  return points;
}

/** 菱形（蝴蝶结中心结）轮廓 */
function sampleDiamond(count: number, halfWidth: number, halfHeight: number): Vec3[] {
  const points: Vec3[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i / count) * 4;
    const side = Math.floor(t) % 4;
    const local = t - Math.floor(t);
    if (side === 0) {
      points.push({ x: -halfWidth + local * 2 * halfWidth, y: -halfHeight, z: 0 });
    } else if (side === 1) {
      points.push({ x: halfWidth, y: -halfHeight + local * 2 * halfHeight, z: 0 });
    } else if (side === 2) {
      points.push({ x: halfWidth - local * 2 * halfWidth, y: halfHeight, z: 0 });
    } else {
      points.push({ x: -halfWidth, y: halfHeight - local * 2 * halfHeight, z: 0 });
    }
  }
  return points;
}

/** 五角星轮廓 */
function sampleStar(count: number, radius: number): Vec3[] {
  const points: Vec3[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2;
    const r = radius * (0.42 + 0.58 * Math.abs(Math.cos(2.5 * t)));
    points.push({ x: Math.cos(t) * r, y: Math.sin(t) * r, z: 0 });
  }
  return points;
}

function buildGeometry(ctx: ShapeBuildContext): PointCloud {
  const rand = createRng(ctx.seed);
  const palette = ctx.palette;
  const groups: PointGroup[] = [];

  // 外层：10 片大花瓣，交替深浅两层并带轻微径向扭转
  const petalBudget = Math.floor(ctx.geometryBudget * 0.45);
  const petalCount = Math.max(8, Math.floor(petalBudget / OUTER_PETALS));
  for (let i = 0; i < OUTER_PETALS; i++) {
    const angle = (i / OUTER_PETALS) * Math.PI * 2 + 0.12;
    const twist = Math.sin(angle * 3) * 0.12;
    const petal = rotateZ(
      samplePetal(petalCount, PETAL_LENGTH, PETAL_WIDTH, rand),
      angle - Math.PI / 2 + twist
    );
    const depth = i % 2 === 0 ? 0.7 : -0.7;
    groups.push({
      points: translate(petal, {
        x: Math.cos(angle) * RING_RADIUS,
        y: Math.sin(angle) * RING_RADIUS,
        z: depth,
      }),
      color: i % 2 === 0 ? palette.primary : palette.particle[3],
    });
  }

  // 内层：白色蝴蝶结（两片垂耳 + 菱形结 + 两条飘带）
  const bowBudget = Math.floor(ctx.geometryBudget * 0.25);
  const dropletCount = Math.max(8, Math.floor(bowBudget * 0.45));
  const diamondCount = Math.max(8, Math.floor(bowBudget * 0.2));
  const ribbonCount = Math.max(8, Math.floor(bowBudget * 0.175));
  const leftEar = rotateZ(sampleDroplet(dropletCount, 3.6, 1.5), 0.38);
  const rightEar = rotateZ(sampleDroplet(dropletCount, 3.6, 1.5), -0.38);
  groups.push({
    points: translate(leftEar, { x: BOW_POSITION.x - 1.1, y: BOW_POSITION.y, z: BOW_POSITION.z }),
    color: palette.secondary,
  });
  groups.push({
    points: translate(rightEar, { x: BOW_POSITION.x + 1.1, y: BOW_POSITION.y, z: BOW_POSITION.z }),
    color: palette.secondary,
  });
  groups.push({
    points: translate(sampleDiamond(diamondCount, 1.1, 0.75), BOW_POSITION),
    color: palette.secondary,
  });
  for (const sign of [-1, 1]) {
    const ribbon = sampleBezier(
      { x: BOW_POSITION.x + sign * 0.5, y: BOW_POSITION.y - 0.3, z: BOW_POSITION.z },
      { x: BOW_POSITION.x + sign * 1.4, y: BOW_POSITION.y - 1.8, z: BOW_POSITION.z },
      { x: BOW_POSITION.x + sign * 2.4, y: BOW_POSITION.y - 2.6, z: BOW_POSITION.z },
      { x: BOW_POSITION.x + sign * 3.1, y: BOW_POSITION.y - 4.4, z: BOW_POSITION.z },
      ribbonCount
    );
    groups.push({ points: ribbon, color: palette.secondary });
  }

  // 3 颗小爱心点缀
  const heartBudget = Math.floor(ctx.geometryBudget * 0.15);
  const heartCount = Math.max(12, Math.floor(heartBudget / 3));
  for (const angle of [Math.PI * 0.17, Math.PI * 0.83, Math.PI * 1.5]) {
    const radius = RING_RADIUS + 3.4;
    const heart = sampleHeart(heartCount, 1.15);
    groups.push({
      points: translate(heart, {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        z: 0.4,
      }),
      color: palette.primary,
    });
  }

  return combineGroups(groups, rand, ctx.geometryBudget);
}

function buildDecoration(ctx: ShapeBuildContext): PointCloud {
  const rand = createRng(ctx.seed + 517);
  const groups: PointGroup[] = [];
  for (let i = 0; i < 40; i++) {
    const angle = (i / 40) * Math.PI * 2 + rand() * 0.12;
    const radius = RING_RADIUS + 4 + rand() * 3.4;
    const star = sampleStar(10, 0.35 + rand() * 0.35);
    groups.push({
      points: translate(star, {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        z: (rand() - 0.5) * 1.6,
      }),
      color: ctx.palette.particle[3],
    });
  }
  return combineGroups(groups, rand, 2400);
}

export const melodyProvider: ShapeProvider = {
  id: 'melody',
  label: '美乐蒂',
  palette: PALETTES[1],
  defaultCopy: {
    title: '祝 {name1} 生日快乐',
    subtitle: '{name1} · Sweet Birthday · 甜甜的每一天',
  },
  textAnchor: { position: { x: 0, y: 0, z: 2 }, maxWidth: 18, titleScale: 1 },
  bounds: {
    min: { x: -17, y: -17, z: -4 },
    max: { x: 17, y: 17, z: 4 },
  },
  buildGeometry,
  buildDecoration,
};
