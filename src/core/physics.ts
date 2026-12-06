export interface MorphParams {
  /** 聚合态（灯牌）的弹簧刚度 */
  gravityStrength: number;
  /** 散开态（星尘）的弹簧刚度 */
  explosionStrength: number;
  /** 每帧速度阻尼系数 */
  damping: number;
  /** Brown 抖动幅度 */
  brownian: number;
}

export const DEFAULT_MORPH_PARAMS: MorphParams = {
  gravityStrength: 0.12,
  explosionStrength: 0.05,
  damping: 0.9,
  brownian: 0.03,
};

const MIN_DISTANCE = 0.01;
const MAX_FRAME_STEP = 4;

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/**
 * 更新 morph 粒子的位置与速度。
 *
 * 目标点在「散开目标」与「几何目标」之间按 morphStrength 线性插值：
 * morphStrength = 1 完全聚合成灯牌，= 0 完全散开成星尘。
 * 拉回力为弹簧模型（与距离成正比），保证粒子真正收敛到目标而不是绕着目标公转。
 */
export function updateMorphParticles(
  positions: Float32Array,
  velocities: Float32Array,
  targets: Float32Array,
  explosionTargets: Float32Array,
  activeCount: number,
  morphStrength: number,
  dt: number,
  params: MorphParams,
  rand: () => number
): void {
  const blend = clamp(morphStrength, 0, 1);
  // 以 60fps 为一帧做归一化，保证不同刷新率下的观感一致
  const step = clamp(dt * 60, 0, MAX_FRAME_STEP);
  const stiffness =
    params.gravityStrength * blend + params.explosionStrength * (1 - blend);
  const count = Math.min(activeCount, Math.floor(positions.length / 3));

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const x = positions[i3];
    const y = positions[i3 + 1];
    const z = positions[i3 + 2];

    const targetX =
      explosionTargets[i3] + (targets[i3] - explosionTargets[i3]) * blend;
    const targetY =
      explosionTargets[i3 + 1] +
      (targets[i3 + 1] - explosionTargets[i3 + 1]) * blend;
    const targetZ =
      explosionTargets[i3 + 2] +
      (targets[i3 + 2] - explosionTargets[i3 + 2]) * blend;

    const dx = targetX - x;
    const dy = targetY - y;
    const dz = targetZ - z;
    const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);

    if (distance > MIN_DISTANCE) {
      const gain = Math.min(1, distance / 2) * stiffness * step;
      velocities[i3] += dx * gain;
      velocities[i3 + 1] += dy * gain;
      velocities[i3 + 2] += dz * gain;
    }

    const jitter = params.brownian * step;
    velocities[i3] += (rand() - 0.5) * jitter;
    velocities[i3 + 1] += (rand() - 0.5) * jitter;
    velocities[i3 + 2] += (rand() - 0.5) * jitter;

    velocities[i3] *= params.damping;
    velocities[i3 + 1] *= params.damping;
    velocities[i3 + 2] *= params.damping;

    positions[i3] += velocities[i3] * step;
    positions[i3 + 1] += velocities[i3 + 1] * step;
    positions[i3 + 2] += velocities[i3 + 2] * step;
  }
}
