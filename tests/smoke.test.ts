import { describe, it, expect } from 'vitest';

describe('toolchain', () => {
  it('runs vitest with jsdom environment', () => {
    expect(typeof document.createElement('canvas')).toBe('object');
  });
});
