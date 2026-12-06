import { describe, it, expect } from 'vitest';
import {
  DEFAULT_MORPH_PARAMS,
  updateMorphParticles,
} from '../src/core/physics';

const DT = 1 / 60;
const NO_NOISE = () => 0.5;

interface Buffers {
  positions: Float32Array;
  velocities: Float32Array;
  targets: Float32Array;
  explosionTargets: Float32Array;
}

function createBuffers(count: number): Buffers {
  return {
    positions: new Float32Array(count * 3),
    velocities: new Float32Array(count * 3),
    targets: new Float32Array(count * 3),
    explosionTargets: new Float32Array(count * 3),
  };
}

function averageDistance(positions: Float32Array, targets: Float32Array): number {
  const count = Math.floor(positions.length / 3);
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const dx = positions[i3] - targets[i3];
    const dy = positions[i3 + 1] - targets[i3 + 1];
    const dz = positions[i3 + 2] - targets[i3 + 2];
    sum += Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
  return sum / count;
}

describe('updateMorphParticles', () => {
  it('pulls particles towards the geometry target', () => {
    const buffers = createBuffers(8);
    for (let i = 0; i < 8; i++) {
      buffers.positions[i * 3] = 1;
      buffers.explosionTargets[i * 3] = -20;
    }
    const initial = averageDistance(buffers.positions, buffers.targets);

    for (let step = 0; step < 60; step++) {
      updateMorphParticles(
        buffers.positions,
        buffers.velocities,
        buffers.targets,
        buffers.explosionTargets,
        8,
        1,
        DT,
        DEFAULT_MORPH_PARAMS,
        NO_NOISE
      );
    }

    const final = averageDistance(buffers.positions, buffers.targets);
    expect(final).toBeLessThan(initial * 0.2);
  });

  it('moves particles towards the explosion target when morphStrength is zero', () => {
    const buffers = createBuffers(4);
    for (let i = 0; i < 4; i++) {
      buffers.positions[i * 3 + 1] = 5;
      buffers.targets[i * 3] = 10;
    }

    for (let step = 0; step < 60; step++) {
      updateMorphParticles(
        buffers.positions,
        buffers.velocities,
        buffers.targets,
        buffers.explosionTargets,
        4,
        0,
        DT,
        DEFAULT_MORPH_PARAMS,
        NO_NOISE
      );
    }

    const toExplosion = averageDistance(buffers.positions, buffers.explosionTargets);
    const toGeometry = averageDistance(buffers.positions, buffers.targets);
    expect(toExplosion).toBeLessThan(toGeometry);
  });

  it('uses damping to bleed energy so particles settle instead of orbiting', () => {
    const damped = createBuffers(1);
    const undamped = createBuffers(1);
    for (const buffers of [damped, undamped]) {
      buffers.positions[0] = 2;
    }

    for (let step = 0; step < 120; step++) {
      updateMorphParticles(
        damped.positions,
        damped.velocities,
        damped.targets,
        damped.explosionTargets,
        1,
        1,
        DT,
        DEFAULT_MORPH_PARAMS,
        NO_NOISE
      );
      updateMorphParticles(
        undamped.positions,
        undamped.velocities,
        undamped.targets,
        undamped.explosionTargets,
        1,
        1,
        DT,
        { ...DEFAULT_MORPH_PARAMS, damping: 1 },
        NO_NOISE
      );
    }

    expect(Math.abs(damped.positions[0])).toBeLessThan(Math.abs(undamped.positions[0]));
  });

  it('is fully reproducible for the same random sequence', () => {
    const first = createBuffers(4);
    const second = createBuffers(4);
    for (let i = 0; i < 4; i++) {
      first.positions[i * 3] = 3;
      second.positions[i * 3] = 3;
      first.targets[i * 3 + 1] = -2;
      second.targets[i * 3 + 1] = -2;
    }

    for (let step = 0; step < 20; step++) {
      updateMorphParticles(
        first.positions,
        first.velocities,
        first.targets,
        first.explosionTargets,
        4,
        1,
        DT,
        DEFAULT_MORPH_PARAMS,
        () => 0.7
      );
      updateMorphParticles(
        second.positions,
        second.velocities,
        second.targets,
        second.explosionTargets,
        4,
        1,
        DT,
        DEFAULT_MORPH_PARAMS,
        () => 0.7
      );
    }

    expect(Array.from(first.positions)).toEqual(Array.from(second.positions));
  });

  it('leaves particles beyond activeCount untouched', () => {
    const buffers = createBuffers(5);
    for (let i = 0; i < 5; i++) {
      buffers.positions[i * 3] = i + 1;
      buffers.targets[i * 3] = -i - 1;
    }
    const before = Array.from(buffers.positions);

    for (let step = 0; step < 10; step++) {
      updateMorphParticles(
        buffers.positions,
        buffers.velocities,
        buffers.targets,
        buffers.explosionTargets,
        2,
        1,
        DT,
        DEFAULT_MORPH_PARAMS,
        NO_NOISE
      );
    }

    for (let i = 6; i < buffers.positions.length; i++) {
      expect(buffers.positions[i]).toBe(before[i]);
    }
    expect(buffers.positions[0]).not.toBe(before[0]);
  });
});
