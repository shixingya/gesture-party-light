/**
 * 手势判定的全部阈值，集中于此便于现场调试。
 *
 * 所有阈值都是「相对手掌尺度」的比值，而不是固定的归一化距离：
 * MediaPipe 输出的是归一化坐标，手离摄像头远近时同一个手势的坐标差会整体放大或缩小，
 * 用固定阈值会导致手一远就全部识别不出来。这里统一以手掌长度（腕点到掌根的距离）
 * 为基准做归一化，让判定与手的远近无关。
 */
export interface GestureConfig {
  /** 指尖到掌根的距离 / 手掌长度，小于该比值视为弯曲 */
  curledRatio: number;
  /** 指尖到掌根的距离 / 手掌长度，大于该比值视为伸直 */
  extendedRatio: number;
  /** 拇指尖到掌根的距离 / 手掌长度，小于该比值视为拇指收拢（拇指活动范围更大） */
  thumbCurledRatio: number;
  /** 判定握拳所需的最少弯曲手指数 */
  minCurledForFist: number;
  /** 拇指尖与食指尖的距离 / 手掌长度，小于该比值视为捏合（OK 手势） */
  okPinchRatio: number;
}

export const DEFAULT_GESTURE_CONFIG: GestureConfig = {
  curledRatio: 0.6,
  extendedRatio: 0.75,
  thumbCurledRatio: 0.9,
  minCurledForFist: 3,
  okPinchRatio: 0.35,
};
