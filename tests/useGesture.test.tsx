import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useGesture } from '../src/core/useGesture';
import type { HandLandmarks } from '../src/core/gesture/HandLandmarks';

/** 每次 detectForVideo 返回一帧，队列耗尽后返回「没有手」 */
const frames: { landmarks: unknown[][] }[] = [];

vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: {
    forVisionTasks: vi.fn(async () => ({})),
  },
  HandLandmarker: {
    createFromOptions: vi.fn(async () => ({
      detectForVideo: () => frames.shift() ?? { landmarks: [] },
      close: () => undefined,
    })),
  },
}));

// jsdom 不播放真实视频，手势循环需要 readyState >= 2 才会取帧
Object.defineProperty(HTMLVideoElement.prototype, 'readyState', {
  value: 2,
  configurable: true,
});
Object.defineProperty(HTMLVideoElement.prototype, 'srcObject', {
  value: null,
  writable: true,
  configurable: true,
});
Object.defineProperty(HTMLMediaElement.prototype, 'play', {
  value: () => Promise.resolve(),
  configurable: true,
});

// jsdom 没有摄像头，用桩件让手势链路真正跑起来
Object.defineProperty(navigator, 'mediaDevices', {
  configurable: true,
  value: {
    getUserMedia: vi.fn(async () => ({ getTracks: () => [] })),
  },
});

/** OK 手势：拇指与食指捏合成圈（食指弯曲），其余三指伸直 */
function okLandmarks(): HandLandmarks {
  const palmY = 0.5;
  const landmarks = new Array(21).fill(null).map(() => ({
    x: 0.5,
    y: palmY,
    z: 0,
  }));
  landmarks[0] = { x: 0.5, y: palmY + 0.2, z: 0 };
  landmarks[4] = { x: 0.48, y: palmY - 0.08, z: 0 };
  landmarks[8] = { x: 0.52, y: palmY - 0.08, z: 0 };
  landmarks[9] = { x: 0.5, y: palmY, z: 0 };
  landmarks[12] = { x: 0.5, y: palmY - 0.3, z: 0 };
  landmarks[16] = { x: 0.5, y: palmY - 0.3, z: 0 };
  landmarks[20] = { x: 0.5, y: palmY - 0.3, z: 0 };
  return landmarks as HandLandmarks;
}

beforeEach(() => {
  frames.length = 0;
});

describe('useGesture', () => {
  it('检测到手时回报识别出的手势语义', async () => {
    frames.push({ landmarks: [okLandmarks()] });
    const onGesture = vi.fn();
    const videoRef = { current: document.createElement('video') };

    const { unmount } = renderHook(() =>
      useGesture({ videoRef, onGesture, enabled: true })
    );

    await waitFor(() => {
      expect(onGesture).toHaveBeenCalled();
    });
    expect(onGesture.mock.calls[0][0]).toBe('ok');
    unmount();
  });

  it('手离开画面时回报 none，让上层能复位手势状态', async () => {
    frames.push({ landmarks: [] });
    const onGesture = vi.fn();
    const videoRef = { current: document.createElement('video') };

    const { unmount } = renderHook(() =>
      useGesture({ videoRef, onGesture, enabled: true })
    );

    await waitFor(() => {
      expect(onGesture).toHaveBeenCalledWith('none', expect.any(Array));
    });
    unmount();
  });
});
