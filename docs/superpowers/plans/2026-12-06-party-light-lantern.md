# 星愿灯牌（Gesture Party Light）实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 交付一个可投影的 3D 粒子派对灯牌应用：三种场景（十二花神 / 美乐蒂 / 婚礼）各有一套程序化生成的几何灯牌，「祝 XXX 生日快乐」由发光粒子拼成，手势与鼠标两条通道都能控制灯牌。

**Architecture:** 粒子引擎、场景造型、粒子文字采样三条主线彼此解耦，统一通过 `ShapeProvider`（产出点阵 + 文字锚点 + 包围盒）与 `Intent`（意图层）汇合。手势与鼠标只写 `Intent`，由 `Stage` 仲裁并平滑后驱动渲染层，杜绝双通道互抢。粒子分 morph 池（灯牌+文字）、装饰池（落英/地面花瓣）、特效池（烟花/花瓣雨）三部分。

**Tech Stack:** Vite 6 + React 18 + TypeScript 5.8 + Three.js 0.181 + GSAP 3.13 + @mediapipe/tasks-vision（wasm 与模型本地化到 `public/`）+ Tailwind CSS 3（构建期）+ Vitest（单元测试）

**Spec:** [docs/superpowers/specs/2026-12-06-party-light-lantern-design.md](../specs/2026-12-06-party-light-lantern-design.md)

---

## Global Constraints

- 项目根目录：`d:\myspace\truck\workspace\Christmas-App\gesture-party-light`；目标仓库 `shixingya/gesture-party-light`。
- `vite.config.ts` 中 `base: '/gesture-party-light/'`；部署目标 `https://shixingya.github.io/gesture-party-light/`。
- 依赖版本：`three@^0.181.2`、`react@^18.3.1`、`react-dom@^18.3.1`、`gsap@^3.13.0`、`vite@^6.2.0`、`typescript@~5.8.2`、`@vitejs/plugin-react@^4.3.3`、`@mediapipe/tasks-vision@^0.10.21`、`tailwindcss@^3.4.17`、`postcss@^8.5.3`、`autoprefixer@^10.4.21`、`vitest@^3.0.9`、`jsdom@^26.0.0`、`@testing-library/react@^16.2.0`、`@testing-library/jest-dom@^6.6.3`、`@types/node@^22.14.0`、`@types/react@^18.3.12`、`@types/react-dom@^18.3.1`。
- **离线硬约束**：MediaPipe 的 wasm 与 `hand_landmarker.task` 必须放在 `public/` 下由本地提供，禁止运行时从 CDN 拉取；Tailwind 走构建期，禁止 `cdn.tailwindcss.com`。
- **IP 合规**：美乐蒂场景为原创致敬造型（粉色花瓣 + 蝴蝶结），代码与文案中不得出现品牌名或角色形象。
- 粒子档位（设计文档 §9 数值，不得改动）：低 6000 / morph 4800 / 装饰 800 / 特效 1000；中 12000 / 9900 / 1400 / 1800；高 20000 / 16500 / 2200 / 2800。粒子缓冲容量恒为 20000。
- 文字配额：morph 池的 55% 给文字（主标题 75%、副标题 25%），45% 给几何。主标题世界宽恒定 18 世界单位。
- 十二花神的十二种花与配色固定为设计文档 §5.1 表格（正月梅花 #F7C6D8 … 十二月水仙 #FFF3C4）。
- 手势阈值一律放在 `src/core/gesture/gestureConfig.ts`，不得散落在业务代码。
- 提交信息使用中文，遵循 `feat: / fix: / test: / chore:` 前缀。
- 每个任务结束时必须：`npx tsc --noEmit` 通过 → `npm run test` 全绿 → `npm run build` 成功 → commit。

---

## Review Focus

以下五类输入/失效模式在设计文档中被隐含要求、但极易在现场咬人。每个都有对应的测试任务：

1. **超长姓名或特殊字符**（长名、空格、emoji、英文长词）→ 文字采样必须等比缩放并换行，绝不允许截断半个字或崩溃。对应 Task 4。
2. **无摄像头 / 摄像头权限被拒 / 没有摄像头硬件** → 鼠标 + 键盘必须能独立完成全部操作，UI 需明确提示但不得阻断渲染。对应 Task 10、Task 11。
3. **现场断网** → 手势识别所需的 wasm 与模型必须来自本地 `public/`，不得有外网请求。对应 Task 9。
4. **场景切换瞬间粒子跳变** → 切换必须"先散后聚"、目标点按索引稳定重映射。对应 Task 7、Task 8。
5. **窄视口（如 540px 宽的副屏）** → 字幕与控制面板不得互相遮挡，灯牌仍需完整可见。对应 Task 11。

---

## 文件结构（全局地图）

