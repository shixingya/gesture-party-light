import type { Quality } from '../types';

export const UI_COPY = {
  appName: '星愿灯牌',
  scenes: '场景',
  copy: '文案',
  style: '样式',
  performance: '演出',
  presets: '预设',
  name1: '姓名1',
  name2: '姓名2',
  titleOverride: '主标题文案',
  subtitleOverride: '副标题文案',
  showSubtitle: '显示副标题',
  fontScale: '字号',
  palette: '主题色',
  bloom: '辉光强度',
  quality: '粒子密度',
  variants: '文案变体',
  fullscreen: '全屏演出',
  replay: '重播入场',
  hideUi: '隐藏 UI',
  savePreset: '保存预设',
  myPresets: '我的预设',
  presetName: '预设名称',
  photos: '本地相册',
  photoAutoDownload: '键盘拍照时同时下载到本机',
  applyPreset: '套用',
  deletePreset: '删除',
  gestureOn: '手势：开',
  gestureOff: '手势：关',
  placeholderTitle: '留空则使用场景模板',
  placeholderSubtitle: '留空则使用场景模板',
} as const;

export const QUALITY_LABELS: Record<Quality, string> = {
  low: '低',
  medium: '中',
  high: '高',
};

export const STATUS_LABELS = {
  idle: '手势未启动',
  loading: '正在载入手势模型',
  active: '手势已就绪',
  error: '手势不可用',
} as const;