export type SceneId = 'twelveGods' | 'melody' | 'wedding';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** 点阵：几何与文字共用的粒子目标结构 */
export interface PointCloud {
  positions: Float32Array;
  colors: Float32Array;
  count: number;
  /** 每点的粒子尺寸提示（可选，缺省时使用系统默认值） */
  sizes?: Float32Array;
}

export interface Palette {
  id: string;
  label: string;
  primary: string;
  secondary: string;
  accent: string;
  /** 粒子主色序列，按顺序分配给粒子 */
  particle: string[];
  /** 该场景的建议 bloom 强度 */
  bloom: number;
}

export type Quality = 'low' | 'medium' | 'high';

export interface AppConfig {
  sceneId: SceneId;
  name1: string;
  name2: string;
  titleOverride: string;
  subtitleOverride: string;
  showSubtitle: boolean;
  fontScale: number;
  paletteId: string;
  /** 用户是否显式指定过配色：锁定后切换场景不再跟随场景配色 */
  paletteLocked: boolean;
  customPalette: string | null;
  bloomStrength: number;
  quality: Quality;
}

/** 意图层：手势与鼠标都只写这里，渲染层只读这里 */
export interface Intent {
  /** 0 = 星尘散开，1 = 聚合成灯牌 */
  morphStrength: number;
  /** 绝对角度（非增量） */
  rotation: { x: number; y: number };
  /** 画面平移 */
  pan: { x: number; y: number };
  /** 0.8 ~ 1.6，作用于相机距离 */
  zoom: number;
  sceneIndex: number;
  petalRain: boolean;
  /** 触发计数，递增去重 */
  fireworks: number;
  showText: boolean;
  /** 入场动画重播计数 */
  presetReplay: number;
}
