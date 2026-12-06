import type { SceneId } from '../types';
import { SCENES } from '../shapes/registry';
import type { Stage } from './Stage';

export type PointerAction =
  | 'scene1'
  | 'scene2'
  | 'scene3'
  | 'petalRain'
  | 'fireworks'
  | 'morph'
  | 'fullscreen'
  | 'hideUi'
  | 'save'
  | 'capture'
  | 'exitFullscreen';

export const KEY_MAP: Record<string, PointerAction> = {
  '1': 'scene1',
  '2': 'scene2',
  '3': 'scene3',
  p: 'petalRain',
  c: 'fireworks',
  ' ': 'morph',
  f: 'fullscreen',
  h: 'hideUi',
  s: 'save',
  k: 'capture',
  Escape: 'exitFullscreen',
};

export interface PointerBinding {
  dispose(): void;
}

export interface PointerControllerOptions {
  element: HTMLElement;
  stage: Stage;
  onSceneChange: (id: SceneId) => void;
  onFireworks: () => void;
  onPetalRain: () => void;
  onToggleMorph: () => void;
  onToggleFullscreen: () => void;
  onToggleUi: () => void;
  onSavePreset: () => void;
  /** 拍照：OK 手势的键盘等效操作 */
  onCapturePhoto: () => void;
}

/** 每像素拖拽对应的旋转角（弧度） */
const ROTATION_SPEED = 0.005;
/** 每像素拖拽对应的平移距离（世界单位） */
const PAN_SPEED = 0.05;
/** 每次滚轮的缩放倍率 */
const ZOOM_STEP = 1.1;
const ZOOM_MIN = 0.8;
const ZOOM_MAX = 1.6;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 事件是否来自输入控件（输入时不响应快捷键） */
function isFromInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

/**
 * 鼠标与键盘交互通道：所有写入都经由 stage.write('pointer', ...)，
 * 交由 Stage 做属性归属仲裁，避免与手势通道互相抢夺。
 */
export function createPointerController(
  opts: PointerControllerOptions
): PointerBinding {
  const { element, stage } = opts;

  let mode: 'none' | 'rotate' | 'pan' = 'none';
  let startX = 0;
  let startY = 0;
  let baseRotation = { x: 0, y: 0 };
  let basePan = { x: 0, y: 0 };

  const onMouseDown = (event: MouseEvent): void => {
    if (event.button === 2) {
      mode = 'pan';
    } else if (event.button === 0) {
      mode = 'rotate';
    } else {
      return;
    }
    startX = event.clientX;
    startY = event.clientY;
    baseRotation = { ...stage.intent.rotation };
    basePan = { ...stage.intent.pan };
    stage.activate('pointer');
    event.preventDefault();
  };

  const onMouseMove = (event: MouseEvent): void => {
    if (mode === 'rotate') {
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      stage.activate('pointer');
      stage.write('pointer', {
        rotation: {
          x: baseRotation.x + dy * ROTATION_SPEED,
          y: baseRotation.y + dx * ROTATION_SPEED,
        },
      });
    } else if (mode === 'pan') {
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      stage.activate('pointer');
      stage.write('pointer', {
        pan: {
          x: basePan.x + dx * PAN_SPEED,
          y: basePan.y - dy * PAN_SPEED,
        },
      });
    }
  };

  const onMouseUp = (): void => {
    mode = 'none';
  };

  const onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    const factor = event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
    const zoom = clamp(stage.intent.zoom * factor, ZOOM_MIN, ZOOM_MAX);
    stage.activate('pointer');
    stage.write('pointer', { zoom });
  };

  const onContextMenu = (event: Event): void => {
    event.preventDefault();
  };

  const onDoubleClick = (): void => {
    const index = SCENES.findIndex((scene) => scene.id === stage.sceneId);
    const next = SCENES[(index + 1) % SCENES.length];
    opts.onSceneChange(next.id);
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (isFromInput(event.target)) return;
    const action = KEY_MAP[event.key] ?? KEY_MAP[event.key.toLowerCase()];
    if (!action) return;

    // 键盘与鼠标同属指针通道：先激活，键盘才能接管手势通道已占有的属性
    stage.activate('pointer');

    switch (action) {
      case 'scene1':
        opts.onSceneChange('twelveGods');
        break;
      case 'scene2':
        opts.onSceneChange('melody');
        break;
      case 'scene3':
        opts.onSceneChange('wedding');
        break;
      case 'petalRain':
        opts.onPetalRain();
        break;
      case 'fireworks':
        opts.onFireworks();
        break;
      case 'morph':
        opts.onToggleMorph();
        break;
      case 'fullscreen':
      case 'exitFullscreen':
        opts.onToggleFullscreen();
        break;
      case 'hideUi':
        opts.onToggleUi();
        break;
      case 'save':
        opts.onSavePreset();
        break;
      case 'capture':
        opts.onCapturePhoto();
        break;
    }
    event.preventDefault();
  };

  element.addEventListener('mousedown', onMouseDown);
  element.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
  element.addEventListener('wheel', onWheel, { passive: false });
  element.addEventListener('contextmenu', onContextMenu);
  element.addEventListener('dblclick', onDoubleClick);
  window.addEventListener('keydown', onKeyDown);

  return {
    dispose(): void {
      element.removeEventListener('mousedown', onMouseDown);
      element.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      element.removeEventListener('wheel', onWheel);
      element.removeEventListener('contextmenu', onContextMenu);
      element.removeEventListener('dblclick', onDoubleClick);
      window.removeEventListener('keydown', onKeyDown);
    },
  };
}