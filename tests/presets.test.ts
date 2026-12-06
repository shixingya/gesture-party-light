import { describe, expect, it } from 'vitest';
import {
  PRESET_STORAGE_KEY,
  deletePreset,
  listPresets,
  savePreset,
} from '../src/core/presets';
import { DEFAULT_CONFIG } from '../src/core/config';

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

describe('presets', () => {
  it('没有存储时返回空列表', () => {
    expect(listPresets(createMemoryStorage())).toEqual([]);
  });

  it('保存后能读回同名预设与配置内容', () => {
    const storage = createMemoryStorage();
    const config = { ...DEFAULT_CONFIG, sceneId: 'wedding' as const, name1: '小美' };

    const saved = savePreset('婚礼现场', config, storage);
    const presets = listPresets(storage);

    expect(presets).toHaveLength(1);
    expect(presets[0].id).toBe(saved.id);
    expect(presets[0].name).toBe('婚礼现场');
    expect(presets[0].config.sceneId).toBe('wedding');
    expect(presets[0].config.name1).toBe('小美');
    expect(storage.getItem(PRESET_STORAGE_KEY)).toBeTruthy();
  });

  it('同名预设覆盖而不是堆积', () => {
    const storage = createMemoryStorage();
    savePreset('A', DEFAULT_CONFIG, storage);
    savePreset('A', { ...DEFAULT_CONFIG, name1: '新名字' }, storage);

    const presets = listPresets(storage);
    expect(presets).toHaveLength(1);
    expect(presets[0].config.name1).toBe('新名字');
  });

  it('删除指定预设后从列表中消失', () => {
    const storage = createMemoryStorage();
    const first = savePreset('A', DEFAULT_CONFIG, storage);
    savePreset('B', DEFAULT_CONFIG, storage);

    deletePreset(first.id, storage);

    const presets = listPresets(storage);
    expect(presets).toHaveLength(1);
    expect(presets[0].name).toBe('B');
  });

  it('存储内容损坏时回落为空列表，不抛异常', () => {
    const storage = createMemoryStorage();
    storage.setItem(PRESET_STORAGE_KEY, '{not json');
    expect(listPresets(storage)).toEqual([]);
  });

  it('预设名称为空时使用默认名称', () => {
    const storage = createMemoryStorage();
    const saved = savePreset('   ', DEFAULT_CONFIG, storage);
    expect(saved.name.length).toBeGreaterThan(0);
  });
});