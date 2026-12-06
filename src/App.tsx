import { useCallback, useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import type { AppConfig, Intent, SceneId } from './types';
import { loadConfig, resolvePaletteId, saveConfig } from './core/config';
import {
  deletePreset,
  listPresets,
  savePreset,
  type SavedPreset,
} from './core/presets';
import { PARTICLE_CAPACITY, QUALITY_PRESETS } from './core/quality';
import { Stage } from './core/Stage';
import { SceneRenderer, computeCameraFraming } from './core/SceneRenderer';
import { Effects } from './core/Effects';
import { EffectController } from './core/EffectController';
import { createPointerController, type PointerBinding } from './core/useMouse';
import { useGesture } from './core/useGesture';
import { capturePhoto } from './core/camera/captureFrame';
import {
  createPhotoRecord,
  downloadPhoto,
} from './core/camera/photoFile';
import {
  loadPhotoAutoDownload,
  savePhotoAutoDownload,
} from './core/camera/photoPrefs';
import {
  createDefaultPhotoStore,
  type PhotoRecord,
  type PhotoStore,
} from './core/camera/photoStore';
import { shouldCaptureOnGesture } from './core/camera/photoTrigger';
import { LANDMARK_INDEX, type HandLandmarks } from './core/gesture/HandLandmarks';
import type { GestureKind } from './core/gesture/semantics';
import { SCENES, getScene } from './shapes/registry';
import { sampleTextPoints } from './shapes/TextPoints';
import { getPalette } from './themes/palettes';
import { COPY_VARIANTS, DEFAULT_NAMES } from './themes/templates';
import { fillTemplate, resolveNames } from './themes/copy';
import {
  buildExplosionClouds,
  mergeMorphClouds,
  splitMorphBudget,
} from './core/SceneBuilder';
import { ControlPanel } from './ui/ControlPanel';
import { TemplateBar } from './ui/TemplateBar';
import { StatusBadge } from './ui/StatusBadge';
import { UI_COPY } from './ui/copy';

/** 几何生成的固定种子，保证每次重建的点序一致 */
const SCENE_SEED = 20261206;
/** 副标题相对主标题的下移距离（世界单位） */
const SUBTITLE_OFFSET_Y = 2.6;
/** 控制面板的默认宽度（像素），用于相机安全区估算 */
const DEFAULT_PANEL_WIDTH = 288;
/** 特效尚未挂载时的意图兜底值 */
const FALLBACK_INTENT: Intent = {
  morphStrength: 1,
  rotation: { x: 0, y: 0 },
  pan: { x: 0, y: 0 },
  zoom: 1,
  sceneIndex: 0,
  petalRain: false,
  fireworks: 0,
  showText: true,
  presetReplay: 0,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

interface GestureState {
  kind: GestureKind;
  baseRotation: { x: number; y: number };
  basePalm: { x: number; y: number };
  baseHandScale: number;
  baseZoom: number;
}

export default function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const rendererRef = useRef<SceneRenderer | null>(null);
  const pointerRef = useRef<PointerBinding | null>(null);
  const effectsRef = useRef<Effects | null>(null);
  const effectControllerRef = useRef<EffectController | null>(null);
  const cameraRef = useRef({ distance: 60, centerY: 0, offsetX: 0 });
  const photoStoreRef = useRef<PhotoStore | null>(null);
  const gestureRef = useRef<GestureState>({
    kind: 'none',
    baseRotation: { x: 0, y: 0 },
    basePalm: { x: 0, y: 0 },
    baseHandScale: 1,
    baseZoom: 1,
  });

  const [config, setConfig] = useState<AppConfig>(() => loadConfig());
  const [variantIndex, setVariantIndex] = useState(0);
  const [uiVisible, setUiVisible] = useState(true);
  const [gestureEnabled, setGestureEnabled] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [presets, setPresets] = useState<SavedPreset[]>(() => listPresets());
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [photoAutoDownload, setPhotoAutoDownload] = useState<boolean>(() =>
    loadPhotoAutoDownload()
  );

  const configRef = useRef(config);
  configRef.current = config;
  const variantRef = useRef(variantIndex);
  variantRef.current = variantIndex;
  const uiVisibleRef = useRef(uiVisible);
  uiVisibleRef.current = uiVisible;
  const photoAutoDownloadRef = useRef(photoAutoDownload);
  photoAutoDownloadRef.current = photoAutoDownload;

  /** 重建 morph 目标点阵：几何 + 主标题 + 副标题 */
  const rebuildTargets = useCallback((): void => {
    const renderer = rendererRef.current;
    if (!renderer) return;

    const cfg = configRef.current;
    const scene = getScene(cfg.sceneId);
    const palette = getPalette(resolvePaletteId(cfg, cfg.sceneId));
    const preset = QUALITY_PRESETS[cfg.quality];
    const budget = splitMorphBudget(preset.morph);

    const geometry = scene.buildGeometry({
      seed: SCENE_SEED,
      geometryBudget: budget.geometry,
      palette,
    });
    const decoration = scene.buildDecoration({
      seed: SCENE_SEED,
      geometryBudget: preset.decoration,
      palette,
    });

    const variants = COPY_VARIANTS[cfg.sceneId];
    const variant = variants[variantRef.current % variants.length];
    const names = resolveNames(
      { name1: cfg.name1, name2: cfg.name2 },
      cfg.sceneId
    );
    const titleText = cfg.titleOverride.trim() || fillTemplate(variant.title, names);
    const subtitleText =
      cfg.subtitleOverride.trim() || fillTemplate(variant.subtitle, names);

    const anchor = scene.textAnchor;
    const titleCloud = sampleTextPoints(titleText, {
      fontSize: 240 * cfg.fontScale,
      maxWidth: anchor.maxWidth,
      budget: budget.title,
    });
    const subtitleCloud = cfg.showSubtitle
      ? sampleTextPoints(subtitleText, {
          fontSize: 240 * cfg.fontScale * 0.45,
          maxWidth: anchor.maxWidth * 0.45,
          budget: budget.subtitle,
        })
      : { positions: new Float32Array(0), colors: new Float32Array(0), count: 0 };

    // 几何与文字分属两个池：几何加性混合保持星尘感，文字普通混合保证笔画不被烧白
    const text = mergeMorphClouds([
      {
        cloud: titleCloud,
        offset: {
          x: anchor.position.x,
          y: anchor.position.y,
          z: anchor.position.z,
        },
      },
      {
        cloud: subtitleCloud,
        offset: {
          x: anchor.position.x,
          y: anchor.position.y - SUBTITLE_OFFSET_Y,
          z: anchor.position.z,
        },
      },
    ]);

    renderer.particles.setMorphTargets(geometry, geometry.count);
    renderer.particles.setTextTargets(text);
    const explosions = buildExplosionClouds(geometry, text);
    renderer.particles.setExplosionTargets(explosions.geometry);
    renderer.particles.setTextExplosionTargets(explosions.text);
    renderer.particles.setDecoration(decoration, {
      drift: 0.9,
      top: 26,
      bottom: -26,
    });
  }, []);

  /**
   * 依据场景包围盒自动取景。
   *
   * 右侧面板会占用一部分屏幕：相机按可用区宽度略微后退，
   * 同时向左偏移，让灯牌落在可用区中心（而不是被面板挡住或缩成小点）。
   */
  const frameCamera = useCallback((id: SceneId, animate: boolean): void => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const bounds = getScene(id).bounds;
    const safeRightPx = uiVisibleRef.current
      ? panelRef.current?.offsetWidth || DEFAULT_PANEL_WIDTH
      : 0;
    const framing = computeCameraFraming(
      bounds,
      renderer.camera.fov,
      renderer.camera.aspect,
      {
        viewportWidthPx: window.innerWidth || 1,
        safeRightPx,
      }
    );
    cameraRef.current.centerY = (bounds.min.y + bounds.max.y) / 2;
    if (animate) {
      gsap.to(cameraRef.current, {
        distance: framing.distance,
        offsetX: framing.offsetX,
        duration: 0.8,
        ease: 'power2.out',
      });
    } else {
      cameraRef.current.distance = framing.distance;
      cameraRef.current.offsetX = framing.offsetX;
    }
  }, []);

  const switchScene = useCallback((id: SceneId): void => {
    const stage = stageRef.current;
    if (!stage || id === stage.sceneId) return;
    setConfig((prev) => ({ ...prev, sceneId: id }));
    stage.setScene(id);
  }, []);

  /** 全屏演出模式：进入全屏并隐藏所有面板，只留灯牌与字幕 */
  const toggleFullscreen = useCallback((): void => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    setUiVisible(false);
    void document.documentElement.requestFullscreen?.();
  }, []);

  /** 把当前配置存为本地预设 */
  const handleSavePreset = useCallback((name: string): void => {
    const sceneLabel = getScene(configRef.current.sceneId).label;
    const stamp = new Date().toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
    });
    savePreset(name.trim() || `${sceneLabel} ${stamp}`, configRef.current);
    setPresets(listPresets());
    setNotice('预设已保存');
  }, []);

  /** 套用本地预设 */
  const handleApplyPreset = useCallback((preset: SavedPreset): void => {
    setConfig(preset.config);
    setVariantIndex(0);
    const stage = stageRef.current;
    if (stage && preset.config.sceneId !== stage.sceneId) {
      stage.setScene(preset.config.sceneId);
    }
    setNotice(`已套用预设「${preset.name}」`);
  }, []);

  /** 删除本地预设 */
  const handleDeletePreset = useCallback((id: string): void => {
    deletePreset(id);
    setPresets(listPresets());
  }, []);

  const applyTemplate = useCallback(
    (id: SceneId, variant: number): void => {
      const names = DEFAULT_NAMES[id];
      setConfig((prev) => ({
        ...prev,
        sceneId: id,
        name1: names.name1,
        name2: names.name2,
        titleOverride: '',
        subtitleOverride: '',
      }));
      setVariantIndex(variant);
      switchScene(id);
    },
    [switchScene]
  );

  /**
   * 拍一张当前摄像头画面，存入本地相册。
   *
   * autoDownload 表示这次拍照是否允许同时下载到本机：
   * 键盘拍照有用户点击，浏览器允许下载；手势拍照没有用户激活，
   * 自动下载会被浏览器拦截，所以手势路径传 false，只存入应用内相册。
   */
  const handleCapturePhoto = useCallback(
    async (autoDownload: boolean): Promise<void> => {
      const video = videoRef.current;
      const store = photoStoreRef.current;
      if (!video || !store) return;

      try {
        const shot = capturePhoto(video);
        if (!shot) {
          setNotice('摄像头还没准备好，稍后再拍');
          return;
        }

        const photo = createPhotoRecord(shot, Date.now());
        await store.add(photo);
        setPhotos(await store.list());

        const downloaded = autoDownload && photoAutoDownloadRef.current;
        if (downloaded) {
          downloadPhoto(photo);
        }
        setNotice(
          downloaded
            ? '已拍照，存入本地相册并下载到本机'
            : '已拍照，存入本地相册'
        );
      } catch {
        setNotice('拍照失败，请稍后重试');
      }
    },
    []
  );

  /** 删除一张本地照片 */
  const handleDeletePhoto = useCallback(async (id: string): Promise<void> => {
    const store = photoStoreRef.current;
    if (!store) return;
    await store.remove(id);
    setPhotos(await store.list());
  }, []);

  /** 把本地照片下载到本机 */
  const handleDownloadPhoto = useCallback((photo: PhotoRecord): void => {
    if (!downloadPhoto(photo)) {
      setNotice('下载失败，可稍后重试');
    }
  }, []);

  /** 切换「拍照同时下载到本机」 */
  const handlePhotoAutoDownloadChange = useCallback((enabled: boolean): void => {
    setPhotoAutoDownload(enabled);
    savePhotoAutoDownload(enabled);
  }, []);

  const handleGesture = useCallback(
    (kind: GestureKind, lm: HandLandmarks): void => {
      const stage = stageRef.current;
      if (!stage) return;

      const state = gestureRef.current;

      // 手离开画面：复位手势状态。
      // 不接管通道也不写意图，鼠标操作保持可用；
      // 复位后再次捏出 OK 手势会被当成「新的开始」，能再次拍照。
      if (kind === 'none') {
        state.kind = 'none';
        return;
      }

      const palm = lm[LANDMARK_INDEX.palmBase];
      const wrist = lm[LANDMARK_INDEX.wrist];
      const handScale = Math.max(
        0.02,
        Math.hypot(palm.x - wrist.x, palm.y - wrist.y)
      );
      const previous = state.kind;

      if (kind !== previous) {
        state.kind = kind;
        state.basePalm = { x: palm.x, y: palm.y };
        state.baseRotation = { ...stage.intent.rotation };
        state.baseZoom = stage.intent.zoom;
        state.baseHandScale = handScale;
      }

      // OK 手势：拍一张照存入本地相册。
      // 这是瞬时动作，不接管手势通道，避免打断鼠标正在进行的操作。
      if (kind === 'ok') {
        if (shouldCaptureOnGesture(previous, kind)) {
          // 手势拍照不自动下载：浏览器会拦截没有用户激活的下载
          void handleCapturePhoto(false);
        }
        return;
      }

      stage.activate('gesture');

      switch (kind) {
        case 'fist': {
          stage.write('gesture', { morphStrength: 1 });
          const dx = palm.x - state.basePalm.x;
          const dy = palm.y - state.basePalm.y;
          stage.write('gesture', {
            rotation: {
              x: state.baseRotation.x - dy * 3,
              y: state.baseRotation.y + dx * 3,
            },
          });
          stage.write('gesture', {
            zoom: clamp(
              state.baseZoom * (handScale / state.baseHandScale),
              0.8,
              1.6
            ),
          });
          break;
        }
        case 'open':
          stage.write('gesture', { morphStrength: 0 });
          break;
        case 'one':
          if (previous !== 'one') {
            const index = SCENES.findIndex((s) => s.id === stage.sceneId);
            switchScene(SCENES[(index + 1) % SCENES.length].id);
          }
          break;
        case 'two':
          if (previous !== 'two') {
            stage.write('gesture', { petalRain: !stage.intent.petalRain });
          }
          break;
        case 'three':
          if (previous !== 'three') {
            stage.write('gesture', { fireworks: 1 });
          }
          break;
        case 'four':
          if (previous !== 'four') {
            setVariantIndex((index) => {
              const total = COPY_VARIANTS[configRef.current.sceneId].length;
              return (index + 1) % total;
            });
          }
          break;
        default:
          break;
      }
    },
    [switchScene, handleCapturePhoto]
  );

  const { status, error } = useGesture({
    videoRef,
    onGesture: handleGesture,
    enabled: gestureEnabled,
  });

  // 创建渲染器、Stage 与鼠标通道
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const stage = new Stage(configRef.current.sceneId);
    const renderer = new SceneRenderer(container, PARTICLE_CAPACITY);
    renderer.setPixelRatioCap(QUALITY_PRESETS[configRef.current.quality].pixelRatio);
    const effects = new Effects(
      renderer.scene,
      QUALITY_PRESETS[configRef.current.quality].effectCap
    );
    stageRef.current = stage;
    rendererRef.current = renderer;
    effectsRef.current = effects;
    effectControllerRef.current = new EffectController(effects, () =>
      stageRef.current ? stageRef.current.intent : FALLBACK_INTENT
    );

    stage.onRebind = (id: SceneId) => {
      rebuildTargets();
      frameCamera(id, true);
    };

    const pointer = createPointerController({
      element: container,
      stage,
      onSceneChange: (id) => switchScene(id),
      onFireworks: () => stage.write('pointer', { fireworks: 1 }),
      onPetalRain: () =>
        stage.write('pointer', { petalRain: !stage.intent.petalRain }),
      onToggleMorph: () =>
        stage.write('pointer', {
          morphStrength: stage.intent.morphStrength > 0.5 ? 0 : 1,
        }),
      onToggleFullscreen: () => toggleFullscreen(),
      onToggleUi: () => setUiVisible((visible) => !visible),
      onSavePreset: () => handleSavePreset(''),
      onCapturePhoto: () => {
        // 键盘拍照有用户激活，可以同时下载到本机
        void handleCapturePhoto(true);
      },
    });
    pointerRef.current = pointer;

    rebuildTargets();
    frameCamera(configRef.current.sceneId, false);
    renderer.setCameraForBounds(getScene(configRef.current.sceneId).bounds, false);

    let resizeTimer = 0;
    const onResize = (): void => {
      renderer.resize();
      // 视口变化后重新取景：否则灯牌可能被裁掉或缩得过小
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        const current = stageRef.current;
        if (current) frameCamera(current.sceneId, false);
      }, 150);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);

    return () => {
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      pointer.dispose();
      effects.dispose();
      effectsRef.current = null;
      effectControllerRef.current = null;
      renderer.dispose();
      stageRef.current = null;
      rendererRef.current = null;
      pointerRef.current = null;
    };
  }, [
    rebuildTargets,
    frameCamera,
    switchScene,
    toggleFullscreen,
    handleSavePreset,
    handleCapturePhoto,
  ]);

  // 渲染循环：把意图应用到渲染层
  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const loop = (now: number): void => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      const stage = stageRef.current;
      const renderer = rendererRef.current;
      if (!stage || !renderer) return;

      stage.update(dt);
      const intent = stage.intent;
      const camera = cameraRef.current;

      renderer.lightGroup.rotation.set(intent.rotation.x, intent.rotation.y, 0);
      renderer.camera.position.set(
        intent.pan.x + camera.offsetX,
        camera.centerY + intent.pan.y,
        camera.distance / intent.zoom
      );
      renderer.camera.lookAt(
        intent.pan.x + camera.offsetX,
        camera.centerY + intent.pan.y,
        0
      );
      renderer.particles.update(dt, intent.morphStrength, Math.random);
      effectControllerRef.current?.update(dt);
      renderer.render();
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // 文案或样式变化后延迟重建（文字重采样走防抖，避免输入时掉帧）
  useEffect(() => {
    const timer = window.setTimeout(() => {
      rebuildTargets();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [config, variantIndex, rebuildTargets]);

  // 质量档位变化时重建特效池（特效上限随档位变化），并同步渲染像素比上限
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const preset = QUALITY_PRESETS[config.quality];
    renderer.setPixelRatioCap(preset.pixelRatio);
    effectsRef.current?.dispose();
    const effects = new Effects(renderer.scene, preset.effectCap);
    effectsRef.current = effects;
    effectControllerRef.current = new EffectController(effects, () =>
      stageRef.current ? stageRef.current.intent : FALLBACK_INTENT
    );
  }, [config.quality]);

  // 辉光强度与配色独立生效，无需重建点阵
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const cfg = configRef.current;
    const palette = getPalette(resolvePaletteId(cfg, cfg.sceneId));
    renderer.setBloomStrength(cfg.bloomStrength * palette.bloom);
  }, [config.bloomStrength, config.paletteId, config.paletteLocked, config.sceneId]);

  // 面板显隐变化后重新取景，避免灯牌被面板遮挡
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    frameCamera(stage.sceneId, true);
  }, [uiVisible, frameCamera]);

  // 本地相册：初始化照片存储并读回已保存的照片
  useEffect(() => {
    const store = createDefaultPhotoStore();
    photoStoreRef.current = store;
    void store.list().then(setPhotos);
    return () => {
      photoStoreRef.current = null;
    };
  }, []);

  // 配置持久化
  useEffect(() => {
    saveConfig(config);
  }, [config]);

  // 提示信息自动消失
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black text-white">
      <div ref={containerRef} className="absolute inset-0" />

      <video
        ref={videoRef}
        muted
        playsInline
        className={[
          'absolute bottom-4 left-4 h-24 w-32 rounded-lg border border-white/10 object-cover opacity-50',
          uiVisible ? '' : 'hidden',
        ].join(' ')}
      />

      {uiVisible ? (
        <>
          <div className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2">
            <div className="pointer-events-auto">
              <TemplateBar onApply={applyTemplate} />
            </div>
          </div>
          <div ref={panelRef} className="absolute right-0 top-0 h-full">
            <ControlPanel
              config={config}
              onChange={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
              onSceneChange={(id) => switchScene(id)}
              onSavePreset={handleSavePreset}
              onFullscreen={() => toggleFullscreen()}
              variantIndex={variantIndex}
              onVariantChange={setVariantIndex}
              presets={presets}
              onApplyPreset={handleApplyPreset}
              onDeletePreset={handleDeletePreset}
              photos={photos}
              onDownloadPhoto={handleDownloadPhoto}
              onDeletePhoto={handleDeletePhoto}
              photoAutoDownload={photoAutoDownload}
              onPhotoAutoDownloadChange={handlePhotoAutoDownloadChange}
              onReplay={() => {
                const stage = stageRef.current;
                if (!stage) return;
                stage.setScene(stage.sceneId);
              }}
            />
          </div>
        </>
      ) : null}

      <div
        data-testid="status-bar"
        className={[
          'absolute bottom-4 right-80 flex items-center gap-3',
          uiVisible ? '' : 'hidden',
        ].join(' ')}
      >
        <StatusBadge status={status} message={error ?? undefined} />
        <button
          type="button"
          onClick={() => setGestureEnabled((enabled) => !enabled)}
          className="rounded-full border border-white/15 bg-black/40 px-3 py-1 text-xs text-white/70 backdrop-blur hover:text-white"
        >
          {gestureEnabled ? UI_COPY.gestureOn : UI_COPY.gestureOff}
        </button>
      </div>

      {notice ? (
        <div className="absolute bottom-20 left-1/2 -translate-x-1/2 rounded-full border border-white/15 bg-black/60 px-4 py-1 text-xs text-white/80">
          {notice}
        </div>
      ) : null}
    </div>
  );
}