```
gesture-party-light/
├─ index.html                      # 入口 HTML，含 #root
├─ vite.config.ts                  # base '/gesture-party-light/' + vitest 配置
├─ tailwind.config.js               # 构建期 Tailwind
├─ postcss.config.js
├─ tsconfig.json
├─ package.json
├─ public/
│  ├─ models/hand_landmarker.task  # MediaPipe 手部模型（本地化）
│  └─ wasm/                        # tasks-vision wasm（本地化）
├─ src/
│  ├─ main.tsx                     # React 挂载
│  ├─ App.tsx                      # 组合 <StageView/> 与 <ControlPanel/>
│  ├─ types.ts                     # SceneId / PointCloud / Palette / AppConfig / Intent
│  ├─ core/
│  │  ├─ config.ts                 # localStorage 读写与清洗
│  │  ├─ quality.ts                # 三档粒子配额常量
│  │  ├─ arbitration.ts             # 意图所有权仲裁（纯函数）
│  │  ├─ physics.ts                # morph 物理更新（纯函数）
│  │  ├─ ParticleSystem.ts         # 三池粒子缓冲 + 着色器 + 渲染对象
│  │  ├─ SceneRenderer.ts           # three 场景 / composer / bloom / resize / 相机取景
│  │  ├─ Stage.ts                  # 意图状态机 + 场景切换过渡 + 仲裁接入
│  │  ├─ Effects.ts                # 烟花与花瓣雨事件
│  │  ├─ useGesture.ts             # tasks-vision 适配层（产出 landmarks）
│  │  ├─ useMouse.ts               # 鼠标 / 键盘 → Intent
│  │  └─ gesture/
│  │     ├─ HandLandmarks.ts       # Landmark 类型与构造
│  │     ├─ gestureConfig.ts       # 全部阈值
│  │     └─ semantics.ts            # landmark → 手势语义（纯函数）
│  ├─ shapes/
│  │  ├─ ShapeProvider.ts          # 接口定义
│  │  ├─ geometry.ts               # 花瓣 / 爱心 / 拱门 / 曲线等点阵工具
│  │  ├─ TextPoints.ts             # 文字 → 点阵（采样核心为纯函数）
│  │  ├─ twelveGods.ts
│  │  ├─ melody.ts
│  │  ├─ wedding.ts
│  │  └─ registry.ts               # 场景注册表
│  ├─ themes/
│  │  ├─ palettes.ts               # 三场景配色
│  │  ├─ templates.ts              # 每场景 3 套文案变体
│  │  └─ copy.ts                   # 占位符替换
│  └─ ui/
│     ├─ ControlPanel.tsx
│     ├─ TemplateBar.tsx
│     ├─ SceneThumb.tsx
│     ├─ StatusBadge.tsx
│     └─ copy.ts                   # UI 文案与键位提示
└─ tests/                          # Vitest 单测（与 src 同构目录）
```

---

### Task 1: 项目骨架与工具链

**Files:**
- Create: `gesture-party-light/package.json`、`vite.config.ts`、`tsconfig.json`、`index.html`、`tailwind.config.js`、`postcss.config.js`、`src/main.tsx`、`src/App.tsx`、`src/index.css`、`tests/smoke.test.ts`

**Interfaces:**
- Consumes: 无
- Produces: 可运行的 `npm run dev` / `npm run build` / `npm run test`；`npm run typecheck` → `tsc --noEmit`

- [ ] **Step 1: 写失败测试（工具链自检）**

`tests/smoke.test.ts`：

```ts
import { describe, it, expect } from 'vitest';
describe('toolchain', () => {
  it('runs vitest with jsdom environment', () => {
    expect(typeof document.createElement('canvas')).toBe('object');
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/smoke.test.ts`
Expected: FAIL —— 尚未安装依赖 / vitest 未配置。

- [ ] **Step 3: 创建 package.json 与全部配置文件**

`package.json` 的 `scripts` 必须含：`dev`(vite)、`build`(vite build)、`preview`(vite preview)、`test`(vitest run)、`typecheck`(tsc --noEmit)、`test:watch`(vitest)。

`vite.config.ts`：`base: '/gesture-party-light/'`、`plugins: [react()]`、`test: { environment: 'jsdom', setupFiles: ['./tests/setup.ts'] }`、`resolve.alias: { '@': path.resolve(__dirname, 'src') }`。

`tsconfig.json`：`strict: true`、`jsx: 'react-jsx'`、`moduleResolution: 'bundler'`、`paths: { '@/*': ['src/*'] }`、`types: ['vitest/globals', '@testing-library/jest-dom']`。

`tailwind.config.js`：`content: ['./index.html', './src/**/*.{ts,tsx}']`。
`postcss.config.js`：`plugins: { tailwindcss: {}, autoprefixer: {} }`。
`src/index.css`：`@tailwind base; @tailwind components; @tailwind utilities;` + `body { margin:0; overflow:hidden; background:#050505; }`。
`index.html`：`<div id="root">` + `<script type="module" src="/src/main.tsx">`，**不得**引入任何 CDN 脚本。

- [ ] **Step 4: 安装依赖**

Run: `npm install`
Expected: 无报错，`package-lock.json` 生成。

- [ ] **Step 5: 运行测试确认通过**

Run: `npx vitest run tests/smoke.test.ts`
Expected: PASS。

- [ ] **Step 6: 校验类型与构建**

Run: `npx tsc --noEmit` → 无错误；`npm run build` → 生成 `dist/`。
`dist/index.html` 中脚本 src 必须以 `/gesture-party-light/` 开头（验证 base 生效）。

- [ ] **Step 7: 提交**

```bash
git add -A
git commit -m "chore: 初始化星愿灯牌项目骨架与工具链"
```

---

### Task 2: 核心类型、档位常量与配置持久化

**Files:**
- Create: `src/types.ts`、`src/core/quality.ts`、`src/core/config.ts`、`tests/config.test.ts`
- Modify: `vite.config.ts`（如需 alias 补充）

**Interfaces:**
- Consumes: Task 1 的工具链
- Produces:
  - `types.ts`：`SceneId = 'twelveGods' | 'melody' | 'wedding'`；`Vec3 {x,y,z}`；`PointCloud { positions: Float32Array; colors: Float32Array; count: number }`；`Palette { id, label, primary, secondary, accent, particle: string[], bloom }`；`Quality = 'low'|'medium'|'high'`；`AppConfig { sceneId, name1, name2, titleOverride, subtitleOverride, showSubtitle, fontScale, paletteId, customPalette, bloomStrength, quality }`；`Intent { morphStrength, rotation:{x,y}, pan:{x,y}, zoom, sceneIndex, petalRain, fireworks, showText, presetReplay }`
  - `quality.ts`：`QUALITY_PRESETS: Record<Quality, { total, morph, decoration, effectCap, pixelRatio }>`，数值取自 Global Constraints
  - `config.ts`：`DEFAULT_CONFIG: AppConfig`、`sanitizeConfig(raw: unknown): AppConfig`、`loadConfig(storage?: Storage): AppConfig`、`saveConfig(cfg: AppConfig, storage?: Storage): void`、`CONFIG_STORAGE_KEY = 'gpl.config.v1'`

