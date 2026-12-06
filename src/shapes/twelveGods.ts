import type { PointCloud, Vec3 } from '../types';
import {
  combineGroups,
  type PointGroup,
  type ShapeBuildContext,
  type ShapeProvider,
} from './ShapeProvider';
import { createRng, rotateZ, samplePetal, translate } from './geometry';
import { PALETTES } from '../themes/palettes';

const FLOWER_COUNT = 12;
const WREATH_RX = 13;
const WREATH_RY = 22;
const PETAL_LENGTH = 2.2;
const PETAL_WIDTH = 1;
const PETALS_PER_FLOWER = 6;
const FLOWER_CENTER_POINTS = 12;
const STEM_POINTS = 12;

interface FlowerParts {
  petals: Vec3[];
  center: Vec3[];
  stem: Vec3[];
}

function buildFlower(
  center: Vec3,
  outwardAngle: number,
  petalCount: number,
  rand: () => number
): FlowerParts {
  const petals: Vec3[] = [];
  const basePetal = samplePetal(petalCount, PETAL_LENGTH, PETAL_WIDTH, rand);
  for (let i = 0; i < PETALS_PER_FLOWER; i++) {
    // 花瓣朝外方向排布：rotateZ 后局部 +Y 对准 outwardAngle
    const angle = outwardAngle - Math.PI / 2 + (i * Math.PI) / PETALS_PER_FLOWER;
    const rotated = rotateZ(basePetal, angle);
    const depth = (i % 2 === 0 ? 0.12 : -0.12) + (rand() - 0.5) * 0.08;
    petals.push(
      ...translate(rotated, { x: center.x, y: center.y, z: center.z + depth })
    );
  }

  const centerPoints: Vec3[] = [];
  for (let i = 0; i < FLOWER_CENTER_POINTS; i++) {
    const angle = (i / FLOWER_CENTER_POINTS) * Math.PI * 2;
    const radius = 0.18 + rand() * 0.12;
    centerPoints.push({
      x: center.x + Math.cos(angle) * radius,
      y: center.y + Math.sin(angle) * radius,
      z: center.z + 0.24 + (rand() - 0.5) * 0.06,
    });
  }

  const stem: Vec3[] = [];
  const stemAngle = outwardAngle + Math.PI;
  for (let i = 0; i < STEM_POINTS; i++) {
    const t = i / (STEM_POINTS - 1);
    const distance = 0.35 + t * 1.5;
    stem.push({
      x: center.x + Math.cos(stemAngle) * distance + (rand() - 0.5) * 0.08,
      y: center.y + Math.sin(stemAngle) * distance + (rand() - 0.5) * 0.08,
      z: center.z - 0.1 - t * 0.1,
    });
  }

  return { petals, center: centerPoints, stem };
}

function buildGeometry(ctx: ShapeBuildContext): PointCloud {
  const rand = createRng(ctx.seed);
  const palette = ctx.palette;
  const perFlower = Math.floor(ctx.geometryBudget / FLOWER_COUNT);
  const petalCount = Math.max(4, Math.floor((perFlower - 24) / PETALS_PER_FLOWER));
  const groups: PointGroup[] = [];

  for (let i = 0; i < FLOWER_COUNT; i++) {
    const t = (i / FLOWER_COUNT) * Math.PI * 2 - Math.PI / 2;
    const position: Vec3 = {
      x: Math.cos(t) * WREATH_RX,
      y: Math.sin(t) * WREATH_RY,
      z: Math.sin(t * 3) * 1.2,
    };
    const flower = buildFlower(
      position,
      Math.atan2(position.y, position.x),
      petalCount,
      rand
    );
    groups.push({
      points: flower.petals,
      color: palette.particle[i % palette.particle.length],
    });
    groups.push({ points: flower.center, color: palette.accent });
    groups.push({ points: flower.stem, color: palette.secondary });
  }

  return combineGroups(groups, rand, ctx.geometryBudget);
}

function buildDecoration(ctx: ShapeBuildContext): PointCloud {
  const rand = createRng(ctx.seed + 991);
  const points: Vec3[] = [];
  for (let i = 0; i < 240; i++) {
    const origin: Vec3 = {
      x: (rand() * 2 - 1) * 18,
      y: (rand() * 2 - 1) * 24,
      z: (rand() * 2 - 1) * 5,
    };
    const petal = rotateZ(samplePetal(4, 0.5, 0.22, rand), rand() * Math.PI * 2);
    points.push(...translate(petal, origin));
  }
  return combineGroups([{ points, color: ctx.palette.secondary }], rand, 2400);
}

export const twelveGodsProvider: ShapeProvider = {
  id: 'twelveGods',
  label: '十二花神',
  palette: PALETTES[0],
  defaultCopy: {
    title: '祝 {name1} 生日快乐',
    subtitle: '{name1} · 十二花神 · 生辰吉乐',
  },
  textAnchor: { position: { x: 0, y: 0, z: 2 }, maxWidth: 18, titleScale: 1 },
  bounds: {
    min: { x: -16, y: -25, z: -4 },
    max: { x: 16, y: 25, z: 4 },
  },
  buildGeometry,
  buildDecoration,
};
