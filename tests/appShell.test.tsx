import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import App from '../src/App';

// 手势链路在 jsdom 中没有真实模型，整段替换为桩实现
vi.mock('@mediapipe/tasks-vision', () => {
  // OK 手势：拇指与食指捏合，其余三指伸直
  const palmY = 0.5;
  const landmarks = new Array(21).fill(null).map(() => ({
    x: 0.5,
    y: palmY,
    z: 0,
  }));
  landmarks[0] = { x: 0.5, y: palmY + 0.2, z: 0 };
  landmarks[4] = { x: 0.495, y: palmY - 0.2, z: 0 };
  landmarks[8] = { x: 0.505, y: palmY - 0.2, z: 0 };
  landmarks[9] = { x: 0.5, y: palmY, z: 0 };
  landmarks[12] = { x: 0.5, y: palmY - 0.3, z: 0 };
  landmarks[16] = { x: 0.5, y: palmY - 0.3, z: 0 };
  landmarks[20] = { x: 0.5, y: palmY - 0.3, z: 0 };

  return {
    FilesetResolver: {
      forVisionTasks: vi.fn(async () => ({})),
    },
    HandLandmarker: {
      createFromOptions: vi.fn(async () => ({
        detectForVideo: () => ({ landmarks: [landmarks] }),
        close: () => undefined,
      })),
    },
  };
});

// jsdom 不播放真实视频，手势循环需要 readyState >= 2 才会取帧
Object.defineProperty(HTMLVideoElement.prototype, 'readyState', {
  value: 2,
  configurable: true,
});
Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', {
  value: 640,
  configurable: true,
});
Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', {
  value: 480,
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

beforeEach(() => {
  // 关掉自动下载，避免测试触发 jsdom 的导航告警
  localStorage.setItem('gpl.photoAutoDownload.v1', 'false');
});

/** 渲染应用：包在 act 里等待手势链路的异步初始化完成 */
async function renderApp() {
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(<App />);
  });
  return view;
}

describe('演出模式', () => {
  it('隐藏界面时摄像头预览与状态条不可见', async () => {
    const { container } = await renderApp();

    const video = container.querySelector('video');
    const statusBar = container.querySelector('[data-testid="status-bar"]');
    expect(video).not.toBeNull();
    expect(statusBar).not.toBeNull();
    expect(video?.className).not.toContain('hidden');
    expect(statusBar?.className).not.toContain('hidden');

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' }));
    });

    await waitFor(() => {
      expect(container.querySelector('video')?.className).toContain('hidden');
      expect(container.querySelector('[data-testid="status-bar"]')?.className).toContain(
        'hidden'
      );
    });
  });

  it('摄像头元素始终保留在 DOM 中，手势链路不受隐藏影响', async () => {
    const { container } = await renderApp();

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'h' }));
    });

    await waitFor(() => {
      expect(container.querySelector('video')?.className).toContain('hidden');
    });
    expect(container.querySelector('video')).not.toBeNull();
  });
});

describe('OK 手势拍照', () => {
  it('识别到 OK 手势后拍下一张照片并存入本地相册', async () => {
    const { container } = await renderApp();

    await waitFor(() => {
      expect(container.querySelector('img[alt="本地照片 1"]')).not.toBeNull();
    });
  });

  it('持续保持 OK 手势不会重复拍照', async () => {
    const { container } = await renderApp();

    await waitFor(() => {
      expect(container.querySelector('img[alt="本地照片 1"]')).not.toBeNull();
    });
    expect(container.querySelector('img[alt="本地照片 2"]')).toBeNull();
  });
});