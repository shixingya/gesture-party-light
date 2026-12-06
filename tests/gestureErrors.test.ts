import { describe, it, expect } from 'vitest';
import { describeGestureError } from '../src/core/gesture/gestureErrors';

describe('手势错误文案', () => {
  it('权限被拒绝时给出中文提示', () => {
    const error = new DOMException('Permission denied', 'NotAllowedError');
    expect(describeGestureError(error)).toBe('摄像头权限被拒绝');
  });

  it('没有摄像头时给出中文提示', () => {
    const error = new DOMException(
      'Requested device not found',
      'NotFoundError'
    );
    expect(describeGestureError(error)).toBe('未找到摄像头');
  });

  it('摄像头被占用时给出中文提示', () => {
    const error = new DOMException('Could not start video source', 'NotReadableError');
    expect(describeGestureError(error)).toBe('摄像头被其他程序占用');
  });

  it('错误文案中不残留英文原始描述', () => {
    const error = new DOMException('Permission denied', 'NotAllowedError');
    expect(describeGestureError(error)).not.toMatch(/[A-Za-z]/);
  });

  it('未知媒体错误回落到通用中文提示', () => {
    const error = new DOMException('Something went wrong', 'WeirdError');
    expect(describeGestureError(error)).toBe('手势不可用');
  });

  it('应用自身的错误保留原有中文描述', () => {
    expect(describeGestureError(new Error('缺少视频元素'))).toBe('缺少视频元素');
  });

  it('非 Error 值也能得到中文文案', () => {
    expect(describeGestureError('boom')).toBe('手势不可用');
  });

  it('非安全上下文引发的 TypeError 不透出英文原文', () => {
    const error = new TypeError(
      "Cannot read properties of undefined (reading 'getUserMedia')"
    );
    expect(describeGestureError(error)).toBe('手势不可用');
    expect(describeGestureError(error)).not.toMatch(/[A-Za-z]/);
  });

  it('应用自己抛出的中文提示原样保留', () => {
    const message = '当前页面不是安全上下文（http），浏览器已禁用摄像头；请用 https 访问';
    expect(describeGestureError(new Error(message))).toBe(message);
  });

  it('与摄像头无关的 TypeError 保留原始描述，便于排查', () => {
    const error = new TypeError(
      "Cannot read properties of undefined (reading 'foo')"
    );
    expect(describeGestureError(error)).toBe(error.message);
  });
});
