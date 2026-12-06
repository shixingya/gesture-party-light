import { useState } from 'react';
import type { AppConfig, SceneId } from '../types';
import { QUALITY_ORDER } from '../core/quality';
import { SCENE_IDS, resolvePaletteId } from '../core/config';
import { PALETTES } from '../themes/palettes';
import { COPY_VARIANTS, DEFAULT_NAMES } from '../themes/templates';
import { fillTemplate, resolveNames } from '../themes/copy';
import type { SavedPreset } from '../core/presets';
import type { PhotoRecord } from '../core/camera/photoStore';
import { SceneThumb } from './SceneThumb';
import { PhotoGallery } from './PhotoGallery';
import { QUALITY_LABELS, UI_COPY } from './copy';

export interface ControlPanelProps {
  config: AppConfig;
  onChange: (patch: Partial<AppConfig>) => void;
  onSceneChange: (id: SceneId) => void;
  onSavePreset: (name: string) => void;
  onFullscreen: () => void;
  variantIndex: number;
  onVariantChange: (i: number) => void;
  onReplay?: () => void;
  /** 本地已保存的预设列表 */
  presets: SavedPreset[];
  onApplyPreset: (preset: SavedPreset) => void;
  onDeletePreset: (id: string) => void;
  /** 本地相册：已拍照片 */
  photos: PhotoRecord[];
  onDownloadPhoto: (photo: PhotoRecord) => void;
  onDeletePhoto: (id: string) => void;
  /** 拍照后是否自动下载一份到本机下载目录 */
  photoAutoDownload: boolean;
  onPhotoAutoDownloadChange: (enabled: boolean) => void;
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-white/10 px-4 py-3 first:border-t-0">
      <h2 className="mb-2 text-xs font-medium uppercase tracking-widest text-white/40">
        {title}
      </h2>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}

const fieldClass =
  'w-full rounded-md border border-white/15 bg-black/40 px-2 py-1 text-sm text-white outline-none focus:border-pink-300/70';

