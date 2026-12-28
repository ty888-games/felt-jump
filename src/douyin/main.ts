import { SoundEngine } from '../audio/SoundEngine';
import { BEST_SCORE_KEY, GameEngine, TOTAL_STARS_KEY } from '../game/GameEngine';
import { platform } from '../platform/PlatformAdapter';
import { assetLoader } from '../render/AssetLoader';
import { FeltRenderer } from '../render/FeltRenderer';
import { CHAR_STORAGE_KEY, skinManager, THEME_STORAGE_KEY } from '../skins/registry';
import { createScene as createFeedScene } from './scenes/feed';
import type { DouyinHostApp, DouyinScene } from './stageHost';

// 由 vite.douyin.config.ts 保持 external，直接复用 douyin-app 官方模板模块
// @ts-expect-error runtime JS module in douyin-app/
import { createBestScore } from './cloud-progress.js';
// @ts-expect-error runtime JS module in douyin-app/
import { pointerToCanvasUV } from './pointer-coordinates.js';
// @ts-expect-error runtime JS module in douyin-app/
import { centeredBand, isPointInteractive, placeCenteredHitbox, resolveSafeRegions, safeBox } from './safe-layout.js';

interface DyLifecycleState {
  type?: 'init' | 'show' | 'hide' | 'scene';
  visible?: boolean;
  scene?: 'feed' | 'detail' | null;
}

interface SafeSnapshot {
  safeArea?: { left: number; top: number; right: number; bottom: number };
  avoidAreas?: Array<{ left: number; top: number; right: number; bottom: number }>;
}

interface DyApi {
  deferFeedReady: () => () => void;
  enterDetail: () => Promise<void>;
  onLifecycleChange: (fn: (state: DyLifecycleState) => void) => void;
  watchSafeArea: (fn: (snap: SafeSnapshot | null) => void) => { supportsChanges?: boolean; unsubscribe: () => void };
  refreshSafeArea?: () => SafeSnapshot | null;
  setPreferredFramesPerSecond?: (fps: number) => void;
  loadFont?: (path: string) => string | null;
}

declare const dy: DyApi;

const W = 720;
const H = 1560;
const MIN_HIT = 88;
const DESIGN_BOUNDS = { left: 0, top: 0, right: W, bottom: H };

const ready = dy.deferFeedReady();
const canvas = document.createElement('canvas');
document.body.appendChild(canvas);

const view = { dpr: 0, scale: 1, ox: 0, oy: 0 };

function applyCanvasSize(): boolean {
  const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
  const nextW = Math.max(1, Math.round(window.innerWidth * nextDpr));
  const nextH = Math.max(1, Math.round(window.innerHeight * nextDpr));
  if (view.dpr === nextDpr && canvas.width === nextW && canvas.height === nextH) return false;
  view.dpr = nextDpr;
  if (canvas.width !== nextW) canvas.width = nextW;
  if (canvas.height !== nextH) canvas.height = nextH;
  view.scale = Math.min(canvas.width / W, canvas.height / H);
  view.ox = (canvas.width - W * view.scale) / 2;
  view.oy = (canvas.height - H * view.scale) / 2;
  return true;
}

applyCanvasSize();
const ctxRaw = canvas.getContext('2d');
if (!ctxRaw) throw new Error('Canvas 2D context unavailable');
const ctx: CanvasRenderingContext2D = ctxRaw;

let snapshot: SafeSnapshot | null = null;
let lastSnapshot: SafeSnapshot | null | undefined = undefined;
let wanted: 'feed' | 'detail' = 'feed';
let regions: ReturnType<typeof resolveSafeRegions> | null = null;
let box: DouyinHostApp['box'] = null;
let font = 'sans-serif';

function toDesign(x: number, y: number) {
  return { x: (x * view.dpr - view.ox) / view.scale, y: (y * view.dpr - view.oy) / view.scale };
}

function pointerToDesign(e: PointerEvent): { x: number; y: number } | null {
  const uv = pointerToCanvasUV(e, canvas);
  if (!uv) return null;
  return { x: (uv.x * canvas.width - view.ox) / view.scale, y: (uv.y * canvas.height - view.oy) / view.scale };
}

function designRect(rect: { left: number; top: number; right: number; bottom: number }) {
  const a = toDesign(rect.left, rect.top);
  const b = toDesign(rect.right, rect.bottom);
  return { left: a.x, top: a.y, right: b.x, bottom: b.y };
}

function viewportDesignRect() {
  return {
    left: -view.ox / view.scale,
    top: -view.oy / view.scale,
    right: (canvas.width - view.ox) / view.scale,
    bottom: (canvas.height - view.oy) / view.scale,
  };
}

function safeOpts() {
  return { transformRect: designRect, fallbackBounds: DESIGN_BOUNDS };
}

