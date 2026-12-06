import { describe, it, expect, vi } from 'vitest';
import { KEY_MAP, createPointerController } from '../src/core/useMouse';
import { Stage } from '../src/core/Stage';

function makeElement(): HTMLElement {
  const element = document.createElement('div');
  document.body.appendChild(element);
  return element;
}

function mouse(type: string, init: MouseEventInit = {}): MouseEvent {
  return new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    ...init,
  });
}

function wheel(deltaY: number): WheelEvent {
  return new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true });
}

describe('KEY_MAP', () => {
  it('maps the documented keys', () => {
    expect(KEY_MAP['1']).toBe('scene1');
    expect(KEY_MAP['2']).toBe('scene2');
    expect(KEY_MAP['3']).toBe('scene3');
    expect(KEY_MAP['p']).toBe('petalRain');
    expect(KEY_MAP['c']).toBe('fireworks');
    expect(KEY_MAP[' ']).toBe('morph');
    expect(KEY_MAP['f']).toBe('fullscreen');
    expect(KEY_MAP['h']).toBe('hideUi');
    expect(KEY_MAP['s']).toBe('save');
    expect(KEY_MAP['k']).toBe('capture');
    expect(KEY_MAP['Escape']).toBe('exitFullscreen');
  });
});

describe('createPointerController', () => {
  it('rotates the lantern while dragging with the left button', () => {
    const stage = new Stage('twelveGods');
    const element = makeElement();
    const binding = createPointerController({
      element,
      stage,
      onSceneChange: vi.fn(),
      onFireworks: vi.fn(),
      onPetalRain: vi.fn(),
      onToggleMorph: vi.fn(),
      onToggleFullscreen: vi.fn(),
      onToggleUi: vi.fn(),
      onSavePreset: vi.fn(),
      onCapturePhoto: vi.fn(),
    });

    element.dispatchEvent(mouse('mousedown', { clientX: 100, clientY: 100 }));
    element.dispatchEvent(mouse('mousemove', { clientX: 160, clientY: 130 }));
    element.dispatchEvent(mouse('mouseup', { clientX: 160, clientY: 130 }));

    expect(stage.intent.rotation.y).not.toBe(0);
    expect(stage.intent.rotation.x).not.toBe(0);
    binding.dispose();
  });

  it('zooms with the wheel and clamps the zoom range', () => {
    const stage = new Stage('twelveGods');
    const element = makeElement();
    const binding = createPointerController({
      element,
      stage,
      onSceneChange: vi.fn(),
      onFireworks: vi.fn(),
      onPetalRain: vi.fn(),
      onToggleMorph: vi.fn(),
      onToggleFullscreen: vi.fn(),
      onToggleUi: vi.fn(),
      onSavePreset: vi.fn(),
      onCapturePhoto: vi.fn(),
    });

    element.dispatchEvent(wheel(-120));
    expect(stage.intent.zoom).toBeGreaterThan(1);

    for (let i = 0; i < 20; i++) element.dispatchEvent(wheel(-120));
    expect(stage.intent.zoom).toBeLessThanOrEqual(1.6);

    for (let i = 0; i < 40; i++) element.dispatchEvent(wheel(120));
    expect(stage.intent.zoom).toBeGreaterThanOrEqual(0.8);
    binding.dispose();
  });

  it('pans the scene while dragging with the right button', () => {
    const stage = new Stage('twelveGods');
    const element = makeElement();
    const binding = createPointerController({
      element,
      stage,
      onSceneChange: vi.fn(),
      onFireworks: vi.fn(),
      onPetalRain: vi.fn(),
      onToggleMorph: vi.fn(),
      onToggleFullscreen: vi.fn(),
      onToggleUi: vi.fn(),
      onSavePreset: vi.fn(),
      onCapturePhoto: vi.fn(),
    });

    element.dispatchEvent(mouse('contextmenu', { clientX: 10, clientY: 10 }));
    element.dispatchEvent(mouse('mousedown', { button: 2, clientX: 100, clientY: 100 }));
    element.dispatchEvent(mouse('mousemove', { button: 2, clientX: 140, clientY: 80 }));
    element.dispatchEvent(mouse('mouseup', { button: 2, clientX: 140, clientY: 80 }));

    expect(stage.intent.pan.x).not.toBe(0);
    expect(stage.intent.pan.y).not.toBe(0);
    binding.dispose();
  });

  it('switches to the next scene on double click', () => {
    const stage = new Stage('twelveGods');
    const element = makeElement();
    const onSceneChange = vi.fn();
    const binding = createPointerController({
      element,
      stage,
      onSceneChange,
      onFireworks: vi.fn(),
      onPetalRain: vi.fn(),
      onToggleMorph: vi.fn(),
      onToggleFullscreen: vi.fn(),
      onToggleUi: vi.fn(),
      onSavePreset: vi.fn(),
      onCapturePhoto: vi.fn(),
    });

    element.dispatchEvent(mouse('dblclick'));
    expect(onSceneChange).toHaveBeenCalledWith('melody');
    binding.dispose();
  });

  it('triggers fireworks when the C key is pressed', () => {
    const stage = new Stage('twelveGods');
    const element = makeElement();
    const onFireworks = vi.fn();
    const binding = createPointerController({
      element,
      stage,
      onSceneChange: vi.fn(),
      onFireworks,
      onPetalRain: vi.fn(),
      onToggleMorph: vi.fn(),
      onToggleFullscreen: vi.fn(),
      onToggleUi: vi.fn(),
      onSavePreset: vi.fn(),
      onCapturePhoto: vi.fn(),
    });

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c' }));
    expect(onFireworks).toHaveBeenCalledTimes(1);
    binding.dispose();
  });

  it('键盘动作可以接管手势通道已占有的属性', () => {
    const stage = new Stage('twelveGods');
    const element = makeElement();
    const binding = createPointerController({
      element,
      stage,
      onSceneChange: vi.fn(),
      onFireworks: vi.fn(),
      onPetalRain: () =>
        stage.write('pointer', { petalRain: !stage.intent.petalRain }),
      onToggleMorph: () =>
        stage.write('pointer', {
          morphStrength: stage.intent.morphStrength > 0.5 ? 0 : 1,
        }),
      onToggleFullscreen: vi.fn(),
      onToggleUi: vi.fn(),
      onSavePreset: vi.fn(),
      onCapturePhoto: vi.fn(),
    });

    // 手势通道先占用花瓣雨
    stage.activate('gesture');
    stage.write('gesture', { petalRain: true });
    expect(stage.intent.petalRain).toBe(true);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p' }));
    expect(stage.intent.petalRain).toBe(false);
    binding.dispose();
  });

  it('按 K 键拍照', () => {
    const stage = new Stage('twelveGods');
    const element = makeElement();
    const onCapturePhoto = vi.fn();
    const binding = createPointerController({
      element,
      stage,
      onSceneChange: vi.fn(),
      onFireworks: vi.fn(),
      onPetalRain: vi.fn(),
      onToggleMorph: vi.fn(),
      onToggleFullscreen: vi.fn(),
      onToggleUi: vi.fn(),
      onSavePreset: vi.fn(),
      onCapturePhoto,
    });

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k' }));

    expect(onCapturePhoto).toHaveBeenCalledTimes(1);
    binding.dispose();
  });

  it('stops reacting to events after dispose', () => {
    const stage = new Stage('twelveGods');
    const element = makeElement();
    const binding = createPointerController({
      element,
      stage,
      onSceneChange: vi.fn(),
      onFireworks: vi.fn(),
      onPetalRain: vi.fn(),
      onToggleMorph: vi.fn(),
      onToggleFullscreen: vi.fn(),
      onToggleUi: vi.fn(),
      onSavePreset: vi.fn(),
      onCapturePhoto: vi.fn(),
    });

    binding.dispose();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c' }));
    element.dispatchEvent(wheel(-120));
    expect(stage.intent.zoom).toBe(1);
  });
});