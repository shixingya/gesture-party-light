import type { SceneId } from '../types';
import { SCENE_IDS } from '../core/config';
import { getScene } from '../shapes/registry';

export interface TemplateBarProps {
  onApply: (sceneId: SceneId, variantIndex: number) => void;
}

export function TemplateBar({ onApply }: TemplateBarProps) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/40 px-3 py-2 backdrop-blur">
      <span className="text-xs text-white/50">预设</span>
      {SCENE_IDS.map((id) => {
        const scene = getScene(id);
        return (
          <button
            key={id}
            type="button"
            aria-label={`应用${scene.label}预设`}
            onClick={() => onApply(id, 0)}
            className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-white/80 transition hover:border-pink-300/60 hover:text-pink-100"
          >
            {scene.label}模板
          </button>
        );
      })}
    </div>
  );
}