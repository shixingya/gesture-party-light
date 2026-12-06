/** 手势判定的全部阈值，集中于此便于现场调试 */
export interface GestureConfig {
  /** 指尖与手掌基准点的距离小于该值视为弯曲 */
  curledThreshold: number;
  /** 指尖与手掌基准点的距离大于该值视为伸直 */
  extendedThreshold: number;
  /** 拇指的弯曲阈值（拇指活动范围更大） */
  thumbCurledThreshold: number;
  /** 判定握拳所需的最少弯曲手指数 */
  minCurledForFist: number;
  /** 拇指与食指尖距离小于该值视为捏合（OK 手势） */
  okPinchThreshold: number;
}

export const DEFAULT_GESTURE_CONFIG: GestureConfig = {
  curledThreshold: 0.12,
  extendedThreshold: 0.15,
  thumbCurledThreshold: 0.18,
  minCurledForFist: 3,
  okPinchThreshold: 0.07,
};