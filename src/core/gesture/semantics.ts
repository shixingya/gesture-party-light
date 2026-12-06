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

/**
 * 由 21 个手部关键点判定手势语义（与 MediaPipe SDK 解耦）。
 *
 * 判定顺序（与基线项目一致）：先判 OK，再判 1/2/3/4 指，然后判握拳，最后判张开手掌。
 * 这样同一帧里多种语义不会打架：伸食指时即使其余手指收拢也判为 'one'。
 */
export function classifyGesture(
  lm: HandLandmarks,
  cfg: GestureConfig
): GestureKind {
  if (!lm || lm.length !== 21) return 'none';

  const palmY = lm[LANDMARK_INDEX.palmBase].y;
  const distance = (index: number): number =>
    Math.abs(lm[index].y - palmY);

  const indexExtended = distance(LANDMARK_INDEX.indexTip) > cfg.extendedThreshold;
  const middleExtended = distance(LANDMARK_INDEX.middleTip) > cfg.extendedThreshold;
  const ringExtended = distance(LANDMARK_INDEX.ringTip) > cfg.extendedThreshold;
  const pinkyExtended = distance(LANDMARK_INDEX.pinkyTip) > cfg.extendedThreshold;

  const indexCurled = distance(LANDMARK_INDEX.indexTip) < cfg.curledThreshold;
  const middleCurled = distance(LANDMARK_INDEX.middleTip) < cfg.curledThreshold;
  const ringCurled = distance(LANDMARK_INDEX.ringTip) < cfg.curledThreshold;
  const pinkyCurled = distance(LANDMARK_INDEX.pinkyTip) < cfg.curledThreshold;

  const thumbDistance = distance(LANDMARK_INDEX.thumbTip);
  const thumbCurled = thumbDistance < cfg.thumbCurledThreshold;
  const thumbExtended = thumbDistance > cfg.thumbCurledThreshold;

  // OK 手势：拇指与食指捏合成圈，其余三指伸直
  // （捏合是强特征，必须先于伸指与张开判定，否则会被判成 'four' 或 'open'）
  const pinchDistance = Math.hypot(
    lm[LANDMARK_INDEX.thumbTip].x - lm[LANDMARK_INDEX.indexTip].x,
    lm[LANDMARK_INDEX.thumbTip].y - lm[LANDMARK_INDEX.indexTip].y
  );
  if (
    pinchDistance < cfg.okPinchThreshold &&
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