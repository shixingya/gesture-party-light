import { describe, it, expect } from 'vitest';
import {
  CONFIG_STORAGE_KEY,
  DEFAULT_CONFIG,
  loadConfig,
  sanitizeConfig,
  saveConfig,
} from '../src/core/config';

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