function computeRegions(scene: 'feed' | 'detail' = wanted) {
  return resolveSafeRegions(viewportDesignRect(), snapshot, scene, safeOpts());
}

function layoutBox(resolved = regions, scene: 'feed' | 'detail' = wanted) {
  return safeBox(resolved || computeRegions(scene), snapshot, scene, {
    ...safeOpts(),
    minWidth: MIN_HIT * 2,
    minHeight: MIN_HIT * 3,
  });
}

// 共享引擎与资源实例
const sound = new SoundEngine();
const renderer = new FeltRenderer();
const previewGame = new GameEngine({
  onSound: (k) => sound.play(k),
  onVibrate: (kind) => platform.vibrate(kind),
});
previewGame.autoPilot = true;

const playGame = new GameEngine({
  onSound: (k) => sound.play(k),
  onVibrate: (kind) => platform.vibrate(kind),
  onScore: (score) => {
    store.recordBest(score);
  },
});

const highScore = createBestScore(() => {
  playGame.mergeExternalBest(highScore.best);
  previewGame.mergeExternalBest(highScore.best);
  invalidate();
});

const store = {
  get best() {
    return Math.max(highScore.best, playGame.bestScore);
  },
  recordBest(score: number) {
    highScore.record(Math.floor(score));
    playGame.mergeExternalBest(score);
  },
};

const app: DouyinHostApp = {
  W,
  H,
  canvas,
  get font() {
    return font;
  },
  get box() {
    return box;
  },
  get safe() {
    return (regions || computeRegions(wanted)).safe;
  },
  store,
  sound,
  renderer,
  previewGame,
  playGame,
  centeredBand(yTop, yBottom) {
    return centeredBand(yTop, yBottom, regions || computeRegions(wanted));
  },
  placeCenteredHitbox(spec) {
    const r = placeCenteredHitbox(
      { minHeight: MIN_HIT, ...spec, hardMinWidth: spec.hardMinWidth ?? MIN_HIT },
      regions || computeRegions(wanted)
    );
    return {
      x: r.x,
      y: r.y,
      w: r.width,
      h: r.height,
      collided: r.collided,
      reason: r.reason,
    };
  },
  isPointInteractive(point, options) {
    return isPointInteractive(point, regions || computeRegions(wanted), snapshot, wanted, options);
  },
  applyDesignTransform(target) {
    target.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  },
  invalidate,
  vibrate(kind = 'light') {
    platform.vibrate(kind);
  },
};

function loadDetailModule() {
  return import('./scenes/detail');
}

const loaded: Partial<Record<'feed' | 'detail', () => DouyinScene>> = { feed: createFeedScene };
let active: DouyinScene | null = null;
let activeName: '' | 'feed' | 'detail' = '';
let switching = false;
let loadFailed = false;
let readyCalled = false;
let detailPreloaded = false;
let paused = true;
let last = 0;
let frameId: number | null = null;
let enteringDetail = false;

function prefetchDetailIfFeed() {
  if (detailPreloaded || paused || activeName !== 'feed' || wanted !== 'feed') return;
  detailPreloaded = true;
  loadDetailModule().catch(() => {
    detailPreloaded = false;
  });
}

