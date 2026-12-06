import { describe, expect, it } from 'vitest';
import { shouldCaptureOnGesture } from '../src/core/camera/photoTrigger';

describe('shouldCaptureOnGesture', () => {
  it('进入 OK 手势时拍照', () => {
    expect(shouldCaptureOnGesture('none', 'ok')).toBe(true);
    expect(shouldCaptureOnGesture('open', 'ok')).toBe(true);
  });

  it('保持 OK 手势时不重复拍照', () => {
    expect(shouldCaptureOnGesture('ok', 'ok')).toBe(false);
  });

  it('离开 OK 手势时不拍照', () => {
    expect(shouldCaptureOnGesture('ok', 'none')).toBe(false);
    expect(shouldCaptureOnGesture('ok', 'open')).toBe(false);
  });

  it('其他手势都不触发拍照', () => {
    expect(shouldCaptureOnGesture('none', 'open')).toBe(false);
    expect(shouldCaptureOnGesture('none', 'fist')).toBe(false);
    expect(shouldCaptureOnGesture('none', 'one')).toBe(false);
  });
});
