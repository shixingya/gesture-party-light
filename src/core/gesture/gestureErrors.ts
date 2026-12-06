/**
 * 摄像头相关错误的中文文案映射。
 *
 * 浏览器抛出的 DOMException 描述都是英文（Permission denied 等），
 * 直接展示在中文界面上不合适，这里统一转成用户能看懂的中文提示。
 */

/** 媒体错误的 DOMException name → 中文提示 */
const MEDIA_ERROR_MESSAGES: Record<string, string> = {
  NotAllowedError: '摄像头权限被拒绝',
  PermissionDeniedError: '摄像头权限被拒绝',
  NotFoundError: '未找到摄像头',
  DevicesNotFoundError: '未找到摄像头',
  NotReadableError: '摄像头被其他程序占用',
  TrackStartError: '摄像头被其他程序占用',
  OverconstrainedError: '摄像头不支持所需分辨率',
  SecurityError: '当前页面不允许使用摄像头',
  AbortError: '摄像头启动被中断',
};

/** 无法归类时的通用提示 */
const FALLBACK_MESSAGE = '手势不可用';

function isDomException(value: unknown): value is DOMException {
  return (
    typeof DOMException !== 'undefined' && value instanceof DOMException
  );
}

/** 少数环境不按标准名抛出，只能从描述里辨认 */
function matchByMessage(message: string): string | null {
  if (/permission|not\s+allowed|denied/i.test(message)) {
    return MEDIA_ERROR_MESSAGES.NotAllowedError;
  }
  if (/not\s+found|no\s+device|requested device/i.test(message)) {
    return MEDIA_ERROR_MESSAGES.NotFoundError;
  }
  if (/in\s+use|already\s+in\s+use|busy/i.test(message)) {
    return MEDIA_ERROR_MESSAGES.NotReadableError;
  }
  return null;
}

/**
 * 把摄像头/手势相关的异常转换为中文提示。
 *
 * - 媒体异常按 name 映射到固定文案，避免把英文原样透出。
 * - TypeError（多为非安全上下文导致）统一降级为通用文案。
 * - 应用自身抛出的错误（已是中文）保留原描述，便于排查。
 */
export function describeGestureError(error: unknown): string {
  if (isDomException(error)) {
    return (
      MEDIA_ERROR_MESSAGES[error.name] ??
      matchByMessage(error.message) ??
      FALLBACK_MESSAGE
    );
  }

  // 非安全上下文下访问 navigator.mediaDevices 会抛 TypeError，英文原文不适合直接展示。
  // 只对这类媒体相关的 TypeError 降级，其它 TypeError 保留原描述，便于排查。
  if (error instanceof TypeError) {
    if (/mediaDevices|getUserMedia|permission|secure context/i.test(error.message)) {
      return FALLBACK_MESSAGE;
    }
    return error.message || FALLBACK_MESSAGE;
  }

  if (error instanceof Error) {
    return error.message || FALLBACK_MESSAGE;
  }

  if (typeof error === 'string') {
    return matchByMessage(error) ?? FALLBACK_MESSAGE;
  }

  return FALLBACK_MESSAGE;
}