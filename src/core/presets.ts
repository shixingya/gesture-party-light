import type { AppConfig } from '../types';
import { sanitizeConfig } from './config';

export const PRESET_STORAGE_KEY = 'gpl.presets.v1';

export interface SavedPreset {
  id: string;
  name: string;
  config: AppConfig;
  createdAt: number;
}

function resolveStorage(storage?: Storage): Storage | undefined {
  if (storage) return storage;
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** 读取全部本地预设；存储损坏时返回空列表 */
export function listPresets(storage?: Storage): SavedPreset[] {
  try {
    const store = resolveStorage(storage);
    if (!store) return [];
    const raw = store.getItem(PRESET_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedPreset =>
          !!item &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.name === 'string'
      )
      .map((item) => ({
        id: item.id,
        name: item.name,
        config: sanitizeConfig(item.config),
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : 0,
      }));
  } catch {
    return [];
  }
}

function writePresets(presets: SavedPreset[], storage?: Storage): void {
  try {
    const store = resolveStorage(storage);
    if (!store) return;
    store.setItem(PRESET_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // 存储不可用时静默降级，不影响演出
  }
}

/**
 * 保存一个本地预设。
 *
 * 同名预设直接覆盖，避免现场反复保存产生一堆同名条目。
 */
export function savePreset(
  name: string,
  config: AppConfig,
  storage?: Storage
): SavedPreset {
  const trimmed = name.trim();
  const preset: SavedPreset = {
    id: `p${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`,
    name: trimmed || '未命名预设',
    config: sanitizeConfig(config),
    createdAt: Date.now(),
  };

  const presets = listPresets(storage);
  const index = presets.findIndex((item) => item.name === preset.name);
  if (index >= 0) {
    preset.id = presets[index].id;
    presets[index] = preset;
  } else {
    presets.push(preset);
  }
  writePresets(presets, storage);
  return preset;
}

/** 删除指定预设 */
export function deletePreset(id: string, storage?: Storage): void {
  const presets = listPresets(storage).filter((item) => item.id !== id);
  writePresets(presets, storage);
}