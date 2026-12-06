import '@testing-library/jest-dom/vitest';

/**
 * jsdom 不实现 canvas 2D 上下文，文字采样会直接抛错。
 *
 * 这里提供一个最小可用的桩件，只实现文字采样用到的接口：
 * 测量、绘制与取像素。返回的像素全透明，文字采样结果为空点阵，
 * 足以让组件级测试跑通，又不会伪造真实字形。
 */
const context2d = {
  font: '',
  fillStyle: '',
  textAlign: '',
  textBaseline: '',
  measureText: (text: string) => ({
    width: text.length * 20,
    actualBoundingBoxAscent: 120,
    actualBoundingBoxDescent: 40,
  }),
  fillText: () => undefined,
  clearRect: () => undefined,
  save: () => undefined,
  restore: () => undefined,
  translate: () => undefined,
  rotate: () => undefined,
  scale: () => undefined,
  drawImage: () => undefined,
  getImageData: (_x: number, _y: number, width: number, height: number) => ({
    data: new Uint8ClampedArray(width * height * 4),
    width,
    height,
  }),
} as unknown as CanvasRenderingContext2D;

HTMLCanvasElement.prototype.getContext = function getContext(
  contextId: string
): CanvasRenderingContext2D | null {
  if (contextId === '2d') return context2d;
  return null;
} as unknown as HTMLCanvasElement['getContext'];

HTMLCanvasElement.prototype.toDataURL = function toDataURL(): string {
  return 'data:image/png;base64,TEST';
};