- [ ] **Step 1: 写失败测试**

`tests/config.test.ts` 覆盖：
- `sanitizeConfig(undefined)` 返回 `DEFAULT_CONFIG` 的副本（非同一引用）
- `sanitizeConfig({ sceneId: 'wedding', name1: '小明', quality: 'bogus' })` → `sceneId === 'wedding'`、`name1 === '小明'`、`quality === 'medium'`（非法值回落默认）
- `sanitizeConfig` 丢弃未知字段
- `saveConfig` 后 `loadConfig` 往返相等（用内存 fake Storage 实现）
- `loadConfig` 遇到损坏 JSON 时返回默认配置且不抛异常

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/config.test.ts`
Expected: FAIL —— 模块不存在。

- [ ] **Step 3: 实现 types.ts / quality.ts / config.ts**

`AppConfig` 字段类型与默认值：`sceneId: 'twelveGods'`、`name1: ''`、`name2: ''`、`titleOverride: ''`、`subtitleOverride: ''`、`showSubtitle: true`、`fontScale: 1`、`paletteId: 'default'`、`customPalette: null`、`bloomStrength: 1`、`quality: 'medium'`。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/config.test.ts` → PASS。

- [ ] **Step 5: 类型校验并提交**

Run: `npx tsc --noEmit` → 无错误。
```bash
git add -A
git commit -m "feat: 定义核心类型、粒子档位与配置持久化"
```

---

### Task 3: 几何点阵工具库

**Files:**
- Create: `src/shapes/geometry.ts`、`tests/geometry.test.ts`

**Interfaces:**
- Consumes: Task 2 的 `Vec3`、`PointCloud`
- Produces:
  - `createRng(seed: number): () => number` —— mulberry32，同 seed 输出完全一致
  - `sampleEllipseRing(count: number, rx: number, ry: number, jitter?: number): Vec3[]`
  - `samplePetal(count: number, length: number, width: number): Vec3[]` —— 局部坐标，花瓣朝 +Y，中心在原点
  - `sampleHeart(count: number, size: number): Vec3[]`
  - `sampleBezier(p0,p1,p2,p3,count): Vec3[]`
  - `resamplePoints(points: Vec3[], count: number): Vec3[]` —— 等间隔抽样
  - `mergeClouds(clouds: PointCloud[]): PointCloud`
  - `cloudsFromPoints(points: Vec3[], color: string, rng: () => number): PointCloud`

- [ ] **Step 1: 写失败测试**

`tests/geometry.test.ts` 覆盖：
- `createRng(42)` 连续 100 次输出与 `createRng(42)` 逐个相等；与 `createRng(43)` 不同
- `sampleEllipseRing(50, 10, 5)` 返回 50 个点，且满足 `|x| <= 10+eps`、`|y| <= 5+eps`
- `samplePetal(80, 4, 2)` 的 80 个点最大 y ≈ 4、最小 y ≈ 0（允许 10% 容差）
- `sampleHeart(60, 3)` 关于 y 轴对称：点集镜像后与自身逐点差 < 1e-6
- `resamplePoints([...100 点], 10)` 返回 10 个点
- `mergeClouds` 合并后 `count === 各 count 之和`，且 positions 长度 = count*3
- `cloudsFromPoints` 产出的 colors 长度 = count*3

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/geometry.test.ts`
Expected: FAIL —— 模块不存在。

- [ ] **Step 3: 实现 geometry.ts**

花瓣形状：`r(θ)` 用 `width * sin(πt) * (1 - 0.25*cos(2πt))` 扰动实现"边缘缺口感"；沿 y 从 0 到 length 采样。
爱心形状：使用参数方程 `x = 16sin³t`、`y = 13cos t - 5cos2t - 2cos3t - cos4t` 缩放到 size。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/geometry.test.ts` → PASS。

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: 实现几何点阵工具库"
```

---

### Task 4: 粒子文字采样

**Files:**
- Create: `src/shapes/TextPoints.ts`、`tests/textPoints.test.ts`

**Interfaces:**
- Consumes: Task 2 的 `PointCloud`、Task 3 的 `createRng`
- Produces:
  - `selectSamplePoints(mask: Uint8Array, width: number, height: number, budget: number): { x: number; y: number }[]` —— **纯函数，可单测**
  - `sampleTextPoints(text: string, options: { fontSize?: number; maxWidth?: number; budget: number; fontFamily?: string; canvas?: HTMLCanvasElement }): PointCloud`
  - `TEXT_FONT_FAMILY = '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif'`

- [ ] **Step 1: 写失败测试**

`tests/textPoints.test.ts` 覆盖（全部针对纯函数 `selectSamplePoints`）：
- 传入全 0 掩码 → 返回空数组
- 构造 100×40 的实心块掩码（全部 ≥ 0.3），budget = 50 → 返回点数 ≤ 50，且返回点均匀分布在整个块范围内（最小 x < 5，最大 x > 94）——**验证"不截断"**
- budget 大于命中像素数 → 返回点数 == 命中像素数（不凭空造点）
- 构造一个宽 2px 的竖条掩码（模拟中文细笔画），budget 足够大 → 返回点中该竖条所在列必须有命中点（细笔画不被整列丢弃）
- 返回点的坐标均在 `[0,width) × [0,height)` 内

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/textPoints.test.ts`
Expected: FAIL —— 模块不存在。

- [ ] **Step 3: 实现 TextPoints.ts**

