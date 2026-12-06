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

const GROUND_Y = -14;
const COLUMN_X = 13;
const COLUMN_TOP_Y = 0;
const APEX: Vec3 = { x: 0, y: 15, z: 0 };
const ARCH_FLOWERS = 60;
const CHAIN_LENGTHS = [6, 9, 7];
const CHAIN_X = [-5.5, 0, 5.5];
const RING_CENTER: Vec3 = { x: 0, y: -3.5, z: 1.2 };
const RING_RX = 11.5;
const RING_RY = 6.5;

/** 拱门曲线：左半 + 右半贝塞尔 */
function buildArch(): Vec3[] {
  const left = sampleBezier(
    { x: -COLUMN_X, y: COLUMN_TOP_Y, z: 0 },
    { x: -COLUMN_X, y: 9, z: 0 },
    { x: -6, y: 15, z: 0 },
    APEX,
    120
  );
  const right = sampleBezier(
    APEX,
    { x: 6, y: 15, z: 0 },
    { x: COLUMN_X, y: 9, z: 0 },
    { x: COLUMN_X, y: COLUMN_TOP_Y, z: 0 },
    120
  );
  return [...left, ...right.slice(1)];
}

/** 小花：5 片花瓣 + 花心 */
function buildSmallFlower(
  center: Vec3,
  radius: number,
  pointsPerPetal: number,
  rand: () => number
): Vec3[] {
  const points: Vec3[] = [];
  const petal = samplePetal(pointsPerPetal, radius, radius * 0.45, rand);
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + rand() * 0.2;
    points.push(
      ...translate(rotateZ(petal, angle), {
        x: center.x,
        y: center.y,
        z: center.z + (rand() - 0.5) * 0.2,
      })
    );
  }
  points.push({ x: center.x, y: center.y, z: center.z + 0.1 });
  points.push({ x: center.x + 0.08, y: center.y - 0.05, z: center.z + 0.1 });
  return points;
}

function buildColumn(
  sign: number,
  rand: () => number,
  palette: { accent: string; secondary: string }
): PointGroup[] {
  const columnPoints: Vec3[] = [];
  const columnCount = 70;
  for (let i = 0; i < columnCount; i++) {
    const t = i / (columnCount - 1);
    const angle = t * Math.PI * 6;
    columnPoints.push({
      x: sign * COLUMN_X + Math.cos(angle) * 0.35,
      y: GROUND_Y + t * (COLUMN_TOP_Y - GROUND_Y),
      z: Math.sin(angle) * 0.35,
    });
  }

  const vineFlowers: Vec3[] = [];
  for (let i = 0; i < 24; i++) {
    const t = (i + 0.5) / 24;
    const angle = t * Math.PI * 6;
    const center: Vec3 = {
      x: sign * COLUMN_X + Math.cos(angle) * 0.55,
      y: GROUND_Y + t * (COLUMN_TOP_Y - GROUND_Y),
      z: Math.sin(angle) * 0.55,
    };
    vineFlowers.push(...buildSmallFlower(center, 0.42, 3, rand));
  }

  return [
    { points: columnPoints, color: palette.secondary },
    { points: vineFlowers, color: palette.accent },
  ];
}

function buildGeometry(ctx: ShapeBuildContext): PointCloud {
  const rand = createRng(ctx.seed);
  const palette = ctx.palette;
  const groups: PointGroup[] = [];

  for (const sign of [-1, 1]) {
    groups.push(...buildColumn(sign, rand, palette));
  }

  // 拱门本体
  const arch = buildArch();
  groups.push({ points: arch, color: palette.primary });

  // 拱上不对称分布的小花
  const archFlowers: Vec3[] = [];
  for (let i = 0; i < ARCH_FLOWERS; i++) {
    const t = (i + rand() * 0.7) / ARCH_FLOWERS;
    const index = Math.min(arch.length - 1, Math.floor(t * arch.length));
    const base = arch[index];
    const center: Vec3 = {
      x: base.x + (rand() - 0.5) * 0.5,
      y: base.y + (rand() - 0.5) * 0.5,
      z: base.z + 0.35 + rand() * 0.3,
    };
    archFlowers.push(...buildSmallFlower(center, 0.45, 3, rand));
  }
  groups.push({ points: archFlowers, color: palette.accent });

  // 3 条垂吊花链
  for (let c = 0; c < CHAIN_LENGTHS.length; c++) {
    const length = CHAIN_LENGTHS[c];
    const chainPoints: Vec3[] = [];
    const chainFlowers: Vec3[] = [];
    const count = 60;
    const startX = CHAIN_X[c];
    const startY = 14.4 - c * 0.3;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      chainPoints.push({
        x: startX + Math.sin(t * 4 + c) * 0.4,
        y: startY - t * length,
        z: Math.sin(t * 3 + c) * 0.3,
      });
    }
    for (let i = 0; i < 12; i++) {
      const t = (i + 0.5) / 12;
      const index = Math.min(count - 1, Math.floor(t * count));
      const base = chainPoints[index];
      chainFlowers.push(
        ...buildSmallFlower(
          { x: base.x, y: base.y, z: base.z + 0.25 },
          0.34,
          2,
          rand
        )
      );
    }
    groups.push({ points: chainPoints, color: palette.secondary });
    groups.push({ points: chainFlowers, color: palette.accent });
  }

  // 爱心环：大小心交错
  const largeHeart: Vec3[] = [];
  const smallHeart: Vec3[] = [];
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 - Math.PI / 2;
    const isLarge = i % 2 === 0;
    const size = isLarge ? 1.5 : 0.85;
    const heart = sampleHeart(isLarge ? 70 : 45, size);
    const meanY =
      heart.reduce((sum, point) => sum + point.y, 0) / Math.max(1, heart.length);
    const placed = translate(heart, {
      x: RING_CENTER.x + Math.cos(angle) * RING_RX,
      y: RING_CENTER.y + Math.sin(angle) * RING_RY - meanY,
      z: RING_CENTER.z,
    });
    if (isLarge) largeHeart.push(...placed);
    else smallHeart.push(...placed);
  }
  groups.push({ points: largeHeart, color: palette.primary });
  groups.push({ points: smallHeart, color: palette.accent });

  return combineGroups(groups, rand, ctx.geometryBudget);
}

function buildDecoration(ctx: ShapeBuildContext): PointCloud {
  const rand = createRng(ctx.seed + 733);
  const points: Vec3[] = [];
  for (let i = 0; i < 200; i++) {
    const origin: Vec3 = {
      x: (rand() * 2 - 1) * 16,
      y: GROUND_Y - 0.2 + (rand() - 0.5) * 0.12,
      z: (rand() * 2 - 1) * 8,
    };
    const petal = rotateZ(samplePetal(3, 0.55, 0.26, rand), rand() * Math.PI * 2);
    points.push(...translate(petal, origin));
  }
  return combineGroups([{ points, color: ctx.palette.accent }], rand, 2400);
}

export const weddingProvider: ShapeProvider = {
  id: 'wedding',
  label: '婚礼',
  palette: PALETTES[2],
  defaultCopy: {
    title: '祝 {name1} & {name2} 百年好合',
    subtitle: '{name1} & {name2} · 婚礼派对 · 愿此生共赴白首',
  },
  textAnchor: { position: { x: 0, y: -3.5, z: 2 }, maxWidth: 18, titleScale: 1 },
  bounds: {
    min: { x: -18, y: -16, z: -5 },
    max: { x: 18, y: 17, z: 5 },
  },
  buildGeometry,
  buildDecoration,
};
