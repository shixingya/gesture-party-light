/**
 * 拍照偏好设置：是否在拍照后自动下载一份到本机。
 *
 * 偏好存在 localStorage，刷新页面后仍然生效；存储不可用时静默降级。
 */

export const PHOTO_AUTO_DOWNLOAD_KEY = 'gpl.photoAutoDownload.v1';

/** 默认开启：拍照即留档到本机 */
const DEFAULT_AUTO_DOWNLOAD = true;

function resolveStorage(storage?: Storage): Storage | undefined {
  if (storage) return storage;
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** 读取「拍照同时下载到本机」开关 */
export function loadPhotoAutoDownload(storage?: Storage): boolean {
  try {
    const store = resolveStorage(storage);
    if (!store) return DEFAULT_AUTO_DOWNLOAD;
    const raw = store.getItem(PHOTO_AUTO_DOWNLOAD_KEY);
    if (raw === null) return DEFAULT_AUTO_DOWNLOAD;
    return raw === 'true';
  } catch {
    return DEFAULT_AUTO_DOWNLOAD;
  }
}

/** 保存「拍照同时下载到本机」开关 */
export function savePhotoAutoDownload(
  enabled: boolean,
  storage?: Storage
): void {
  try {
    const store = resolveStorage(storage);
    if (!store) return;
    store.setItem(PHOTO_AUTO_DOWNLOAD_KEY, enabled ? 'true' : 'false');
  } catch {
    // 存储不可用时静默降级，不影响拍照
  }
}
