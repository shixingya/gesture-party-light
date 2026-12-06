import { describe, it, expect } from 'vitest';
import { fillTemplate } from '../src/themes/copy';
import { COPY_VARIANTS, DEFAULT_NAMES } from '../src/themes/templates';

describe('fillTemplate', () => {
  it('replaces the name placeholders', () => {
    expect(fillTemplate('祝 {name1} 生日快乐', { name1: '小明', name2: '' })).toBe(
      '祝 小明 生日快乐'
    );
  });

  it('keeps both names when they are provided', () => {
    expect(
      fillTemplate('祝 {name1} & {name2} 百年好合', { name1: '小明', name2: '小红' })
    ).toBe('祝 小明 & 小红 百年好合');
  });

  it('degrades the wedding title when the second name is missing', () => {
    expect(
      fillTemplate('祝 {name1} & {name2} 百年好合', { name1: '小明', name2: '' })
    ).toBe('祝 小明 新婚快乐');
  });

  it('collapses the blank space left by an empty name', () => {
    expect(fillTemplate('祝 {name1} 生日快乐', { name1: '', name2: '' })).toBe(
      '祝 生日快乐'
    );
  });

  it('leaves unknown placeholders untouched', () => {
    expect(fillTemplate('祝 {who} 生日快乐', { name1: '小明', name2: '' })).toBe(
      '祝 {who} 生日快乐'
    );
  });
});

describe('COPY_VARIANTS', () => {
  it('provides three variants for every scene', () => {
    expect(COPY_VARIANTS.twelveGods).toHaveLength(3);
    expect(COPY_VARIANTS.melody).toHaveLength(3);
    expect(COPY_VARIANTS.wedding).toHaveLength(3);
  });

  it('provides a title and a subtitle for every variant', () => {
    for (const variants of Object.values(COPY_VARIANTS)) {
      for (const variant of variants) {
        expect(variant.title.length).toBeGreaterThan(0);
        expect(variant.subtitle.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('DEFAULT_NAMES', () => {
  it('provides names for every scene', () => {
    expect(DEFAULT_NAMES.twelveGods.name1.length).toBeGreaterThan(0);
    expect(DEFAULT_NAMES.melody.name1.length).toBeGreaterThan(0);
    expect(DEFAULT_NAMES.wedding.name1.length).toBeGreaterThan(0);
    expect(DEFAULT_NAMES.wedding.name2.length).toBeGreaterThan(0);
  });
});