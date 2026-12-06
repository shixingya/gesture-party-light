/** MediaPipe 手部关键点（归一化坐标） */
export interface Landmark {
  x: number;
  y: number;
  z: number;
}

/** 一只手共 21 个关键点 */
export type HandLandmarks = Landmark[];

export const LANDMARK_INDEX = {
  wrist: 0,
  thumbTip: 4,
  indexTip: 8,
  middleTip: 12,
  ringTip: 16,
  pinkyTip: 20,
  palmBase: 9,
} as const;