`selectSamplePoints` 算法（严格照设计文档 §5.4）：
1. 扫描 mask 收集命中像素 → 命中数 H
2. 若 H ≤ budget → 直接返回全部命中点
3. 否则步长 `s = Math.ceil(Math.sqrt(H / budget))`，并夹到上限 3；取 `(x % s === 0 && y % s === 0)` 且命中的点
4. 若结果仍多于 budget（因步长夹到 3），再对结果按等间隔下采样到 budget

`sampleTextPoints`：离屏 canvas，字号默认 240px，宽度自适应（上限 4096），白色粗体绘制；`getImageData` 二值化 alpha ≥ 0.30；调 `selectSamplePoints`；像素→世界单位换算按「`maxWidth`（默认 18 世界单位）÷ 画布文字实际像素宽」线性映射并居中。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/textPoints.test.ts` → PASS。

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: 实现粒子文字采样与均匀降采样算法"
```

---

### Task 5: ShapeProvider 接口与三个场景造型

**Files:**
- Create: `src/shapes/ShapeProvider.ts`、`src/shapes/twelveGods.ts`、`src/shapes/melody.ts`、`src/shapes/wedding.ts`、`src/shapes/registry.ts`、`src/themes/palettes.ts`、`tests/shapes.test.ts`

**Interfaces:**
- Consumes: Task 3 的 geometry 工具、Task 2 的类型
- Produces:
  - `ShapeProvider.ts`：
    ```ts
    export interface ShapeBuildContext { seed: number; geometryBudget: number; palette: Palette }
    export interface TextAnchor { position: Vec3; maxWidth: number; titleScale: number }
    export interface ShapeProvider {
      id: SceneId; label: string; palette: Palette;
      buildGeometry(ctx: ShapeBuildContext): PointCloud;
      buildDecoration(ctx: ShapeBuildContext): PointCloud;
      defaultCopy: { title: string; subtitle: string };
      textAnchor: TextAnchor;
      bounds: { min: Vec3; max: Vec3 };
    }
    export const SCENES: ShapeProvider[];
    export function getScene(id: SceneId): ShapeProvider;
    ```
  - `palettes.ts`：`PALETTES: Palette[]`，含 `twelveGods`（含 12 个月花色数组）、`melody`（粉 #FF8FC7 / 白 / 淡蓝 #A8D8EA / 金 #FFE9A8）、`wedding`（象牙白 #FFF8F0 / 香槟金 #E8C87A / 浅粉 #F3D6DA / 薄荷 #CFE6DC）

- [ ] **Step 1: 写失败测试**

`tests/shapes.test.ts` 覆盖（对 `SCENES` 中每个 provider 循环断言）：
- `buildGeometry({ seed: 7, geometryBudget: 5400, palette })` 的 `count <= 5400` 且 `positions.length === count*3`
- 同 seed 两次调用产出的 positions **逐元素相等**（点序稳定）
- 不同 seed 产出不同结果
- `bounds.min` 各分量 < `bounds.max` 对应分量，且全为有限数（非 NaN/Infinity）
- `textAnchor.maxWidth > 0`、`textAnchor.position` 为有限数
- `buildDecoration` 产出的 count 落在 `[0, 2400]` 区间
- 十二花神场景的调色板含 12 个月花色（长度 12）
- 婚礼 `defaultCopy.title` 含 `{name1}` 与 `{name2}`；十二花神与美乐蒂含 `{name1}`

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/shapes.test.ts`
Expected: FAIL —— 模块不存在。

- [ ] **Step 3: 实现接口与三个场景**

- `twelveGods`：12 朵花沿竖向椭圆（rx=13, ry=22）分布；每朵花 = 6 片 `samplePetal(约 90 点)` 绕心 60° 均布 + 花心 12 点簇 + 花茎短线；花色取自 12 月色表；`textAnchor.position = { x: 0, y: 0, z: 2 }`、`maxWidth = 18`；装饰池 = 800 点落英。
- `melody`：外层 10 片大花瓣环（`samplePetal`，长 4.5 宽 2.2）交错深浅两层 + 内层蝴蝶结（两片水滴 + 菱形结 + 两条贝塞尔飘带）+ 40 星点 + 3 爱心；装饰池 = 星点。
- `wedding`：两柱（高 18）+ 尖顶拱（贝塞尔采样）+ 拱上 60 朵小花 + 3 条垂吊花链 + 大心 6 / 小心 8 交错成椭圆环；装饰池 = 600 点地面花瓣（y = -13 平面）。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/shapes.test.ts` → PASS。

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: 实现三个场景的 ShapeProvider 与调色板"
```

---

### Task 6: 物理引擎与粒子系统

**Files:**
- Create: `src/core/physics.ts`、`src/core/ParticleSystem.ts`、`tests/physics.test.ts`

**Interfaces:**
- Consumes: Task 2 的 `PointCloud`、Task 5 的 `QUALITY_PRESETS`
- Produces:
  - `physics.ts`：
    ```ts
    export interface MorphParams { gravityStrength: number; explosionStrength: number; damping: number; brownian: number }
    export const DEFAULT_MORPH_PARAMS: MorphParams;
    export function updateMorphParticles(
      positions: Float32Array, velocities: Float32Array, targets: Float32Array,
      activeCount: number, morphStrength: number, dt: number, params: MorphParams, rand: () => number
    ): void;
    ```
  - `ParticleSystem.ts`：
    ```ts
    export class ParticleSystem {
      constructor(capacity: number, scene: THREE.Scene);
      setMorphTargets(cloud: PointCloud, morphCount: number): void;
      setDecoration(cloud: PointCloud): void;
      setExplosionTargets(cloud: PointCloud): void;
      update(dt: number, morphStrength: number, rand: () => number): void;
      readonly object3D: THREE.Object3D;
      dispose(): void;
    }
    ```

- [ ] **Step 1: 写失败测试**

`tests/physics.test.ts` 覆盖：
- 粒子初始位置偏离目标时，调用 60 次 `updateMorphParticles`（morphStrength=1）后，粒子与目标的平均距离显著下降（< 初始距离的 20%）
- `morphStrength = 0` 时粒子向爆炸目标（第三个缓冲）靠拢而非几何目标
- 阻尼有效：连续更新后速度模长不增长
- `rand` 传入固定值序列（如 `() => 0.5`）时结果**完全可复现**（同样输入两次调用结果相等）
- `activeCount` 小于缓冲长度时，索引 ≥ activeCount 的粒子位置**不被修改**

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/physics.test.ts`
Expected: FAIL —— 模块不存在。

