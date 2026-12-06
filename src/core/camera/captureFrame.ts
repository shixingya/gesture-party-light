/**
 * 摄像头画面拍照：把 video 当前帧导出成图片数据。
 *
 * 照片保持视频本身的朝向与内容（不旋转、不镜像），
 * 与屏幕上看到的预览完全一致，避免拍出来的照片横躺或左右反了。
 */

/** 照片长边像素上限：超过时按比例缩小，控制单张照片的体积 */
export const MAX_PHOTO_EDGE = 1080;

export type PhotoFormat = 'image/png' | 'image/jpeg';

export interface CaptureFrameOptions {
  /** 导出格式，默认 JPEG（体积远小于 PNG，够看即可） */
  format?: PhotoFormat;
  /** JPEG 质量（0~1） */
  quality?: number;
  /** 画布工厂，测试时注入桩件 */
  createCanvas?: () => HTMLCanvasElement;
}

/** 一次拍照的结果：图片数据与照片尺寸 */
export interface CapturedPhoto {
  /** 图片数据 URL */
  dataUrl: string;
  width: number;
  height: number;
}

/** 视频已有当前帧的最低 readyState（HAVE_CURRENT_DATA） */
const HAVE_CURRENT_DATA = 2;

/** 按长边上限等比缩放后的照片尺寸 */
export function photoDimensions(
  videoWidth: number,
  videoHeight: number
): { width: number; height: number } {
  const longest = Math.max(videoWidth, videoHeight);
  if (longest <= MAX_PHOTO_EDGE) {
    return { width: videoWidth, height: videoHeight };
  }
  const scale = MAX_PHOTO_EDGE / longest;
  return {
    width: Math.round(videoWidth * scale),
    height: Math.round(videoHeight * scale),
  };
}

/**
 * 抓取视频当前帧，导出为图片数据并带上照片尺寸。
 *
 * 视频还没有画面（尺寸为 0、尚未播放、尚未解码出当前帧）时返回 null，
 * 调用方据此放弃本次拍照，不会抛出异常。
 */
export function capturePhoto(
  video: HTMLVideoElement,
  options: CaptureFrameOptions = {}
): CapturedPhoto | null {
  const videoWidth = video.videoWidth;
  const videoHeight = video.videoHeight;
  if (!videoWidth || !videoHeight) return null;
  // 未解码出当前帧时 drawImage 会抛 InvalidStateError，这里直接放弃
  if (video.readyState < HAVE_CURRENT_DATA) return null;

  const createCanvas =
    options.createCanvas ?? (() => document.createElement('canvas'));

  const { width, height } = photoDimensions(videoWidth, videoHeight);
  const output = createCanvas();
  output.width = width;
  output.height = height;
  const context = output.getContext('2d');
  if (!context) return null;

  // 与预览一致：不做旋转，也不做左右镜像
  context.drawImage(video, 0, 0, width, height);

  const format = options.format ?? 'image/jpeg';
  const quality = options.quality ?? 0.92;
  return {
    dataUrl: output.toDataURL(format, quality),
    width,
    height,
  };
}

/**
 * 抓取视频当前帧并导出为图片数据 URL。
 *
 * 视频还没有画面时返回 null，调用方据此放弃本次拍照。
 */
export function captureFrame(
  video: HTMLVideoElement,
  options: CaptureFrameOptions = {}
): string | null {
  return capturePhoto(video, options)?.dataUrl ?? null;
}
