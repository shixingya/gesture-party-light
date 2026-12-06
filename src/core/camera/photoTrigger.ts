import type { GestureKind } from '../gesture/semantics';

/**
 * 是否应该在这一帧拍照。
 *
 * 采用「进入即拍」的边缘触发：捏出 OK 手势的瞬间拍一张，
 * 保持 OK 不再重复拍，松开后再次捏合可以再拍。
 */
export function shouldCaptureOnGesture(
  previous: GestureKind,
  current: GestureKind
): boolean {
  return current === 'ok' && previous !== 'ok';
}