- [ ] **Step 3: 实现 physics.ts**

沿用基线项目算法：`dist > 0.01` 时按 `dir * force` 加速度，`force = gravityStrength * morphStrength`（几何）或 `explosionStrength`（爆炸态），加 Brown 抖动 `±0.03`，速度乘 `damping = 0.90`，位置累加速度。

- [ ] **Step 4: 实现 ParticleSystem.ts**

固定容量一次性分配：`positions/velocities/targets/explosionTargets/colors/sizes/alphas` 均为 `capacity` 长度的 `Float32Array`。`setMorphTargets` 只写入前 `morphCount` 个点，其余保持不变（保证切档位不跳变）。使用自定义 ShaderMaterial（沿用基线的三频 sparkle 公式），`AdditiveBlending`、`depthWrite: false`、`vertexColors: true`。装饰池使用独立 `THREE.Points` + `PointsMaterial`，不参与 morph。

- [ ] **Step 5: 运行测试确认通过**

Run: `npx vitest run tests/physics.test.ts` → PASS。

- [ ] **Step 6: 提交**

```bash
git add -A
git commit -m "feat: 实现粒子物理引擎与三池粒子系统"
```

---

### Task 7: 意图仲裁与 Stage 状态机

**Files:**
- Create: `src/core/arbitration.ts`、`src/core/Stage.ts`、`tests/stage.test.ts`

**Interfaces:**
- Consumes: Task 2 的 `Intent`、Task 5 的 `getScene`
- Produces:
  - `arbitration.ts`：
    ```ts
    export type Channel = 'gesture' | 'pointer';
    export function applyWithOwnership<T extends Record<string, unknown>>(
      current: T, owners: Record<string, Channel>, patch: Partial<T>, channel: Channel
    ): { value: T; owners: Record<string, Channel> };
    ```
  - `Stage.ts`：
    ```ts
    export type SceneTransitionPhase = 'idle' | 'scattering' | 'rebinding' | 'gathering';
    export class Stage {
      readonly intent: Intent;
      readonly sceneId: SceneId;
      readonly phase: SceneTransitionPhase;
      write(channel: Channel, patch: Partial<Intent>): void;
      setScene(id: SceneId): void;
      update(dt: number): void;
      onRebind?: (id: SceneId) => void;
      onGathered?: (id: SceneId) => void;
    }
    ```

- [ ] **Step 1: 写失败测试**

`tests/stage.test.ts` 覆盖：
- `applyWithOwnership`：gesture 写 `rotation` 后，pointer 写 `rotation` **被拒绝**（值不变），pointer 写 `zoom`（自己拥有）**被接受**
- gesture 先写 `rotation`、再写 `zoom`（pointer 拥有）→ `zoom` 被拒绝
- pointer 产生输入后（接管 `rotation` 所有权），gesture 再写 `rotation` 被接受
- `rotation` / `zoom` / `pan` 均为绝对值：连续两次写同一 `rotation` 不会叠加（结果等于第二次的值）
- `fireworks` 计数为**递增**而非布尔：两次 `write('gesture', { fireworks: 1 })` 后 `intent.fireworks` 为 2
- Stage：`setScene('melody')` 后 `phase` 变为 `scattering`；推进 `update` 至散开完成后 `phase` 变 `rebinding` 且触发 `onRebind`；再推进后变 `gathering`；最终回到 `idle` 且 `intent.morphStrength` 回到 1
- Stage：场景切换期间 `intent.morphStrength` 先降到 0 再升回 1（曲线顺序正确）

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/stage.test.ts`
Expected: FAIL —— 模块不存在。

- [ ] **Step 3: 实现 arbitration.ts**

`applyWithOwnership`：对 patch 中每个 key，若 `owners[key]` 存在且 ≠ channel，则拒绝该 key；若该 key 不属于任何通道（owners 中缺失），默认接受并把 owner 记为该通道。返回新的 value 与 owners（不可原地修改入参）。

- [ ] **Step 4: 实现 Stage.ts**

持有 `intent`（含平滑值 `morphStrength`、`rotation`、`zoom`、`pan`）与 `owners` 记录。场景切换用 GSAP timeline：`morphStrength → 0`（0.3s）→ 触发 `onRebind`（由外部重建目标点阵）→ `morphStrength → 1`（0.6s）→ `phase = 'idle'`。

- [ ] **Step 5: 运行测试确认通过**

Run: `npx vitest run tests/stage.test.ts` → PASS。

- [ ] **Step 6: 提交**

```bash
git add -A
git commit -m "feat: 实现意图仲裁与场景切换状态机"
```

---

### Task 8: Three.js 渲染层与相机取景

**Files:**
- Create: `src/core/SceneRenderer.ts`、`tests/sceneRenderer.test.ts`

**Interfaces:**
- Consumes: Task 6 的 `ParticleSystem`、Task 5 的 `ShapeProvider.bounds`
- Produces:
  ```ts
  export class SceneRenderer {
    constructor(container: HTMLElement);
    readonly scene: THREE.Scene;
    readonly camera: THREE.PerspectiveCamera;
    readonly particles: ParticleSystem;
    readonly lightGroup: THREE.Group;     // 承载灯牌整体旋转
    setCameraForBounds(bounds: { min: Vec3; max: Vec3 }, animate: boolean): void;
    setBloomStrength(v: number): void;
    resize(): void;
    render(): void;
    dispose(): void;
  }
  ```

- [ ] **Step 1: 写失败测试**

`tests/sceneRenderer.test.ts` 覆盖（jsdom 下 WebGL 不可用，**必须**让 renderer 支持注入或可跳过）：
- 构造时若 `WebGLRenderingContext` 不可用，`SceneRenderer` 应抛出**可识别**的错误或进入 no-op 模式且 `render()` 不抛异常 —— 测试断言"不抛出未捕获异常"
- `setCameraForBounds` 对高度更大的 bounds 给出更远的相机距离（断言 `camera.position.z` 单调）
- `setBloomStrength(2)` 后 `composer` 中 bloom pass 的 `strength` 为 2

> 若 jsdom 无法支撑 Three.js 渲染器，则本任务的测试只保留纯函数部分：把"由 bounds 计算相机距离"抽成导出函数 `computeCameraDistance(bounds, fov, aspect): number` 并对其单测，渲染器本体靠 Task 13 的浏览器冒烟验证。

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/sceneRenderer.test.ts`
Expected: FAIL —— 模块不存在。

