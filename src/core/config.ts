import type { AppConfig, Quality, SceneId } from '../types';
import { PALETTES } from '../themes/palettes';

export const CONFIG_STORAGE_KEY = 'gpl.config.v1';

export const SCENE_IDS: SceneId[] = ['twelveGods', 'melody', 'wedding'];
export const QUALITIES: Quality[] = ['low', 'medium', 'high'];

export const DEFAULT_CONFIG: AppConfig = {
  sceneId: 'twelveGods',
  name1: '',
  name2: '',
  titleOverride: '',
  subtitleOverride: '',
  showSubtitle: true,
  fontScale: 1,
  paletteId: 'twelveGods',
  paletteLocked: false,
  customPalette: null,
  bloomStrength: 1,
  quality: 'medium',
};

function isSceneId(value: unknown): value is SceneId {
  return typeof value === 'string' && (SCENE_IDS as string[]).includes(value);
}

function isQuality(value: unknown): value is Quality {
  return typeof value === 'string' && (QUALITIES as string[]).includes(value);
}

function isPaletteId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    PALETTES.some((palette) => palette.id === value)
  );
}

/** 把任意输入清洗为合法配置：未知字段丢弃，非法字段回落默认值 */
export function sanitizeConfig(raw: unknown): AppConfig {
  const source = (raw !== null && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const str = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);
  const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

  return {
    sceneId: isSceneId(source.sceneId) ? source.sceneId : DEFAULT_CONFIG.sceneId,
    name1: str(source.name1, DEFAULT_CONFIG.name1),
    name2: str(source.name2, DEFAULT_CONFIG.name2),
    titleOverride: str(source.titleOverride, DEFAULT_CONFIG.titleOverride),
    subtitleOverride: str(source.subtitleOverride, DEFAULT_CONFIG.subtitleOverride),
    showSubtitle: bool(source.showSubtitle, DEFAULT_CONFIG.showSubtitle),
    fontScale: num(source.fontScale, DEFAULT_CONFIG.fontScale),
    paletteId: isPaletteId(source.paletteId)
      ? source.paletteId
      : DEFAULT_CONFIG.paletteId,
    paletteLocked: bool(source.paletteLocked, DEFAULT_CONFIG.paletteLocked),
    customPalette: typeof source.customPalette === 'string' ? source.customPalette : null,
    bloomStrength: num(source.bloomStrength, DEFAULT_CONFIG.bloomStrength),
    quality: isQuality(source.quality) ? source.quality : DEFAULT_CONFIG.quality,
  };
}

/**
 * 解析当前生效的配色 id。
 *
 * 未被用户锁定时，配色跟随场景（十二花神 / 美乐蒂 / 婚礼 各有自己的配色）；
 * 用户在控制面板里显式选过配色后锁定，切换场景不再改变配色。
 */
export function resolvePaletteId(
  config: Pick<AppConfig, 'paletteId' | 'paletteLocked'>,
  sceneId: SceneId
): string {
  if (config.paletteLocked) return config.paletteId;
  return sceneId;
}

function resolveStorage(storage?: Storage): Storage | undefined {
  if (storage) return storage;
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

export function loadConfig(storage?: Storage): AppConfig {
  try {
    const store = resolveStorage(storage);
    if (!store) return { ...DEFAULT_CONFIG };
    const raw = store.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    return sanitizeConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveConfig(config: AppConfig, storage?: Storage): void {
  try {
    const store = resolveStorage(storage);
    if (!store) return;
    store.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // 存储不可用（隐私模式、配额满）时静默降级，不影响演出
  }
}
