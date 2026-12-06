import { describe, it, expect, vi } from 'vitest';
import { applyWithOwnership } from '../src/core/arbitration';
import { Stage } from '../src/core/Stage';

describe('applyWithOwnership', () => {
  it('rejects a cross-channel write to a property owned by the other channel', () => {
    const current = { rotation: { x: 1, y: 2 }, zoom: 1 };
    const owners = { rotation: 'gesture' as const };

    const result = applyWithOwnership(
      current,
      owners,
      { rotation: { x: 9, y: 9 } },
      'pointer'
    );

    expect(result.value.rotation).toEqual({ x: 1, y: 2 });
    expect(result.owners.rotation).toBe('gesture');
  });

  it('accepts a write to an unowned property and records the owner', () => {
    const result = applyWithOwnership({ zoom: 1 }, {}, { zoom: 1.4 }, 'pointer');

    expect(result.value.zoom).toBe(1.4);
    expect(result.owners.zoom).toBe('pointer');
  });

  it('lets the most recently active channel take over a property', () => {
    const owners = { rotation: 'gesture' as const };

    const result = applyWithOwnership(
      { rotation: { x: 0, y: 0 } },
      owners,
      { rotation: { x: 5, y: 5 } },
      'pointer',
      'pointer'
    );

    expect(result.value.rotation).toEqual({ x: 5, y: 5 });
    expect(result.owners.rotation).toBe('pointer');
  });

  it('never mutates its inputs', () => {
    const current = { zoom: 1 };
    const owners: Record<string, 'gesture' | 'pointer'> = {};

    const result = applyWithOwnership(current, owners, { zoom: 2 }, 'pointer');

    expect(current.zoom).toBe(1);
    expect(Object.keys(owners)).toHaveLength(0);
    expect(result.value).not.toBe(current);
  });
});

describe('Stage', () => {
  it('starts idle on the given scene', () => {
    const stage = new Stage('twelveGods');
    expect(stage.phase).toBe('idle');
    expect(stage.sceneId).toBe('twelveGods');
    expect(stage.intent.morphStrength).toBe(1);
  });

  it('scatters, rebinds and gathers when the scene changes', () => {
    const stage = new Stage('twelveGods');
    const rebind = vi.fn();
    const gathered = vi.fn();
    stage.onRebind = rebind;
    stage.onGathered = gathered;

    stage.setScene('melody');
    expect(stage.phase).toBe('scattering');
    expect(stage.sceneId).toBe('melody');

    stage.update(0.3);
    expect(stage.phase).toBe('rebinding');
    expect(rebind).toHaveBeenCalledWith('melody');

    stage.update(0.1);
    expect(stage.phase).toBe('gathering');

    stage.update(1);
    expect(stage.phase).toBe('idle');
    expect(stage.intent.morphStrength).toBe(1);
    expect(gathered).toHaveBeenCalledWith('melody');
  });

  it('drops morph strength before bringing it back up', () => {
    const stage = new Stage('twelveGods');
    stage.setScene('wedding');

    const samples: number[] = [];
    for (let frame = 0; frame < 90; frame++) {
      stage.update(1 / 60);
      samples.push(stage.intent.morphStrength);
    }

    const minimum = Math.min(...samples);
    expect(minimum).toBeLessThan(0.05);
    expect(samples[samples.length - 1]).toBeGreaterThan(0.95);

    const dropIndex = samples.indexOf(minimum);
    for (let i = 1; i <= dropIndex; i++) {
      expect(samples[i]).toBeLessThanOrEqual(samples[i - 1] + 1e-9);
    }
    for (let i = dropIndex + 1; i < samples.length; i++) {
      expect(samples[i]).toBeGreaterThanOrEqual(samples[i - 1] - 1e-9);
    }
  });

  it('counts fireworks instead of replacing them', () => {
    const stage = new Stage('twelveGods');
    stage.write('gesture', { fireworks: 1 });
    stage.write('gesture', { fireworks: 1 });
    expect(stage.intent.fireworks).toBe(2);
  });

  it('treats rotation as an absolute value', () => {
    const stage = new Stage('twelveGods');
    stage.write('gesture', { rotation: { x: 0.5, y: 0.2 } });
    stage.write('gesture', { rotation: { x: 0.1, y: 0.9 } });
    expect(stage.intent.rotation).toEqual({ x: 0.1, y: 0.9 });
  });

  it('keeps the mouse out of the gesture owned rotation until the mouse takes over', () => {
    const stage = new Stage('twelveGods');
    stage.write('gesture', { rotation: { x: 1, y: 1 } });
    stage.write('pointer', { rotation: { x: 5, y: 5 } });
    expect(stage.intent.rotation).toEqual({ x: 1, y: 1 });

    stage.activate('pointer');
    stage.write('pointer', { rotation: { x: 5, y: 5 } });
    expect(stage.intent.rotation).toEqual({ x: 5, y: 5 });

    stage.activate('gesture');
    stage.write('gesture', { rotation: { x: 2, y: 2 } });
    expect(stage.intent.rotation).toEqual({ x: 2, y: 2 });
  });

  it('ignores morph writes while a scene transition is running', () => {
    const stage = new Stage('twelveGods');
    stage.setScene('melody');
    stage.update(0.1);
    const during = stage.intent.morphStrength;
    expect(during).toBeLessThan(1);

    stage.write('gesture', { morphStrength: 1 });
    expect(stage.intent.morphStrength).toBe(during);
  });
});