function render() {
  if (paused) return;
  if (active) {
    active.render(ctx);
  } else {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#9fcce0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (wanted === 'detail' && activeName !== wanted && box) {
    app.applyDesignTransform(ctx);
    ctx.fillStyle = '#efe5cf';
    ctx.fillRect(box.left, box.bottom - MIN_HIT, box.right - box.left, MIN_HIT);
    ctx.fillStyle = '#3d2d1d';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 30px ${font}`;
    ctx.fillText(
      loadFailed ? '加载失败，点此重试' : '正在进入工坊…',
      (box.left + box.right) / 2,
      box.bottom - MIN_HIT / 2
    );
  }
}

function markReady() {
  if (readyCalled || paused || !active || activeName !== wanted || !box) return;
  readyCalled = true;
  ready();
  window.setTimeout(() => {
    void highScore.start();
    void platform
      .preloadStorageKeys([BEST_SCORE_KEY, TOTAL_STARS_KEY, THEME_STORAGE_KEY, CHAR_STORAGE_KEY, 'felt_jump_sound'])
      .then(() => {
        playGame.syncBestFromStorage();
        skinManager.syncFromStorage();
        sound.syncFromStorage();
        invalidate();
      });
    prefetchDetailIfFeed();
    void loadFont();
    assetLoader.onLoad(() => invalidate());
    assetLoader.preloadAll([
      ...skinManager.getCharacters().map((c) => c.spritePath || '').filter(Boolean),
      ...skinManager.getThemes().map((t) => t.bgImagePath || '').filter(Boolean),
    ]);
  }, 0);
}

function switchScene(name: 'feed' | 'detail') {
  const changed = name !== wanted;
  if (changed) {
    active?.cancelPress?.();
    loadFailed = false;
    invalidate();
  }
  wanted = name;
  if (changed || !regions) {
    regions = computeRegions(wanted);
    box = layoutBox(regions, wanted);
  }
  if (switching || name === activeName || loadFailed) return;
  const creator = loaded[name];
  if (creator) {
    if (active) active.unmount();
    active = creator();
    activeName = name;
    active.mount(app);
    render();
    markReady();
    invalidate();
    return;
  }
  if (active && activeName !== name) {
    active.unmount();
    active = null;
    activeName = '';
    render();
  }
  switching = true;
  loadDetailModule()
    .then((mod) => {
      loaded.detail = mod.createScene;
    })
    .catch((err) => {
      console.warn('[scene] 详情分包加载失败', err);
      if (wanted === name) {
        loadFailed = true;
        invalidate();
      }
    })
    .finally(() => {
      switching = false;
      switchScene(wanted);
    });
}

function relayout(sizeChanged: boolean) {
  const snapshotChanged = snapshot !== lastSnapshot;
  const nextRegions = computeRegions(wanted);
  const nextBox = layoutBox(nextRegions, wanted);
  const sameBox =
    nextBox === box ||
    (nextBox &&
      box &&
      nextBox.left === box.left &&
      nextBox.top === box.top &&
      nextBox.right === box.right &&
      nextBox.bottom === box.bottom);
  regions = nextRegions;
  lastSnapshot = snapshot;
  if (!sizeChanged && !snapshotChanged && sameBox) return;
  box = nextBox;
  active?.onLayout?.();
  if (active) {
    render();
    markReady();
  }
}

function handleResize() {
  const sizeChanged = applyCanvasSize();
  if (!safeAreaSub?.supportsChanges && typeof dy.refreshSafeArea === 'function') {
    snapshot = dy.refreshSafeArea();
  }
  relayout(sizeChanged);
}

let safeAreaSub: { supportsChanges?: boolean; unsubscribe: () => void } | null = null;

(['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const).forEach((type) => {
  canvas.addEventListener(type, (e) => {
    const point = pointerToDesign(e);
    if (paused || !point) return;
    if (
      loadFailed &&
      wanted === 'detail' &&
      box &&
      type === 'pointerup' &&
      point.x >= box.left &&
      point.x <= box.right &&
      point.y >= box.bottom - MIN_HIT &&
      point.y <= box.bottom
    ) {
      loadFailed = false;
      switchScene(wanted);
      invalidate();
      return;
    }
    if (active && activeName === wanted) {
      const action = active.onPointer(type, point, e);
      if (activeName === 'feed' && action === 'enter-detail' && !enteringDetail) {
        enteringDetail = true;
        dy.enterDetail()
          .catch((err) => console.warn('[scene] 进入详情失败', err))
          .finally(() => {
            enteringDetail = false;
          });
      }
      if (type !== 'pointermove') invalidate();
    }
  });
});

window.addEventListener('resize', handleResize);

function invalidate() {
  if (paused || frameId !== null) return;
  last = performance.now();
  frameId = requestAnimationFrame(frame);
}

function frame(now: number) {
  frameId = null;
  if (paused) return;
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  const animating = active?.update ? active.update(dt) !== false : false;
  render();
  markReady();
  if (animating && frameId === null) frameId = requestAnimationFrame(frame);
}

async function loadFont() {
  const path = 'fonts/FeltJump-Subset.ttf';
  let family = typeof dy.loadFont === 'function' ? dy.loadFont(path) : null;
  if (!family && typeof FontFace === 'function' && document.fonts) {
    try {
      const face = await new FontFace('FeltJumpFont', `url(${path})`).load();
      document.fonts.add(face);
      family = face.family;
    } catch {
      // 忽略
    }
  }
  if (family) {
    font = `${JSON.stringify(family)}, sans-serif`;
    invalidate();
  }
}

if (typeof dy.setPreferredFramesPerSecond === 'function') dy.setPreferredFramesPerSecond(60);
safeAreaSub = dy.watchSafeArea((next) => {
  snapshot = next;
  relayout(applyCanvasSize());
});
window.addEventListener('pagehide', (event) => {
  if (event && event.persisted) return;
  safeAreaSub?.unsubscribe();
  if (frameId !== null) cancelAnimationFrame(frameId);
  frameId = null;
});
dy.onLifecycleChange((state) => {
  paused = !state.visible;
  sound.setPaused(paused);
  if (paused) {
    active?.cancelPress?.();
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    return;
  }
  if (state.type === 'show') void highScore.start();
  switchScene(state.scene === 'detail' ? 'detail' : 'feed');
  if (readyCalled && state.type === 'show') window.setTimeout(prefetchDetailIfFeed, 0);
  invalidate();
});