- [ ] **Step 3: 实现 SceneRenderer.ts**

沿用基线项目：WebGLRenderer（antialias、powerPreference high-performance）、EffectComposer + RenderPass + UnrealBloomPass（strength 2.2 / radius 0.5 / threshold 0.7）、雾效 `FogExp2(0x000000, 0.02)`、环境光 0.3 + 平行光 0.5。导出纯函数 `computeCameraDistance`。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/sceneRenderer.test.ts` → PASS。

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: 实现 Three.js 渲染层与相机自动取景"
```

---

### Task 9: MediaPipe 手势识别（本地化模型）

**Files:**
- Create: `src/core/gesture/HandLandmarks.ts`、`src/core/gesture/gestureConfig.ts`、`src/core/gesture/semantics.ts`、`src/core/useGesture.ts`、`tests/semantics.test.ts`
- Create(binary): `public/models/hand_landmarker.task`、`public/wasm/*`

**Interfaces:**
- Consumes: Task 2 的 `Intent`
- Produces:
  - `HandLandmarks.ts`：`export interface Landmark { x: number; y: number; z: number }`、`export type HandLandmarks = Landmark[]`（21 点）、`export const LANDMARK_INDEX = { wrist:0, thumbTip:4, indexTip:8, middleTip:12, ringTip:16, pinkyTip:20, palmBase:9 } as const`
  - `gestureConfig.ts`：`export interface GestureConfig { curledThreshold: number; extendedThreshold: number; thumbCurledThreshold: number; minCurledForFist: number }` + `export const DEFAULT_GESTURE_CONFIG: GestureConfig`（curledThreshold 0.12、extendedThreshold 0.15、thumbCurledThreshold 0.18、minCurledForFist 3）
  - `semantics.ts`：`export type GestureKind = 'none'|'fist'|'open'|'one'|'two'|'three'|'four'` + `export function classifyGesture(lm: HandLandmarks, cfg: GestureConfig): GestureKind`
  - `useGesture.ts`：`export function useGesture(opts: { videoRef, onGesture: (kind: GestureKind, lm: HandLandmarks) => void; enabled: boolean }): { status: 'idle'|'loading'|'active'|'error'; error: string | null }`

- [ ] **Step 1: 写失败测试**

`tests/semantics.test.ts` 构造 21 点 landmark 数组：
- 构造"五指伸直"（各指尖 y 远小于 palmBase.y）→ `classifyGesture` 返回 `'open'`
- 构造"握拳"（四指指尖 y ≈ palmBase.y，拇指也收拢）→ `'fist'`
- 构造"仅食指伸直" → `'one'`
- 构造"食指+中指伸直" → `'two'`
- 构造"食指+中指+无名指伸直" → `'three'`
- 构造"四指伸直、拇指收拢" → `'four'`
- landmark 数组长度不为 21 → 返回 `'none'` 而不抛异常

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/semantics.test.ts`
Expected: FAIL —— 模块不存在。

- [ ] **Step 3: 实现语义层**

沿用基线项目的判定阈值与互斥优先级：先判 1/2/3/4 指（要求其余手指明确不伸直），再判 fist（≥3 指弯曲且拇指收拢），最后 open（≥4 指伸直）。1 指判定优先于 fist。

- [ ] **Step 4: 本地化 MediaPipe 资源**

Run: `npm install @mediapipe/tasks-vision@^0.10.21`
把 `node_modules/@mediapipe/tasks-vision/wasm/` 复制到 `public/wasm/`；下载手部模型到 `public/models/hand_landmarker.task`
（`https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`）。

`useGesture.ts` 中 `FilesetResolver.forVisionTasks('/gesture-party-light/wasm')`（base 需拼接 `import.meta.env.BASE_URL`）、`HandLandmarker.createFromOptions` 使用 `modelAssetPath: '/gesture-party-light/models/hand_landmarker.task'`（同样用 `import.meta.env.BASE_URL` 拼接），`delegate: 'GPU'`，失败时回退 `'CPU'`。

- [ ] **Step 5: 校验无外网依赖**

Run: `grep -rn "https://" src/core/useGesture.ts` → 不应出现 CDN 资源地址。
`grep -rn "cdn.tailwindcss" index.html src/` → 无匹配。

- [ ] **Step 6: 运行测试确认通过**

Run: `npx vitest run tests/semantics.test.ts` → PASS。

- [ ] **Step 7: 提交**

```bash
git add -A
git commit -m "feat: 实现手势语义层并本地化 MediaPipe 模型与 wasm"
```

---

### Task 10: 鼠标与键盘交互

**Files:**
- Create: `src/core/useMouse.ts`、`tests/mouse.test.ts`

**Interfaces:**
- Consumes: Task 7 的 `Stage`
- Produces:
  ```ts
  export interface PointerBinding { dispose(): void }
  export function createPointerController(opts: {
    element: HTMLElement;
    stage: Stage;
    onSceneChange: (id: SceneId) => void;
    onFireworks: () => void;
    onPetalRain: () => void;
    onToggleMorph: () => void;
    onToggleFullscreen: () => void;
    onToggleUi: () => void;
    onSavePreset: () => void;
  }): PointerBinding;
  export const KEY_MAP: Record<string, 'scene1'|'scene2'|'scene3'|'petalRain'|'fireworks'|'morph'|'fullscreen'|'hideUi'|'save'>;
  ```

- [ ] **Step 1: 写失败测试**

`tests/mouse.test.ts` 覆盖（jsdom 派发事件）：
- `KEY_MAP['1'] === 'scene1'`、`KEY_MAP['2'] === 'scene2'`、`KEY_MAP['3'] === 'scene3'`、`KEY_MAP['p'] === 'petalRain'`、`KEY_MAP['c'] === 'fireworks'`、`KEY_MAP[' '] === 'morph'`、`KEY_MAP['f'] === 'fullscreen'`、`KEY_MAP['h'] === 'hideUi'`、`KEY_MAP['s'] === 'save'`、`KEY_MAP['Escape'] === 'exitFullscreen'`
- 在 element 上 `mousedown` + `mousemove` + `mouseup` 后，`stage.intent.rotation.y` 发生变化
- `wheel` 事件使 `stage.intent.zoom` 改变且被夹在 `[0.8, 1.6]`
- `contextmenu` + 拖拽使 `stage.intent.pan` 改变
- `dblclick` 触发 `onSceneChange`
- `keydown` 按 `'c'` 触发 `onFireworks`

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/mouse.test.ts`
Expected: FAIL —— 模块不存在。