export function ControlPanel(props: ControlPanelProps) {
  const {
    config,
    onChange,
    onSceneChange,
    onSavePreset,
    onFullscreen,
    variantIndex,
    onVariantChange,
    onReplay,
    presets,
    onApplyPreset,
    onDeletePreset,
    photos,
    onDownloadPhoto,
    onDeletePhoto,
    photoAutoDownload,
    onPhotoAutoDownloadChange,
  } = props;

  const [presetName, setPresetName] = useState('');

  const isWedding = config.sceneId === 'wedding';
  const variants = COPY_VARIANTS[config.sceneId];
  const defaults = DEFAULT_NAMES[config.sceneId];
  const variant = variants[variantIndex % variants.length];
  const paletteId = resolvePaletteId(config, config.sceneId);
  const names = resolveNames(
    { name1: config.name1, name2: config.name2 },
    config.sceneId
  );
  const defaultTitle = fillTemplate(variant.title, names);
  const defaultSubtitle = fillTemplate(variant.subtitle, names);

  return (
    <aside className="pointer-events-auto flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto border-l border-white/10 bg-black/70 text-sm text-white backdrop-blur">
      <header className="px-4 py-3">
        <h1 className="text-base font-semibold tracking-wide">星愿灯牌</h1>
        <p className="mt-0.5 text-xs text-white/40">手势或鼠标都能控制的粒子灯牌</p>
      </header>

      <Section title={UI_COPY.scenes}>
        <div className="flex gap-2">
          {SCENE_IDS.map((id) => (
            <SceneThumb
              key={id}
              id={id}
              active={config.sceneId === id}
              onClick={() => onSceneChange(id)}
            />
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-white/40">{UI_COPY.variants}</span>
          {variants.map((_, index) => (
            <button
              key={index}
              type="button"
              aria-label={`文案 ${index + 1}`}
              onClick={() => onVariantChange(index)}
              className={[
                'h-6 w-6 rounded-full border text-xs transition',
                index === variantIndex
                  ? 'border-pink-300 bg-pink-400/30 text-pink-100'
                  : 'border-white/15 text-white/60 hover:text-white',
              ].join(' ')}
            >
              {index + 1}
            </button>
          ))}
        </div>
      </Section>

      <Section title={UI_COPY.copy}>
        <label htmlFor="gpl-name1" className="text-xs text-white/50">
          {UI_COPY.name1}
        </label>
        <input
          id="gpl-name1"
          className={fieldClass}
          maxLength={12}
          value={config.name1}
          placeholder={defaults.name1}
          onChange={(event) => onChange({ name1: event.target.value })}
        />

        {isWedding ? (
          <>
            <label htmlFor="gpl-name2" className="text-xs text-white/50">
              {UI_COPY.name2}
            </label>
            <input
              id="gpl-name2"
              className={fieldClass}
              maxLength={12}
              value={config.name2}
              placeholder={defaults.name2}
              onChange={(event) => onChange({ name2: event.target.value })}
            />
          </>
        ) : null}

        <label htmlFor="gpl-title" className="text-xs text-white/50">
          {UI_COPY.titleOverride}
        </label>
        <input
          id="gpl-title"
          className={fieldClass}
          maxLength={24}
          value={config.titleOverride}
          placeholder={defaultTitle}
          onChange={(event) => onChange({ titleOverride: event.target.value })}
        />

        <label htmlFor="gpl-subtitle" className="text-xs text-white/50">
          {UI_COPY.subtitleOverride}
        </label>
        <input
          id="gpl-subtitle"
          className={fieldClass}
          maxLength={32}
          value={config.subtitleOverride}
          placeholder={defaultSubtitle}
          onChange={(event) => onChange({ subtitleOverride: event.target.value })}
        />

        <label className="flex items-center gap-2 text-xs text-white/60">
          <input
            id="gpl-show-subtitle"
            type="checkbox"
            checked={config.showSubtitle}
            onChange={(event) => onChange({ showSubtitle: event.target.checked })}
          />
          {UI_COPY.showSubtitle}
        </label>

        <label htmlFor="gpl-font" className="text-xs text-white/50">
          {UI_COPY.fontScale}
        </label>
        <input
          id="gpl-font"
          type="range"
          min={0.6}
          max={1.6}
          step={0.05}
          value={config.fontScale}
          onChange={(event) => onChange({ fontScale: Number(event.target.value) })}
        />
      </Section>

      <Section title={UI_COPY.style}>
        <label htmlFor="gpl-palette" className="text-xs text-white/50">
          {UI_COPY.palette}
        </label>
        <select
          id="gpl-palette"
          className={fieldClass}
          value={paletteId}
          onChange={(event) =>
            onChange({ paletteId: event.target.value, paletteLocked: true })
          }
        >
          {PALETTES.map((palette) => (
            <option key={palette.id} value={palette.id}>
              {palette.label}
            </option>
          ))}
        </select>

        <label htmlFor="gpl-bloom" className="text-xs text-white/50">
          {UI_COPY.bloom}
        </label>
        <input
          id="gpl-bloom"
          type="range"
          min={0}
          max={2}
          step={0.05}
          value={config.bloomStrength}
          onChange={(event) => onChange({ bloomStrength: Number(event.target.value) })}
        />

        <fieldset className="flex items-center gap-3">
          <legend className="text-xs text-white/50">{UI_COPY.quality}</legend>
          {QUALITY_ORDER.map((quality) => (
            <label key={quality} className="flex items-center gap-1 text-xs text-white/70">
              <input
                type="radio"
                name="gpl-quality"
                checked={config.quality === quality}
                onChange={() => onChange({ quality })}
              />
              {QUALITY_LABELS[quality]}
            </label>
          ))}
        </fieldset>
      </Section>

      <Section title={UI_COPY.performance}>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onFullscreen}
            className="rounded-md border border-white/15 bg-white/5 px-3 py-1 text-xs hover:border-pink-300/60"
          >
            {UI_COPY.fullscreen}
          </button>
          <button
            type="button"
            onClick={() => onReplay?.()}
            className="rounded-md border border-white/15 bg-white/5 px-3 py-1 text-xs hover:border-pink-300/60"
          >
            {UI_COPY.replay}
          </button>
        </div>
      </Section>

      <Section title={UI_COPY.myPresets}>
        <div className="flex gap-2">
          <input
            id="gpl-preset-name"
            aria-label={UI_COPY.presetName}
            className={fieldClass}
            value={presetName}
            placeholder={UI_COPY.presetName}
            onChange={(event) => setPresetName(event.target.value)}
          />
          <button
            type="button"
            onClick={() => {
              onSavePreset(presetName);
              setPresetName('');
            }}
            className="shrink-0 rounded-md border border-white/15 bg-white/5 px-3 py-1 text-xs hover:border-pink-300/60"
          >
            {UI_COPY.savePreset}
          </button>
        </div>
        {presets.length === 0 ? (
          <p className="text-xs text-white/35">还没有保存的预设</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {presets.map((preset) => (
              <li
                key={preset.id}
                className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-black/30 px-2 py-1"
              >
                <span className="truncate text-xs text-white/80">{preset.name}</span>
                <span className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    aria-label={`${UI_COPY.applyPreset} ${preset.name}`}
                    onClick={() => onApplyPreset(preset)}
                    className="rounded border border-white/15 px-2 py-0.5 text-xs hover:border-pink-300/60"
                  >
                    {UI_COPY.applyPreset}
                  </button>
                  <button
                    type="button"
                    aria-label={`${UI_COPY.deletePreset} ${preset.name}`}
                    onClick={() => onDeletePreset(preset.id)}
                    className="rounded border border-white/15 px-2 py-0.5 text-xs text-white/50 hover:border-red-300/60 hover:text-red-200"
                  >
                    {UI_COPY.deletePreset}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title={UI_COPY.photos}>
        <PhotoGallery
          photos={photos}
          onDownload={onDownloadPhoto}
          onDelete={onDeletePhoto}
        />
        <label className="flex items-center gap-2 text-xs text-white/60">
          <input
            type="checkbox"
            checked={photoAutoDownload}
            onChange={(event) => onPhotoAutoDownloadChange(event.target.checked)}
          />
          {UI_COPY.photoAutoDownload}
        </label>
      </Section>
    </aside>
  );
}