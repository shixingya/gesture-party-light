import type { SceneId } from '../types';

export interface SceneThumbProps {
  id: SceneId;
  active: boolean;
  onClick: () => void;
}

const LABELS: Record<SceneId, string> = {
  twelveGods: '十二花神',
  melody: '美乐蒂',
  wedding: '婚礼',
};

/** 十二朵花沿椭圆排布的缩略示意 */
function TwelveGodsThumb() {
  return (
    <g>
      <ellipse
        cx="24"
        cy="24"
        rx="13"
        ry="17"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        opacity="0.5"
      />
      {Array.from({ length: 12 }).map((_, index) => {
        const angle = (index / 12) * Math.PI * 2;
        const x = 24 + Math.cos(angle) * 13;
        const y = 24 + Math.sin(angle) * 17;
        return <circle key={index} cx={x} cy={y} r="2.4" fill="currentColor" />;
      })}
    </g>
  );
}

/** 花瓣环 + 顶部蝴蝶结的缩略示意 */
function MelodyThumb() {
  return (
    <g>
      {Array.from({ length: 8 }).map((_, index) => {
        const angle = (index / 8) * Math.PI * 2;
        const x = 24 + Math.cos(angle) * 12;
        const y = 26 + Math.sin(angle) * 12;
        return (
          <ellipse
            key={index}
            cx={x}
            cy={y}
            rx="5"
            ry="2.6"
            fill="currentColor"
            opacity="0.75"
            transform={`rotate(${(angle * 180) / Math.PI} ${x} ${y})`}
          />
        );
      })}
      <path
        d="M24 6 L18 12 L24 14 L30 12 Z"
        fill="currentColor"
        opacity="0.95"
      />
      <circle cx="24" cy="26" r="4" fill="none" stroke="currentColor" strokeWidth="1" />
    </g>
  );
}

/** 拱门 + 爱心环的缩略示意 */
function WeddingThumb() {
  return (
    <g>
      <path
        d="M10 42 L10 22 Q24 6 38 22 L38 42"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M24 34 C20 29 15 27 15 23 C15 20 18 19 20 21 C21 22 22 24 24 25 C26 24 27 22 28 21 C30 19 33 20 33 23 C33 27 28 29 24 34 Z"
        fill="currentColor"
        opacity="0.85"
      />
    </g>
  );
}

export function SceneThumb({ id, active, onClick }: SceneThumbProps) {
  return (
    <button
      type="button"
      aria-label={LABELS[id]}
      onClick={onClick}
      className={[
        'flex flex-col items-center gap-1 rounded-lg border px-3 py-2 text-xs transition',
        active
          ? 'border-pink-300 bg-pink-400/20 text-pink-100'
          : 'border-white/15 bg-white/5 text-white/70 hover:border-white/40 hover:text-white',
      ].join(' ')}
    >
      <svg viewBox="0 0 48 48" className="h-12 w-12" aria-hidden="true">
        {id === 'twelveGods' && <TwelveGodsThumb />}
        {id === 'melody' && <MelodyThumb />}
        {id === 'wedding' && <WeddingThumb />}
      </svg>
      <span>{LABELS[id]}</span>
    </button>
  );
}