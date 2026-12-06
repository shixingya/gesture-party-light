import { describe, expect, it } from 'vitest';
import {
  MAX_PHOTO_EDGE,
  captureFrame,
  capturePhoto,
} from '../src/core/camera/captureFrame';

interface ContextCall {
  op: string;
  args: number[];
}

interface CanvasStub {
  canvas: HTMLCanvasElement;
  calls: ContextCall[];
  dataUrlArgs: unknown[][];
}

function createCanvasStub(dataUrl = 'data:image/png;base64,STUB'): CanvasStub {
  const calls: ContextCall[] = [];
  const dataUrlArgs: unknown[][] = [];

  const context = {
    save: () => calls.push({ op: 'save', args: [] }),
    restore: () => calls.push({ op: 'restore', args: [] }),
    translate: (x: number, y: number) =>
      calls.push({ op: 'translate', args: [x, y] }),
    rotate: (angle: number) => calls.push({ op: 'rotate', args: [angle] }),
    scale: (x: number, y: number) => calls.push({ op: 'scale', args: [x, y] }),
    drawImage: () => calls.push({ op: 'drawImage', args: [] }),
  };

  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    toDataURL: (...args: unknown[]) => {
      dataUrlArgs.push(args);
      return dataUrl;
    },
  } as unknown as HTMLCanvasElement;

  return { canvas, calls, dataUrlArgs };
}

function fakeVideo(
  videoWidth: number,
  videoHeight: number,
  readyState = 4
): HTMLVideoElement {
  return { videoWidth, videoHeight, readyState } as unknown as HTMLVideoElement;
}

describe('capturePhoto', () => {
  it('视频没有画面时返回 null，不抛异常', () => {
    const stub = createCanvasStub();
    expect(
      capturePhoto(fakeVideo(0, 0), { createCanvas: () => stub.canvas })
    ).toBeNull();
  });

  it('视频尚未出帧（readyState < 2）时返回 null', () => {
    const stub = createCanvasStub();
    expect(
      capturePhoto(fakeVideo(640, 480, 1), { createCanvas: () => stub.canvas })
    ).toBeNull();
  });

  it('照片保持视频本身的朝向与尺寸，不做旋转', () => {
    const stub = createCanvasStub();

    const shot = capturePhoto(fakeVideo(640, 480), {
      createCanvas: () => stub.canvas,
    });

    expect(shot?.width).toBe(640);
    expect(shot?.height).toBe(480);
    expect(stub.calls.some((call) => call.op === 'rotate')).toBe(false);
  });

  it('照片与预览一致，不做左右镜像', () => {
    const stub = createCanvasStub();

    capturePhoto(fakeVideo(640, 480), { createCanvas: () => stub.canvas });

    const scales = stub.calls.filter((call) => call.op === 'scale');
    expect(scales.every((call) => (call.args[0] ?? 1) > 0)).toBe(true);
  });

  it('长边超过上限时按比例缩小', () => {
    const stub = createCanvasStub();

    const shot = capturePhoto(fakeVideo(1920, 1080), {
      createCanvas: () => stub.canvas,
    });

    expect(shot?.width).toBe(MAX_PHOTO_EDGE);
    expect(shot?.height).toBe(608);
  });

  it('短边不超过上限时保持原始尺寸', () => {
    const stub = createCanvasStub();

    const shot = capturePhoto(fakeVideo(640, 480), {
      createCanvas: () => stub.canvas,
    });

    expect(shot?.width).toBe(640);
    expect(shot?.height).toBe(480);
  });

  it('把视频画面画进画布并返回图片数据', () => {
    const stub = createCanvasStub();
    const shot = capturePhoto(fakeVideo(640, 480), {
      createCanvas: () => stub.canvas,
    });

    expect(shot?.dataUrl).toBe('data:image/png;base64,STUB');
    expect(stub.calls.some((call) => call.op === 'drawImage')).toBe(true);
  });

  it('默认导出 JPEG，避免照片占用过多空间', () => {
    const stub = createCanvasStub();

    capturePhoto(fakeVideo(640, 480), { createCanvas: () => stub.canvas });

    expect(stub.dataUrlArgs[0][0]).toBe('image/jpeg');
  });

  it('按请求的格式与质量导出图片', () => {
    const stub = createCanvasStub();
    capturePhoto(fakeVideo(640, 480), {
      createCanvas: () => stub.canvas,
      format: 'image/png',
      quality: 0.8,
    });

    expect(stub.dataUrlArgs[0]).toEqual(['image/png', 0.8]);
  });
});

describe('captureFrame', () => {
  it('只返回图片数据 URL', () => {
    const stub = createCanvasStub();

    const result = captureFrame(fakeVideo(640, 480), {
      createCanvas: () => stub.canvas,
    });

    expect(result).toBe('data:image/png;base64,STUB');
  });

  it('视频没有画面时返回 null', () => {
    const stub = createCanvasStub();
    expect(
      captureFrame(fakeVideo(0, 0), { createCanvas: () => stub.canvas })
    ).toBeNull();
  });
});