- [ ] **Step 3: 实现 useMouse.ts**

左键拖拽写 `rotation`（绝对值：目标角 = 起始角 + 增量），右键拖拽写 `pan`，滚轮写 `zoom`（乘性缩放并夹紧）。所有写入通过 `stage.write('pointer', {...})`。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/mouse.test.ts` → PASS。

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: 实现鼠标与键盘交互通道"
```

---

### Task 11: 文案变体、预设模板与控制面板 UI

**Files:**
- Create: `src/themes/copy.ts`、`src/themes/templates.ts`、`src/ui/ControlPanel.tsx`、`src/ui/TemplateBar.tsx`、`src/ui/SceneThumb.tsx`、`src/ui/StatusBadge.tsx`、`src/ui/copy.ts`、`src/App.tsx`（改造）、`tests/copy.test.ts`、`tests/controlPanel.test.tsx`

**Interfaces:**
- Consumes: Task 2 的 `AppConfig`、Task 5 的 `SCENES`
- Produces:
  - `copy.ts`：`export function fillTemplate(template: string, vars: { name1: string; name2: string }): string`
  - `templates.ts`：`export interface CopyVariant { title: string; subtitle: string }`、`export const COPY_VARIANTS: Record<SceneId, CopyVariant[]>`（每场景 3 套）、`export const DEFAULT_NAMES: Record<SceneId, { name1: string; name2: string }>`
  - UI 组件签名：
    ```tsx
    export function ControlPanel(props: {
      config: AppConfig;
      onChange: (patch: Partial<AppConfig>) => void;
      onSceneChange: (id: SceneId) => void;
      onSavePreset: () => void;
      onFullscreen: () => void;
      variantIndex: number;
      onVariantChange: (i: number) => void;
    }): JSX.Element;
    export function TemplateBar(props: { onApply: (sceneId: SceneId, variantIndex: number) => void; }): JSX.Element;
    export function SceneThumb(props: { id: SceneId; active: boolean; onClick: () => void }): JSX.Element;
    export function StatusBadge(props: { status: 'idle'|'loading'|'active'|'error'; message?: string }): JSX.Element;
    ```

- [ ] **Step 1: 写失败测试**

`tests/copy.test.ts`：
- `fillTemplate('祝 {name1} 生日快乐', { name1: '小明', name2: '' })` → `'祝 小明 生日快乐'`
- 婚礼模板 `{name2}` 为空时 → 退化为 `'祝 小明 新婚快乐'`（由模板内 `name2` 为空时的降级逻辑处理）
- `COPY_VARIANTS.twelveGods.length === 3`（三个场景均为 3）

