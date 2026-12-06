import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import * as vision from '@mediapipe/tasks-vision';
import App from '../src/App';
import { downloadPhoto } from '../src/core/camera/photoFile';

/** 手部关键点 */
type Point = { x: number; y: number; z: number };
/** 一帧检测结果：landmarks 是「手」的数组 */
type Frame = { landmarks: Point[][] };

/** OK 手势关键点：拇指与食指捏合成圈（食指弯曲），其余三指伸直 */
const { okLandmarks } = vi.hoisted(() => {
  const build = (): { x: number; y: number; z: number }[] => {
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
    return landmarks;
  };
  return { okLandmarks: build };
});

/** 手势桩件的控制入口 */
const control = (
  vision as unknown as {
    __control: {
      setFrames: (frames: Frame[] | null) => void;
      detections: () => number;
    };
  }
).__control;

// 手势链路在 jsdom 中没有真实模型，整段替换为桩实现
vi.mock('@mediapipe/tasks-vision', () => {
  const hand = okLandmarks();

  // 帧序列：null 表示持续保持当前姿势，否则每次检测消费一帧
  let frames: { landmarks: unknown[][] }[] | null = null;
  let detections = 0;

  return {
    __control: {
      /** 让接下来的检测按帧序列返回（空数组表示手离开画面） */
      setFrames: (next: { landmarks: unknown[][] }[] | null) => {
        frames = next;
      },
      /** 已执行的检测次数 */
      detections: () => detections,
    },
    FilesetResolver: {
      forVisionTasks: vi.fn(async () => ({})),
    },
    HandLandmarker: {
      createFromOptions: vi.fn(async () => ({
        detectForVideo: () => {
          detections += 1;
          return frames
            ? (frames.shift() ?? { landmarks: [] })
            : { landmarks: [hand] };
        },
        close: () => undefined,
      })),
    },
  };
});

/** 拍照过程的开关：用来模拟拍照时出错 */
const captureState = { shouldThrow: false };

// 拍照出错时不应该让整个应用崩溃
vi.mock('../src/core/camera/captureFrame', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../src/core/camera/captureFrame')>();
  return {
    ...actual,
    capturePhoto: (video: HTMLVideoElement, options?: unknown) => {
      if (captureState.shouldThrow) throw new Error('canvas failed');
      return actual.capturePhoto(video, options as never);
    },
  };
});

// 下载动作可被观测：验证「什么情况下才自动下载」
vi.mock('../src/core/camera/photoFile', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../src/core/camera/photoFile')>();
  return { ...actual, downloadPhoto: vi.fn(() => true) };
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
  // 默认持续保持 OK 手势
  control.setFrames(null);
  captureState.shouldThrow = false;
  vi.mocked(downloadPhoto).mockClear();
});

/** 渲染应用：包在 act 里等待手势链路的异步初始化完成 */
const mounted: { unmount: () => void }[] = [];

async function renderApp() {
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(<App />);
  });
  mounted.push(view);
  return view;
}

// 每个用例结束后立即卸载：否则上一个应用的手势循环还在跑，会抢走帧序列
afterEach(() => {
  while (mounted.length > 0) {
    mounted.pop()?.unmount();
  }
});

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

  it('手离开画面后再次比出 OK 手势能再拍一张', async () => {
    const { container } = await renderApp();

    await waitFor(() => {
      expect(container.querySelector('img[alt="本地照片 1"]')).not.toBeNull();
    });

    // 手离开画面：等待这一帧被识别，手势状态复位
    control.setFrames([{ landmarks: [] }]);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 120));
    });

    // 再次比出 OK 手势
    control.setFrames([{ landmarks: [okLandmarks()] }]);

    await waitFor(() => {
      expect(container.querySelector('img[alt="本地照片 2"]')).not.toBeNull();
    });
  });
});

describe('拍照的下载行为', () => {
  it('手势拍照只存入应用内相册，不自动下载', async () => {
    // 即使开启了「拍照同时下载」，手势拍照也不下载：
    // 浏览器会拦截没有用户点击触发的下载
    localStorage.setItem('gpl.photoAutoDownload.v1', 'true');
    // 画面里没有手：只有鼠标/键盘能触发拍照
    control.setFrames([{ landmarks: [] }]);
    const { container } = await renderApp();

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });

    expect(container.querySelector('img[alt="本地照片 1"]')).toBeNull();
    expect(vi.mocked(downloadPhoto)).not.toHaveBeenCalled();
  });

  it('按 K 键拍照会同时下载到本机', async () => {
    localStorage.setItem('gpl.photoAutoDownload.v1', 'true');
    control.setFrames([{ landmarks: [] }]);
    const { container } = await renderApp();

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k' }));
    });

    await waitFor(() => {
      expect(container.querySelector('img[alt="本地照片 1"]')).not.toBeNull();
    });
    expect(vi.mocked(downloadPhoto)).toHaveBeenCalledTimes(1);
  });

  it('拍照出错时给出提示，应用不崩溃', async () => {
    captureState.shouldThrow = true;
    control.setFrames([{ landmarks: [] }]);
    const { container } = await renderApp();

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k' }));
    });

    await waitFor(() => {
      expect(container.textContent).toContain('拍照失败');
    });
  });
});