import { describe, it, expect } from 'vitest';
import {
  CONFIG_STORAGE_KEY,
  DEFAULT_CONFIG,
  loadConfig,
  resolvePaletteId,
  sanitizeConfig,
  saveConfig,
} from '../src/core/config';
import { PALETTES } from '../src/themes/palettes';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  } as Storage;
}

describe('sanitizeConfig', () => {
  it('returns a copy of the defaults for undefined input', () => {
    const config = sanitizeConfig(undefined);
    expect(config).toEqual(DEFAULT_CONFIG);
    expect(config).not.toBe(DEFAULT_CONFIG);
  });

  it('keeps valid fields and falls back on invalid ones', () => {
    const config = sanitizeConfig({ sceneId: 'wedding', name1: '小明', quality: 'bogus' });
    expect(config.sceneId).toBe('wedding');
    expect(config.name1).toBe('小明');
    expect(config.quality).toBe('medium');
  });

  it('drops unknown fields', () => {
    const config = sanitizeConfig({ sceneId: 'melody', evil: 'x' }) as unknown as Record<string, unknown>;
    expect(config.evil).toBeUndefined();
  });

  it('rejects a non-object input', () => {
    expect(sanitizeConfig('nope')).toEqual(DEFAULT_CONFIG);
    expect(sanitizeConfig(null)).toEqual(DEFAULT_CONFIG);
  });

  it('默认调色板必须是真实存在的色板 id', () => {
    expect(PALETTES.map((palette) => palette.id)).toContain(DEFAULT_CONFIG.paletteId);
  });

  it('未知的调色板 id 回落到默认色板', () => {
    expect(sanitizeConfig({ paletteId: 'default' }).paletteId).toBe(
      DEFAULT_CONFIG.paletteId
    );
    expect(sanitizeConfig({ paletteId: 'nope' }).paletteId).toBe(
      DEFAULT_CONFIG.paletteId
    );
  });

  it('保留合法的调色板 id', () => {
    expect(sanitizeConfig({ paletteId: 'wedding' }).paletteId).toBe('wedding');
  });
});

describe('配色跟随场景', () => {
  it('未锁定配色时使用当前场景自己的配色', () => {
    const config = sanitizeConfig({ sceneId: 'wedding' });
    expect(resolvePaletteId(config, 'wedding')).toBe('wedding');
  });

  it('用户显式改过配色后保持用户选择', () => {
    const config = sanitizeConfig({ paletteId: 'melody', paletteLocked: true });
    expect(resolvePaletteId(config, 'wedding')).toBe('melody');
  });

  it('默认不锁定配色', () => {
    expect(DEFAULT_CONFIG.paletteLocked).toBe(false);
  });

  it('非布尔值的 paletteLocked 回落为 false', () => {
    expect(sanitizeConfig({ paletteLocked: 'yes' }).paletteLocked).toBe(false);
  });
});

describe('saveConfig / loadConfig', () => {
  it('round-trips through storage', () => {
    const storage = createMemoryStorage();
    const config = { ...DEFAULT_CONFIG, sceneId: 'melody' as const, name1: '小红', quality: 'high' as const };
    saveConfig(config, storage);
    expect(storage.getItem(CONFIG_STORAGE_KEY)).toBeTruthy();
    expect(loadConfig(storage)).toEqual(config);
  });

  it('falls back to defaults on corrupted json', () => {
    const storage = createMemoryStorage();
    storage.setItem(CONFIG_STORAGE_KEY, '{not json');
    expect(() => loadConfig(storage)).not.toThrow();
    expect(loadConfig(storage)).toEqual(DEFAULT_CONFIG);
  });

  it('returns defaults when nothing is stored', () => {
    expect(loadConfig(createMemoryStorage())).toEqual(DEFAULT_CONFIG);
  });
});
