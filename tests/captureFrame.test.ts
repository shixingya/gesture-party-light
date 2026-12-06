import { describe, expect, it } from 'vitest';
import { captureFrame, capturePhoto, photoDimensions } from '../src/core/camera/captureFrame';

interface ContextCall {
  op: string;
  args: number[];
}

interface CanvasStub {
  canvas: HTMLCanvasElement;
  calls: ContextCall[];
  dataUrlArgs: unknown[];
}

function createCanvasStub(dataUrl = 'data:image/png;base64,STUB'): CanvasStub {
  const calls: ContextCall[] = [];
  const dataUrlArgs: unknown[] = [];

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

function fakeVideo(videoWidth: number, videoHeight: number): HTMLVideoElement {
  return { videoWidth, videoHeight } as HTMLVideoElement;
}

describe('photoDimensions', () => {
  it('横置摄像头输出竖屏尺寸', () => {
    expect(photoDimensions(640, 480)).toEqual({ width: 480, height: 640 });
  });

  it('竖屏摄像头保持原尺寸', () => {
    expect(photoDimensions(480, 640)).toEqual({ width: 480, height: 640 });
  });
});

describe('capturePhoto', () => {
  it('返回图片数据与照片尺寸', () => {
    const stub = createCanvasStub();

    const shot = capturePhoto(fakeVideo(640, 480), {
      createCanvas: () => stub.canvas,
    });

    expect(shot).toEqual({
      dataUrl: 'data:image/png;base64,STUB',
      width: 480,
      height: 640,
    });
  });

  it('视频没有画面时返回 null', () => {
    const stub = createCanvasStub();

    expect(
      capturePhoto(fakeVideo(0, 0), { createCanvas: () => stub.canvas })
    ).toBeNull();
  });
});

describe('captureFrame', () => {
  it('视频没有画面时返回 null，不抛异常', () => {
    const { canvas } = createCanvasStub();
    expect(
      captureFrame(fakeVideo(0, 0), { createCanvas: () => canvas })
    ).toBeNull();
  });

  it('横置摄像头输出竖屏尺寸的照片', () => {
    const stub = createCanvasStub();
    captureFrame(fakeVideo(640, 480), {
      createCanvas: () => stub.canvas,
    });

    expect(stub.canvas.width).toBe(480);
    expect(stub.canvas.height).toBe(640);
  });

  it('本来就是竖屏的视频保持原尺寸', () => {
    const stub = createCanvasStub();
    captureFrame(fakeVideo(480, 640), {
      createCanvas: () => stub.canvas,
    });

    expect(stub.canvas.width).toBe(480);
    expect(stub.canvas.height).toBe(640);
  });

  it('把视频画面画进画布并返回图片数据', () => {
    const stub = createCanvasStub();
    const result = captureFrame(fakeVideo(640, 480), {
      createCanvas: () => stub.canvas,
    });

    expect(result).toBe('data:image/png;base64,STUB');
    expect(stub.calls.some((call) => call.op === 'drawImage')).toBe(true);
  });

  it('按请求的格式与质量导出图片', () => {
    const stub = createCanvasStub();
    captureFrame(fakeVideo(640, 480), {
      createCanvas: () => stub.canvas,
      format: 'image/jpeg',
      quality: 0.8,
    });

    expect(stub.dataUrlArgs[0]).toEqual(['image/jpeg', 0.8]);
  });

  it('自拍视角：画面左右镜像', () => {
    const stub = createCanvasStub();
    captureFrame(fakeVideo(640, 480), {
      createCanvas: () => stub.canvas,
    });

    const scales = stub.calls.filter((call) => call.op === 'scale');
    expect(scales.length).toBeGreaterThan(0);
    expect(scales[0].args[0]).toBeLessThan(0);
  });
});
