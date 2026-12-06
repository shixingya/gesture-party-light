import { useEffect, useRef, useState } from 'react';
import {
  FilesetResolver,
  HandLandmarker,
  type HandLandmarkerOptions,
} from '@mediapipe/tasks-vision';
import { classifyGesture, type GestureKind } from './gesture/semantics';
import {
  DEFAULT_GESTURE_CONFIG,
  type GestureConfig,
} from './gesture/gestureConfig';
import type { HandLandmarks } from './gesture/HandLandmarks';
import { describeGestureError } from './gesture/gestureErrors';

export type GestureStatus = 'idle' | 'loading' | 'active' | 'error';

export interface UseGestureOptions {
  videoRef: React.RefObject<HTMLVideoElement>;
  onGesture: (kind: GestureKind, landmarks: HandLandmarks) => void;
  enabled: boolean;
  config?: GestureConfig;
}

export interface UseGestureResult {
  status: GestureStatus;
  error: string | null;
}

const WASM_PATH = `${import.meta.env.BASE_URL}wasm`;
const MODEL_PATH = `${import.meta.env.BASE_URL}models/hand_landmarker.task`;

/** 没有检测到手时上报的空关键点 */
function emptyLandmarks(): HandLandmarks {
  return new Array(21).fill(null).map(() => ({ x: 0, y: 0, z: 0 }));
}

/**
 * MediaPipe 手势识别适配层。
 *
 * 模型与 wasm 全部随应用本地化（public/models、public/wasm），不依赖任何 CDN。
 */
export function useGesture({
  videoRef,
  onGesture,
  enabled,
  config = DEFAULT_GESTURE_CONFIG,
}: UseGestureOptions): UseGestureResult {
  const [status, setStatus] = useState<GestureStatus>('idle');
  const [error, setError] = useState<string | null>(null);

  const onGestureRef = useRef(onGesture);
  onGestureRef.current = onGesture;

  useEffect(() => {
    if (!enabled) {
      setStatus('idle');
      setError(null);
      return;
    }

    let cancelled = false;
    let frame = 0;
    let stream: MediaStream | null = null;
    let landmarker: HandLandmarker | null = null;

    const run = async (): Promise<void> => {
      setStatus('loading');
      try {
        const video = videoRef.current;
        if (!video) throw new Error('缺少视频元素');

        // 能力预检：非安全上下文或不支持的浏览器上 mediaDevices 可能不存在
        if (
          typeof navigator === 'undefined' ||
          typeof navigator.mediaDevices?.getUserMedia !== 'function'
        ) {
          throw new Error('当前环境无法访问摄像头，请改用鼠标操作');
        }

        const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
        const baseOptions = { modelAssetPath: MODEL_PATH };
        const options: HandLandmarkerOptions = {
          baseOptions: { ...baseOptions, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 1,
        };

        try {
          landmarker = await HandLandmarker.createFromOptions(fileset, options);
        } catch {
          // GPU 不可用时回退到 CPU
          landmarker = await HandLandmarker.createFromOptions(fileset, {
            ...options,
            baseOptions: { ...baseOptions, delegate: 'CPU' },
          });
        }

        if (cancelled) {
          landmarker.close();
          return;
        }

        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480 },
          audio: false,
        });
        video.srcObject = stream;
        await video.play();

        if (cancelled) return;
        setStatus('active');

        const loop = (): void => {
          if (cancelled || !landmarker) return;
          if (video.readyState >= 2) {
            const result = landmarker.detectForVideo(video, performance.now());
            const landmarks = result.landmarks?.[0];
            if (landmarks && landmarks.length === 21) {
              onGestureRef.current(
                classifyGesture(landmarks as HandLandmarks, config),
                landmarks as HandLandmarks
              );
            } else {
              // 手离开画面：上报 none，让上层复位手势状态
              // （否则再次捏出 OK 手势时会被当成「一直是 OK」，不再拍照）
              onGestureRef.current('none', emptyLandmarks());
            }
          }
          frame = requestAnimationFrame(loop);
        };
        frame = requestAnimationFrame(loop);
      } catch (e) {
        if (cancelled) return;
        setStatus('error');
        setError(describeGestureError(e));
      }
    };

    void run();

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
      landmarker?.close();
      landmarker = null;
    };
  }, [enabled, videoRef, config]);

  return { status, error };
}