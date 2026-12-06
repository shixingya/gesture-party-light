import { describe, it, expect, vi } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import App from '../src/App';

// 手势链路在 jsdom 中没有真实模型，整段替换为桩实现
vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: {
    forVisionTasks: vi.fn(async () => ({})),
  },
  HandLandmarker: {
    createFromOptions: vi.fn(async () => ({
      detectForVideo: () => ({ landmarks: [] }),
      close: () => undefined,
    })),
  },
}));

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