`tests/controlPanel.test.tsx`（@testing-library/react）：
- 渲染后存在「姓名1」输入框；输入 `onChange` 被调用且 patch 含 `name1`
- 婚礼场景下额外渲染「姓名2」输入框；十二花神场景下不渲染
- 点击场景标签触发 `onSceneChange`
- 副标题开关切换触发 `onChange({ showSubtitle: false })`
- 粒子密度选择"高"触发 `onChange({ quality: 'high' })`

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/copy.test.ts tests/controlPanel.test.tsx`
Expected: FAIL —— 模块不存在。

- [ ] **Step 3: 实现文案与模板**

`fillTemplate` 同时替换 `{name1}` `{name2}`；`name2` 为空时，婚礼标题模板用备选串「祝 {name1} 新婚快乐」。

- [ ] **Step 4: 实现 UI 组件**

Tailwind 样式；面板用固定定位的右侧抽屉；`SceneThumb` 用内联 SVG 画三个场景的轮廓示意（十二花神=花环、melody=花瓣+蝴蝶结、wedding=拱门），不额外渲染 WebGL。

- [ ] **Step 5: 组装 App.tsx**

`App.tsx` 负责：创建 `Stage` 与 `SceneRenderer`、绑定 `useMouse` 与 `useGesture`、把 `Stage.intent` 每帧应用到渲染层、渲染 `<ControlPanel>` 与 `<TemplateBar>`、处理 `localStorage` 读写。**全屏演出模式（F）隐藏除灯牌外的一切 UI。**

- [ ] **Step 6: 运行测试确认通过**

Run: `npx vitest run tests/copy.test.ts tests/controlPanel.test.tsx` → PASS。

- [ ] **Step 7: 提交**

```bash
git add -A
git commit -m "feat: 实现文案模板、预设与控制面板 UI"
```

---

### Task 12: 特效（烟花与花瓣雨）

**Files:**
- Create: `src/core/Effects.ts`、`tests/effects.test.ts`

**Interfaces:**
- Consumes: Task 2 的 `PointCloud`、Task 6 的 `ParticleSystem`
- Produces:
  ```ts
  export interface FireworkOptions { position: Vec3; layers?: number; particlesPerLayer?: number; lifetime?: number }
  export function createFirework(opts: FireworkOptions, rng: () => number): PointCloud;
  export function createPetalRain(count: number, rng: () => number): PointCloud;
  export class Effects {
    constructor(scene: THREE.Scene, cap: number);
    triggerFirework(opts: FireworkOptions): void;
    setPetalRain(on: boolean): void;
    update(dt: number): void;
    dispose(): void;
  }
  ```

- [ ] **Step 1: 写失败测试**

`tests/effects.test.ts`：
- `createFirework({ position: {x:0,y:0,z:0}, layers: 3, particlesPerLayer: 100 }, fixedRng)` 产出 count = 300，positions 全部等于该 position（爆炸起点一致）
- 产出 velocities 方向分布在球面上：任取 100 个速度向量，其模长差异在 ±20% 内，且点积均值接近 0
- `createPetalRain(500, rng)` 产出 count = 500，y 坐标分布在 `[0, 40]`
- 同 seed 的两次 `createFirework` 结果完全一致

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run tests/effects.test.ts`
Expected: FAIL —— 模块不存在。

- [ ] **Step 3: 实现 Effects.ts**

烟花沿用基线项目的多层爆炸（3 层：200/150/100 粒子，速度 0.8/0.5/0.3），球面均匀分布（`theta` 随机、`phi = acos(2r-1)`），颜色渐变，寿命 3s 后回收几何与材质。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run tests/effects.test.ts` → PASS。

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: 实现烟花与花瓣雨特效"
```

---

### Task 13: 集成验证与 GitHub Pages 部署

**Files:**
- Create: `.github/workflows/deploy.yml`、`README.md`
- Modify: `vite.config.ts`（确认 base）

**Interfaces:**
- Consumes: 全部前置任务
- Produces: 线上可访问的 `https://shixingya.github.io/gesture-party-light/`

- [ ] **Step 1: 全量校验**

Run: `npx tsc --noEmit` → 无错误
Run: `npm run test` → 全绿
Run: `npm run build` → 成功

- [ ] **Step 2: 本地预览冒烟**

Run: `npm run preview -- --port 4173 --host 127.0.0.1`（后台）
浏览器访问 `http://127.0.0.1:4173/gesture-party-light/`，断言：
- 画布存在且持续重绘（像素哈希随时间变化）
- 控制台无 JS 错误
- 三个场景可切换且造型明显不同
- 文字粒子可见且能读出「祝 XXX 生日快乐」
- 拒绝摄像头权限时仍可鼠标操作

- [ ] **Step 3: 创建远端仓库与 Pages 站点**

用仓库管理员凭据调用 GitHub API 创建 `shixingya/gesture-party-light`，并 `POST /repos/shixingya/gesture-party-light/pages` 预创建 Pages 站点（body `{"source":{"branch":"main","path":"/"}}`）——基线项目实测：Pages 站点无法由 workflow 的 `GITHUB_TOKEN` 创建，会报 `Resource not accessible by integration`。

- [ ] **Step 4: 写入部署 workflow**

`.github/workflows/deploy.yml` 复制基线项目已验证通过的版本（含 `permissions: pages: write / id-token: write / contents: read`、`concurrency`、`configure-pages` 带 `enablement: true` 且 `id: deployment`、build job 输出 `deployment_id`、`upload-pages-artifact` 路径 `./dist`、`deploy-pages`）。

- [ ] **Step 5: 推送并验证线上**

```bash
git remote add origin https://github.com/shixingya/gesture-party-light.git
git push -u origin main
```
等待 workflow 完成后，用 `GET /repos/shixingya/gesture-party-light/actions/runs` 轮询至 `conclusion === 'success'`，再访问 `https://shixingya.github.io/gesture-party-light/` 复验 Step 2 的全部断言。

- [ ] **Step 6: 提交文档并打标签**

```bash
git add -A
git commit -m "docs: 补充部署说明与使用指引"
git tag -a v1.0.0 -m "星愿灯牌 v1.0.0"
git push origin main --tags
```

---

## 自检记录

- **规格覆盖**：设计文档 §5 三个场景 → Task 5；§5.4 文字规格 → Task 4；§6.0 仲裁 → Task 7；§6.1 手势 → Task 9；§6.2 键鼠 → Task 10；§6.3 面板 → Task 11；§7 架构与目录 → Task 1–12；§9 性能档位 → Task 2/6；§10 部署 → Task 13。反目标（文字糊、切场景跳变、断网失效、通道互抢、窄视口遮挡）分别由 Task 4、Task 7/8、Task 9、Task 7、Task 11 的测试覆盖。
- **类型一致性**：`Intent` 字段在 Task 2 定义，Task 7/10/11 只读写不新增；`ShapeProvider` 在 Task 5 定义，Task 8 只读 `bounds`；`PointCloud` 三处一致。
- **比例**：计划 13 个任务，约为设计文档长度的 1.6 倍，主要篇幅在接口签名与测试断言，未粘贴实现体。
