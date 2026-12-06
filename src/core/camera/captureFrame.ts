/**
 * 摄像头画面拍照：把 video 当前帧导出成图片数据。
 *
 * 摄像头多为横置拍摄，照片按竖屏输出并做左右镜像，
 * 符合「自拍照片」的直觉，也更适合在相册里竖着看。
 */

export type PhotoFormat = 'image/png' | 'image/jpeg';

export interface CaptureFrameOptions {
  /** 导出格式，默认 PNG */
  format?: PhotoFormat;
  /** JPEG 质量（0~1） */
  quality?: number;
  /** 画布工厂，测试时注入桩件 */
  createCanvas?: () => HTMLCanvasElement;
}

/** 照片尺寸：横置摄像头输出竖屏，竖置摄像头保持原样 */
export function photoDimensions(
  videoWidth: number,
  videoHeight: number
): { width: number; height: number } {
  return videoWidth > videoHeight
    ? { width: videoHeight, height: videoWidth }
    : { width: videoWidth, height: videoHeight };
}

/**
 * 抓取视频当前帧并导出为图片数据 URL。
 *
 * 视频还没有画面（尺寸为 0、尚未播放）时返回 null，调用方据此放弃本次拍照。
 */
export function captureFrame(
  video: HTMLVideoElement,
  options: CaptureFrameOptions = {}
): string | null {
  return capturePhoto(video, options)?.dataUrl ?? null;
}

/** 一次拍照的结果：图片数据与照片尺寸 */
export interface CapturedPhoto {
  /** 图片数据 URL */
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * 抓取视频当前帧，导出为图片数据并带上照片尺寸。
 *
 * 视频还没有画面（尺寸为 0、尚未播放）时返回 null，调用方据此放弃本次拍照。
 */
export function capturePhoto(
  video: HTMLVideoElement,
  options: CaptureFrameOptions = {}
): CapturedPhoto | null {
  const videoWidth = video.videoWidth;
  const videoHeight = video.videoHeight;
  if (!videoWidth || !videoHeight) return null;

  const createCanvas =
    options.createCanvas ?? (() => document.createElement('canvas'));

  const source = createCanvas();
  source.width = videoWidth;
  source.height = videoHeight;
  const sourceContext = source.getContext('2d');
  if (!sourceContext) return null;
  sourceContext.drawImage(video, 0, 0, videoWidth, videoHeight);

  const { width, height } = photoDimensions(videoWidth, videoHeight);
  const output = createCanvas();
  output.width = width;
  output.height = height;
  const context = output.getContext('2d');
  if (!context) return null;

  context.save();
  if (videoWidth > videoHeight) {
    // 横置画面转成竖屏
    context.translate(width, 0);
    context.rotate(Math.PI / 2);
  }
  // 自拍视角：左右镜像
  context.translate(videoWidth, 0);
  context.scale(-1, 1);
  context.drawImage(source, 0, 0);
  context.restore();

  const format = options.format ?? 'image/png';
  const quality = options.quality ?? 0.92;
  return {
    dataUrl: output.toDataURL(format, quality),
    width,
    height,
  };
}