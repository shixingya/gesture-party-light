import { LANDMARK_INDEX, type HandLandmarks } from './HandLandmarks';
import type { GestureConfig } from './gestureConfig';

export type GestureKind =
  | 'none'
  | 'fist'
  | 'open'
  | 'one'
  | 'two'
  | 'three'
  | 'four'
  | 'ok';

/** 手掌尺度的下限，防止关键点重合时除以 0 */
const MIN_HAND_SCALE = 0.02;

/**
 * 由 21 个手部关键点判定手势语义（与 MediaPipe SDK 解耦）。
 *
 * 判定顺序（与基线项目一致）：先判 OK，再判 1/2/3/4 指，然后判握拳，最后判张开手掌。
 * 这样同一帧里多种语义不会打架：伸食指时即使其余手指收拢也判为 'one'。
 *
 * 所有距离都会先除以手掌长度（腕点到掌根的距离）换成比值，
 * 因此手离摄像头远近时判定结果保持一致。
 */
export function classifyGesture(
  lm: HandLandmarks,
  cfg: GestureConfig
): GestureKind {
  if (!lm || lm.length !== 21) return 'none';

  const palmBase = lm[LANDMARK_INDEX.palmBase];
  const wrist = lm[LANDMARK_INDEX.wrist];
  // 手掌长度：所有距离都以它为基准做归一化
  const handScale = Math.max(
    MIN_HAND_SCALE,
    Math.hypot(palmBase.x - wrist.x, palmBase.y - wrist.y)
  );

  const palmY = palmBase.y;
  /** 指尖到掌根的纵向距离，除以手掌长度得到比值 */
  const ratio = (index: number): number =>
    Math.abs(lm[index].y - palmY) / handScale;

  const indexExtended = ratio(LANDMARK_INDEX.indexTip) > cfg.extendedRatio;
  const middleExtended = ratio(LANDMARK_INDEX.middleTip) > cfg.extendedRatio;
  const ringExtended = ratio(LANDMARK_INDEX.ringTip) > cfg.extendedRatio;
  const pinkyExtended = ratio(LANDMARK_INDEX.pinkyTip) > cfg.extendedRatio;

  const indexCurled = ratio(LANDMARK_INDEX.indexTip) < cfg.curledRatio;
  const middleCurled = ratio(LANDMARK_INDEX.middleTip) < cfg.curledRatio;
  const ringCurled = ratio(LANDMARK_INDEX.ringTip) < cfg.curledRatio;
  const pinkyCurled = ratio(LANDMARK_INDEX.pinkyTip) < cfg.curledRatio;

  const thumbRatio = ratio(LANDMARK_INDEX.thumbTip);
  const thumbCurled = thumbRatio < cfg.thumbCurledRatio;
  const thumbExtended = thumbRatio > cfg.thumbCurledRatio;

  // OK 手势：拇指与食指捏合成圈，食指弯曲贴向拇指，其余三指伸直
  // （捏合是强特征，必须先于伸指与张开判定，否则会被判成 'four' 或 'open'）
  const pinchRatio =
    Math.hypot(
      lm[LANDMARK_INDEX.thumbTip].x - lm[LANDMARK_INDEX.indexTip].x,
      lm[LANDMARK_INDEX.thumbTip].y - lm[LANDMARK_INDEX.indexTip].y
    ) / handScale;
  if (
    pinchRatio < cfg.okPinchRatio &&
    !indexExtended &&
    middleExtended &&
    ringExtended &&
    pinkyExtended
  ) {
    return 'ok';
  }

  // 四指伸直、拇指收拢
  if (indexExtended && middleExtended && ringExtended && pinkyExtended && !thumbExtended) {
    return 'four';
  }
  // 三指伸直
  if (indexExtended && middleExtended && ringExtended && !pinkyExtended) {
    return 'three';
  }
  // 食指与中指伸直
  if (indexExtended && middleExtended && !ringExtended && !pinkyExtended) {
    return 'two';
  }
  // 仅食指伸直
  if (indexExtended && !middleExtended && !ringExtended && !pinkyExtended) {
    return 'one';
  }

  const curledCount = [indexCurled, middleCurled, ringCurled, pinkyCurled].filter(
    Boolean
  ).length;

  // 握拳：至少三指弯曲且拇指收拢
  if (curledCount >= cfg.minCurledForFist && thumbCurled) {
    return 'fist';
  }

  // 张开手掌：四指伸直且拇指伸直
  const extendedCount = [
    indexExtended,
    middleExtended,
    ringExtended,
    pinkyExtended,
  ].filter(Boolean).length;
  if (extendedCount >= 4 && thumbExtended) {
    return 'open';
  }

  return 'none';
}
