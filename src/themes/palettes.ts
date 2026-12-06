import type { Palette } from '../types';

/** 十二月花神代表色：正月梅花 → 十二月水仙 */
export const TWELVE_MONTH_COLORS = [
  '#F7C6D8',
  '#FFD1DC',
  '#FF9EC4',
  '#FF6FA5',
  '#FF4D6D',
  '#FF7EB3',
  '#7FD6A2',
  '#FFD75E',
  '#FFE9A8',
  '#FF9CC0',
  '#FFA94D',
  '#FFF3C4',
];

/** 十二月花神名目 */
export const TWELVE_MONTH_FLOWERS = [
  '梅花',
  '杏花',
  '桃花',
  '牡丹',
  '石榴花',
  '荷花',
  '兰草',
  '桂花',
  '菊花',
  '芙蓉',
  '橘子',
  '水仙',
];

export const PALETTES: Palette[] = [
  {
    id: 'twelveGods',
    label: '十二花神',
    primary: '#FF6FA5',
    secondary: '#FFD1DC',
    accent: '#FFE9A8',
    particle: TWELVE_MONTH_COLORS,
    bloom: 2.4,
  },
  {
    id: 'melody',
    label: '美乐蒂',
    primary: '#FF8FC7',
    secondary: '#FFF5FA',
    accent: '#A8D8EA',
    particle: ['#FF8FC7', '#FFF5FA', '#A8D8EA', '#FFE9A8'],
    bloom: 2.2,
  },
  {
    id: 'wedding',
    label: '婚礼',
    primary: '#FFF8F0',
    secondary: '#E8C87A',
    accent: '#F3D6DA',
    particle: ['#FFF8F0', '#E8C87A', '#F3D6DA', '#CFE6DC'],
    bloom: 1.8,
  },
];

export function getPalette(id: string): Palette {
  return PALETTES.find((palette) => palette.id === id) ?? PALETTES[0];
}
