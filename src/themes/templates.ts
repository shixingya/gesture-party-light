import type { SceneId } from '../types';

export interface CopyVariant {
  title: string;
  subtitle: string;
}

/** 每个场景内置 3 套文案，「伸 4 指」手势循环切换 */
export const COPY_VARIANTS: Record<SceneId, CopyVariant[]> = {
  twelveGods: [
    {
      title: '祝 {name1} 生日快乐',
      subtitle: '{name1} · 十二花神 · 生辰吉乐',
    },
    {
      title: '{name1} · 花神赐福',
      subtitle: '愿 {name1} 岁岁平安 · 年年有花开',
    },
    {
      title: '生辰吉乐 · 福满花间',
      subtitle: '祝 {name1} 生日快乐 · 十二花神共贺',
    },
  ],
  melody: [
    {
      title: '祝 {name1} 生日快乐',
      subtitle: '{name1} · Sweet Birthday · 甜甜的每一天',
    },
    {
      title: '{name1} · Sweet Sweet Birthday',
      subtitle: '愿 {name1} 的每一天都甜甜蜜蜜',
    },
    {
      title: '甜甜的生日 · 粉粉的心意',
      subtitle: '祝 {name1} 生日快乐 · 撒满星星的祝福',
    },
  ],
  wedding: [
    {
      title: '祝 {name1} & {name2} 百年好合',
      subtitle: '{name1} & {name2} · 婚礼派对 · 愿此生共赴白首',
    },
    {
      title: '祝 {name1} & {name2} 百年好合',
      subtitle: '{name1} & {name2} · 此生共赴白首 · 灯火可亲',
    },
    {
      title: '{name1} & {name2} · 婚礼派对',
      subtitle: '愿 {name1} 与 {name2} 幸福如约而至',
    },
  ],
};

/** 各场景的示例姓名，同时作为输入框的占位提示 */
export const DEFAULT_NAMES: Record<SceneId, { name1: string; name2: string }> = {
  twelveGods: { name1: '小星', name2: '' },
  melody: { name1: '小星', name2: '' },
  wedding: { name1: '小星', name2: '小月' },
};