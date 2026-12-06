/**
 * 照片文件相关的纯逻辑：命名、记录构造与下载。
 *
 * 浏览器不允许网页静默写入系统相册，「保存到本地照片」只能落在两处：
 * 应用内的本地相册（IndexedDB）与本机下载目录。本模块负责后者。
 */

import type { PhotoRecord } from './photoStore';

/** 一次拍照得到的画面数据 */
export interface CapturedFrame {
  /** 图片数据 URL */
  dataUrl: string;
  width: number;
  height: number;
}

/** 生成照片 id：时间戳 + 随机后缀，保证同一毫秒内也不重复 */
export function createPhotoId(createdAt: number): string {
  const stamp = Math.max(0, Math.floor(createdAt)).toString(36);
  const random = Math.random().toString(36).slice(2, 8);
  return `photo-${stamp}-${random}`;
}

/** 把一次拍照的画面包装成可入库的照片记录 */
export function createPhotoRecord(
  frame: CapturedFrame,
  createdAt: number
): PhotoRecord {
  return {
    id: createPhotoId(createdAt),
    dataUrl: frame.dataUrl,
    createdAt,
    width: frame.width,
    height: frame.height,
  };
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** 下载文件名：星愿灯牌-YYYYMMDD-HHmmss.<扩展名>（按本地时间） */
export function photoFileName(photo: PhotoRecord): string {
  const date = new Date(photo.createdAt);
  const day = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(
    date.getDate()
  )}`;
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(
    date.getSeconds()
  )}`;
  return `星愿灯牌-${day}-${time}.${photoExtension(photo.dataUrl)}`;
}

/** 从图片数据 URL 推断文件扩展名 */
function photoExtension(dataUrl: string): string {
  const match = /^data:image\/([a-z0-9+]+)/i.exec(dataUrl);
  const type = (match?.[1] ?? 'png').toLowerCase();
  if (type === 'jpeg') return 'jpg';
  return type;
}

/**
 * 触发浏览器下载，把照片存到本机。
 *
 * 桌面浏览器会直接落到「下载」目录；移动端 Safari 会打开图片供用户存入相册。
 * 失败时返回 false，不打断演出。
 */
export function downloadPhoto(
  photo: PhotoRecord,
  doc: Document = document
): boolean {
  try {
    const anchor = doc.createElement('a');
    anchor.href = photo.dataUrl;
    anchor.download = photoFileName(photo);
    doc.body.appendChild(anchor);
    anchor.click();
    doc.body.removeChild(anchor);
    return true;
  } catch {
    return false;
  }
}
