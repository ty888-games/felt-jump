var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
import { p as platform, s as skinManager, T as THEME_STORAGE_KEY, C as CHAR_STORAGE_KEY } from "./chunks/registry-Dz51O9CC.js";
import { c as clamp, l as lerp, a as lerpColor, r as roundRectPath, W as WORLD_W, f as formatScore, b as WORLD_H, G as GameEngine, B as BEST_SCORE_KEY, T as TOTAL_STARS_KEY } from "./chunks/GameEngine-D2Cn28dR.js";
import { createScene } from "./scenes/feed.js";
import { createBestScore } from "./cloud-progress.js";
import { pointerToCanvasUV } from "./pointer-coordinates.js";
import { resolveSafeRegions, safeBox, isPointInteractive, placeCenteredHitbox, centeredBand } from "./safe-layout.js";
const scriptRel = function detectScriptRel() {
  const relList = typeof document !== "undefined" && document.createElement("link").relList;
  return relList && relList.supports && relList.supports("modulepreload") ? "modulepreload" : "preload";
}();
const assetsURL = function(dep) {
  return "/" + dep;
};
const seen = {};
const __vitePreload = function preload(baseModule, deps, importerUrl) {
  let promise = Promise.resolve();
  if (deps && deps.length > 0) {
    document.getElementsByTagName("link");
    const cspNonceMeta = document.querySelector(
      "meta[property=csp-nonce]"
    );
    const cspNonce = cspNonceMeta?.nonce || cspNonceMeta?.getAttribute("nonce");
    promise = Promise.allSettled(
      deps.map((dep) => {
        dep = assetsURL(dep);
        if (dep in seen) return;
        seen[dep] = true;
        const isCss = dep.endsWith(".css");
        const cssSelector = isCss ? '[rel="stylesheet"]' : "";
        if (document.querySelector(`link[href="${dep}"]${cssSelector}`)) {
          return;
        }
        const link = document.createElement("link");
        link.rel = isCss ? "stylesheet" : scriptRel;
        if (!isCss) {
          link.as = "script";
        }
        link.crossOrigin = "";
        link.href = dep;
        if (cspNonce) {
          link.setAttribute("nonce", cspNonce);
        }
        document.head.appendChild(link);
        if (isCss) {
          return new Promise((res, rej) => {
            link.addEventListener("load", res);
            link.addEventListener(
              "error",
              () => rej(new Error(`Unable to preload CSS for ${dep}`))
            );
          });
        }
      })
    );
  }
  function handlePreloadError(err) {
    const e = new Event("vite:preloadError", {
      cancelable: true
    });
    e.payload = err;
    window.dispatchEvent(e);
    if (!e.defaultPrevented) {
      throw err;
    }
  }
  return promise.then((res) => {
    for (const item of res || []) {
      if (item.status !== "rejected") continue;
      handlePreloadError(item.reason);
    }
    return baseModule().catch(handlePreloadError);
  });
};
const SOUND_PATHS = {
  jump: "assets/audio/jump.mp3",
  spring: "assets/audio/spring.mp3",
  cloud: "assets/audio/cloud.mp3",
  hook: "assets/audio/hook.mp3",
  plane: "assets/audio/plane.mp3",
  star: "assets/audio/star.mp3",
  shoot: "assets/audio/shoot.mp3",
  bonk: "assets/audio/bonk.mp3",
  click: "assets/audio/click.mp3",
  over: "assets/audio/over.mp3"
};
const STORAGE_KEY = "felt_jump_sound";
function getDy() {
  const w = window;
  return w.dy ?? null;
}
function createSlot(src, volume) {
  const dyApi = getDy();
  if (dyApi && typeof dyApi.createInnerAudioContext === "function") {
    try {
      const ctx2 = dyApi.createInnerAudioContext();
      ctx2.src = src;
      ctx2.loop = false;
      ctx2.volume = volume;
      return {
        play(restart = true) {
          try {
            if (restart && typeof ctx2.seek === "function") ctx2.seek(0);
            ctx2.play();
          } catch {
          }
        },
        pause() {
          try {
            ctx2.pause();
          } catch {
          }
        }
      };
    } catch {
    }
  }
  if (typeof Audio === "function") {
    try {
      const el = new Audio(src);
      el.loop = false;
      el.volume = volume;
      el.preload = "auto";
      return {
        play(restart = true) {
          try {
            if (restart) el.pause();
            const p = el.play();
            if (p && typeof p.catch === "function") p.catch(() => {
            });
          } catch {
          }
        },
        pause() {
          try {
            el.pause();
          } catch {
          }
        }
      };
    } catch {
    }
  }
  return { play() {
  }, pause() {
  } };
}
class SoundEngine {
  constructor() {
    __publicField(this, "enabled", true);
    __publicField(this, "paused", false);
    __publicField(this, "initialized", false);
    __publicField(this, "interruptionBound", false);
    __publicField(this, "pools", {});
    __publicField(this, "poolIdx", {});
    this.syncFromStorage();
  }
  syncFromStorage() {
    const val = platform.storageGet(STORAGE_KEY);
    if (val === "0") this.enabled = false;
    else if (val === "1") this.enabled = true;
  }
  isEnabled() {
    return this.enabled;
  }
  toggle() {
    this.enabled = !this.enabled;
    platform.storageSet(STORAGE_KEY, this.enabled ? "1" : "0");
    if (this.enabled) {
      this.unlock();
      this.play("click");
    }
    return this.enabled;
  }
  setPaused(paused2) {
    this.paused = paused2;
  }
  unlock() {
    this.ensureInit();
  }
  ensureInit() {
    if (this.initialized) return;
    this.initialized = true;
    Object.keys(SOUND_PATHS).forEach((key) => {
      const vol = key === "click" ? 0.55 : key === "jump" ? 0.58 : key === "over" ? 0.72 : 0.78;
      this.pools[key] = [
        createSlot(SOUND_PATHS[key], vol),
        createSlot(SOUND_PATHS[key], vol)
      ];
      this.poolIdx[key] = 0;
    });
    if (!this.interruptionBound) {
      const dyApi = getDy();
      if (dyApi && typeof dyApi.onAudioInterruptionBegin === "function") {
        this.interruptionBound = true;
        dyApi.onAudioInterruptionBegin(() => {
          this.paused = true;
        });
      }
      if (dyApi && typeof dyApi.onAudioInterruptionEnd === "function") {
        dyApi.onAudioInterruptionEnd(() => {
          this.paused = false;
        });
      }
    }
  }
  play(key) {
    if (!this.enabled || this.paused) return;
    this.ensureInit();
    const list = this.pools[key];
    if (!list || list.length === 0) return;
    const idx = (this.poolIdx[key] ?? 0) % list.length;
    this.poolIdx[key] = idx + 1;
    list[idx].play(true);
  }
}
const BASE_PREFIX = "";
class AssetLoader {
  constructor() {
    __publicField(this, "cache", /* @__PURE__ */ new Map());
    __publicField(this, "loading", /* @__PURE__ */ new Set());
    __publicField(this, "listeners", /* @__PURE__ */ new Set());
  }
  resolveUrl(relPath) {
    const clean = relPath.replace(/^\.\//, "");
    return `${BASE_PREFIX}${clean}`;
  }
  /** 按相对路径读取已就绪图片（未就绪会自动触发异步加载并返回 null） */
  getImage(relPath) {
    if (!relPath) return null;
    const cached = this.cache.get(relPath);
    if (cached) {
      return cached.complete && cached.naturalWidth > 0 ? cached : null;
    }
    this.requestLoad(relPath);
    return null;
  }
  requestLoad(relPath) {
    if (!relPath || this.cache.has(relPath) || this.loading.has(relPath)) return;
    if (typeof Image !== "function") return;
    this.loading.add(relPath);
    const img = new Image();
    img.onload = () => {
      this.loading.delete(relPath);
      this.cache.set(relPath, img);
      this.emit();
    };
    img.onerror = () => {
      this.loading.delete(relPath);
      this.cache.set(relPath, img);
    };
    img.src = this.resolveUrl(relPath);
  }
  preloadAll(paths) {
    for (let i = 0; i < paths.length; i++) {
      this.requestLoad(paths[i]);
    }
  }
  onLoad(fn) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  emit() {
    this.listeners.forEach((fn) => fn());
  }
}
const assetLoader = new AssetLoader();
class FeltRenderer {
  constructor() {
    __publicField(this, "cachedThemeId", "");
    __publicField(this, "bgTileCanvas", null);
    __publicField(this, "bgTileSize", 128);
    skinManager.subscribe(() => {
      this.cachedThemeId = "";
    });
  }
  ensureBgTile(theme) {
    if (this.cachedThemeId === theme.id && this.bgTileCanvas) return;
    this.cachedThemeId = theme.id;
    if (typeof document === "undefined") return;
    if (!this.bgTileCanvas) {
      this.bgTileCanvas = document.createElement("canvas");
      this.bgTileCanvas.width = this.bgTileSize;
      this.bgTileCanvas.height = this.bgTileSize;
    }
    const g = this.bgTileCanvas.getContext("2d");
    if (!g) return;
    const S = this.bgTileSize;
    g.clearRect(0, 0, S, S);
    if (theme.decorStyle === "doodle") {
      const cell = 32;
      g.strokeStyle = theme.ribLight;
      g.lineWidth = 1;
      for (let x = 0; x < S; x += cell) {
        g.beginPath();
        g.moveTo(x + 0.5, 0);
        g.lineTo(x + 0.5, S);
        g.stroke();
      }
      for (let y = 0; y < S; y += cell) {
        g.beginPath();
        g.moveTo(0, y + 0.5);
        g.lineTo(S, y + 0.5);
        g.stroke();
      }
      g.fillStyle = "rgba(110, 96, 72, 0.04)";
      let seed2 = 2027;
      const rand2 = () => {
        seed2 = seed2 * 1664525 + 1013904223 >>> 0;
        return seed2 / 4294967296;
      };
      for (let i = 0; i < 65; i++) {
        g.fillRect(rand2() * S, rand2() * S, 1.5, 1.5);
      }
      return;
    }
    if (theme.decorStyle === "ink") {
      let seed2 = 7771;
      const rand2 = () => {
        seed2 = seed2 * 1664525 + 1013904223 >>> 0;
        return seed2 / 4294967296;
      };
      g.fillStyle = theme.ribLight;
      for (let y = 0; y < S; y += 6) {
        g.fillRect(0, y, S, 1);
      }
      g.fillStyle = theme.ribDark;
      for (let i = 0; i < 95; i++) {
        g.fillRect(rand2() * S, rand2() * S, 2 + rand2() * 5, 1);
      }
      return;
    }
    const ribW = 8;
    for (let x = 0; x < S; x += ribW) {
      g.fillStyle = theme.ribLight;
      g.fillRect(x, 0, 2, S);
      g.fillStyle = theme.ribDark;
      g.fillRect(x + 4, 0, 2, S);
    }
    let seed = 1337;
    const rand = () => {
      seed = seed * 1664525 + 1013904223 >>> 0;
      return seed / 4294967296;
    };
    g.fillStyle = "rgba(255, 255, 255, 0.08)";
    for (let i = 0; i < 140; i++) {
      g.fillRect(rand() * S, rand() * S, 1.5, 1.5);
    }
    g.fillStyle = "rgba(60, 40, 20, 0.05)";
    for (let i = 0; i < 100; i++) {
      g.fillRect(rand() * S, rand() * S, 1.4, 1.4);
    }
  }
  sampleAltitude(theme, height) {
    const stages = theme.altitudeStages;
    if (!stages || stages.length === 0) {
      return { bgTop: theme.bgTop, bgBottom: theme.bgBottom, nightAlpha: 0, stageName: "" };
    }
    const h = Math.max(0, height);
    if (h <= stages[0].height) {
      return {
        bgTop: stages[0].bgTop,
        bgBottom: stages[0].bgBottom,
        nightAlpha: stages[0].nightAlpha,
        stageName: stages[0].name
      };
    }
    for (let i = 0; i < stages.length - 1; i++) {
      const a = stages[i];
      const b = stages[i + 1];
      if (h >= a.height && h <= b.height) {
        const span = Math.max(1, b.height - a.height);
        const t = clamp((h - a.height) / span, 0, 1);
        return {
          bgTop: lerpColor(a.bgTop, b.bgTop, t),
          bgBottom: lerpColor(a.bgBottom, b.bgBottom, t),
          nightAlpha: lerp(a.nightAlpha, b.nightAlpha, t),
          stageName: t < 0.65 ? a.name : b.name
        };
      }
    }
    const last2 = stages[stages.length - 1];
    return {
      bgTop: last2.bgTop,
      bgBottom: last2.bgBottom,
      nightAlpha: last2.nightAlpha,
      stageName: last2.name
    };
  }
  computeViewport(canvasW, canvasH, fontFamily, safeTopPx = 0, safeBottomPx = 0) {
    const scaleByW = canvasW / WORLD_W;
    const scaleByH = canvasH / WORLD_H;
    const scale = Math.min(scaleByW, scaleByH * 1.15);
    const offsetX = (canvasW - WORLD_W * scale) * 0.5;
    const offsetY = (canvasH - WORLD_H * scale) * 0.5;
    const visibleTop = -offsetY / Math.max(scale, 1e-3);
    const visibleBottom = (canvasH - offsetY) / Math.max(scale, 1e-3);
    const safeTop = visibleTop + Math.max(0, safeTopPx) / Math.max(scale, 1e-3);
    const safeBottom = visibleBottom - Math.max(0, safeBottomPx) / Math.max(scale, 1e-3);
    return { canvasW, canvasH, scale, offsetX, offsetY, visibleTop, visibleBottom, safeTop, safeBottom, fontFamily };
  }
  render(ctx2, game, vp, showHud = true) {
    const theme = skinManager.getTheme();
    const charSkin = skinManager.getCharacter();
    this.ensureBgTile(theme);
    const alt = this.sampleAltitude(theme, game.maxHeight);
    ctx2.setTransform(1, 0, 0, 1, 0, 0);
    const bgImg = assetLoader.getImage(theme.bgImagePath);
    if (bgImg) {
      const imgRatio = bgImg.width / Math.max(1, bgImg.height);
      const canvasRatio = vp.canvasW / Math.max(1, vp.canvasH);
      let dw = vp.canvasW;
      let dh = vp.canvasH;
      if (canvasRatio > imgRatio) {
        dh = vp.canvasW / imgRatio;
      } else {
        dw = vp.canvasH * imgRatio;
      }
      const dx = (vp.canvasW - dw) * 0.5;
      const par = Math.sin(game.cameraY * 6e-4) * Math.min(24, (dh - vp.canvasH) * 0.45);
      const dy2 = (vp.canvasH - dh) * 0.5 + par;
      ctx2.drawImage(bgImg, dx, dy2, dw, dh);
      const altT = clamp(game.maxHeight / 6500, 0, 1);
      const baseAlpha = theme.bgOverlayAlpha ?? 0.14;
      const overlayAlpha = clamp(baseAlpha + altT * 0.54, 0, 0.72);
      ctx2.save();
      ctx2.globalAlpha = overlayAlpha;
      const ovGrad = ctx2.createLinearGradient(0, 0, 0, vp.canvasH);
      ovGrad.addColorStop(0, alt.bgTop);
      ovGrad.addColorStop(1, alt.bgBottom);
      ctx2.fillStyle = ovGrad;
      ctx2.fillRect(0, 0, vp.canvasW, vp.canvasH);
      ctx2.restore();
    } else {
      const bgGrad = ctx2.createLinearGradient(0, 0, 0, vp.canvasH);
      bgGrad.addColorStop(0, alt.bgTop);
      bgGrad.addColorStop(1, alt.bgBottom);
      ctx2.fillStyle = bgGrad;
      ctx2.fillRect(0, 0, vp.canvasW, vp.canvasH);
      if (this.bgTileCanvas) {
        const tile = this.bgTileCanvas;
        const step = this.bgTileSize * Math.max(1, vp.scale * (theme.decorStyle === "doodle" ? 0.8 : 0.55));
        const scrollY = (-game.cameraY * 0.2 * vp.scale % step + step) % step;
        for (let y = -step + scrollY; y < vp.canvasH + step; y += step) {
          for (let x = 0; x < vp.canvasW; x += step) {
            ctx2.drawImage(tile, x, y, step, step);
          }
        }
      }
    }
    let shakeX = 0;
    let shakeY = 0;
    if (game.shakeTimer > 0) {
      const k = game.shakeTimer * 5;
      shakeX = (Math.random() - 0.5) * game.shakeAmp * Math.min(1, k) * 2;
      shakeY = (Math.random() - 0.5) * game.shakeAmp * Math.min(1, k) * 2;
    }
    ctx2.setTransform(vp.scale, 0, 0, vp.scale, vp.offsetX + shakeX * vp.scale, vp.offsetY + shakeY * vp.scale);
    this.drawAltitudeSkyDecor(ctx2, game, theme, vp, alt.nightAlpha);
    this.drawBgDecor(ctx2, game, theme, vp, alt.nightAlpha);
    this.drawLeftBorderDecor(ctx2, game, theme, vp);
    ctx2.save();
    ctx2.translate(0, -game.cameraY);
    for (let i = 0; i < game.platforms.length; i++) {
      this.drawPlatform(ctx2, game.platforms[i], theme);
    }
    for (let i = 0; i < game.hooks.length; i++) {
      this.drawHookRing(ctx2, game.hooks[i], theme, game.time, alt.bgTop);
    }
    if (game.player.hookTimer > 0 && game.player.hookTargetId !== null) {
      ctx2.save();
      ctx2.strokeStyle = theme.hookString;
      ctx2.lineWidth = 4;
      ctx2.setLineDash([8, 4]);
      ctx2.beginPath();
      ctx2.moveTo(game.player.x, game.player.y - 10);
      ctx2.quadraticCurveTo(
        (game.player.x + game.player.hookX) * 0.5 + 12,
        (game.player.y + game.player.hookY) * 0.5,
        game.player.hookX,
        game.player.hookY
      );
      ctx2.stroke();
      ctx2.restore();
    }
    for (let i = 0; i < game.pickups.length; i++) {
      const item = game.pickups[i];
      if (!item.collected) this.drawPickup(ctx2, item, theme);
    }
    for (let i = 0; i < game.enemies.length; i++) {
      this.drawEnemy(ctx2, game.enemies[i], game.player.x, game.player.y, theme);
    }
    for (let i = 0; i < game.yarnBalls.length; i++) {
      this.drawYarnBall(ctx2, game.yarnBalls[i]);
    }
    this.drawPlayerWrapped(ctx2, game, charSkin, theme);
    this.drawParticles(ctx2, game);
    this.drawFloats(ctx2, game, vp.fontFamily);
    ctx2.restore();
    if (showHud) {
      this.drawHud(ctx2, game, theme, vp, alt.stageName);
    }
  }
  drawAltitudeSkyDecor(ctx2, game, theme, vp, nightAlpha) {
    if (theme.decorStyle === "ink") {
      const fadeOut = clamp(1 - nightAlpha * 0.55, 0.25, 1);
      const baseY = vp.visibleBottom + 20;
      ctx2.save();
      ctx2.globalAlpha = 0.26 * fadeOut;
      ctx2.fillStyle = "#5f857b";
      ctx2.beginPath();
      ctx2.moveTo(-20, baseY);
      ctx2.quadraticCurveTo(75, baseY - 290, 175, baseY - 140);
      ctx2.quadraticCurveTo(285, baseY - 340, 440, baseY - 120);
      ctx2.lineTo(440, baseY);
      ctx2.closePath();
      ctx2.fill();
      ctx2.globalAlpha = 0.22 * fadeOut;
      ctx2.fillStyle = "#3d5c5a";
      ctx2.beginPath();
      ctx2.moveTo(-20, baseY);
      ctx2.quadraticCurveTo(120, baseY - 180, 260, baseY - 95);
      ctx2.quadraticCurveTo(350, baseY - 210, 440, baseY - 70);
      ctx2.lineTo(440, baseY);
      ctx2.closePath();
      ctx2.fill();
      ctx2.restore();
    }
    if (nightAlpha > 0.04) {
      ctx2.save();
      ctx2.globalAlpha = nightAlpha * 0.92;
      const moonX = 334;
      const moonY = vp.visibleTop + 148 + Math.sin(game.time * 0.4) * 4;
      ctx2.fillStyle = "#f9e7a8";
      ctx2.beginPath();
      ctx2.arc(moonX, moonY, 26, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.fillStyle = theme.altitudeStages[theme.altitudeStages.length - 1]?.bgTop || "#243059";
      ctx2.beginPath();
      ctx2.arc(moonX + 10, moonY - 6, 22, 0, Math.PI * 2);
      ctx2.fill();
      for (let i = 0; i < 20; i++) {
        const sx = (i * 89 + 37) % (WORLD_W - 40) + 20;
        const sy = vp.visibleTop + (i * 131 + 23) % Math.max(300, Math.floor(vp.visibleBottom - vp.visibleTop));
        const twinkle = 0.45 + 0.55 * Math.sin(game.time * (2.2 + i % 4 * 0.6) + i);
        ctx2.globalAlpha = nightAlpha * twinkle * 0.85;
        ctx2.fillStyle = i % 3 === 0 ? "#fff6cf" : "#dcecff";
        ctx2.beginPath();
        ctx2.arc(sx, sy, i % 4 === 0 ? 2.4 : 1.5, 0, Math.PI * 2);
        ctx2.fill();
      }
      ctx2.restore();
    }
  }
  drawBgDecor(ctx2, game, theme, vp, nightAlpha) {
    const camPar = game.cameraY * 0.35;
    const minY = vp.visibleTop - 140;
    const maxY = vp.visibleBottom + 140;
    if (theme.decorStyle !== "doodle") {
      ctx2.save();
      ctx2.strokeStyle = theme.dashThreadColor;
      ctx2.lineWidth = 2;
      ctx2.setLineDash([6, 6]);
      for (let i = 0; i < 4; i++) {
        const baseY = ((i * 250 - camPar * 0.85) % (WORLD_H + 160) + (WORLD_H + 160)) % (WORLD_H + 160) - 80;
        const sx = i % 2 === 0 ? 74 : 265;
        ctx2.beginPath();
        ctx2.moveTo(sx, baseY);
        ctx2.quadraticCurveTo(sx + 46, baseY - 22, sx + 96, baseY + 6);
        ctx2.stroke();
      }
      ctx2.restore();
    }
    if (theme.bgImagePath && assetLoader.getImage(theme.bgImagePath)) {
      if (nightAlpha > 0.25) {
        for (let i = 0; i < game.bgStars.length; i++) {
          const st = game.bgStars[i];
          const sy = st.y - camPar;
          if (sy < minY || sy > maxY) continue;
          this.drawPaperStar(
            ctx2,
            st.x,
            sy,
            st.size * 0.78,
            st.rot,
            st.alt ? theme.paperStarAlt : theme.paperStarFill,
            "rgba(0,0,0,0)"
          );
        }
      }
      return;
    }
    for (let i = 0; i < game.bgStars.length; i++) {
      const st = game.bgStars[i];
      const sy = st.y - camPar;
      if (sy < minY || sy > maxY) continue;
      if (theme.decorStyle === "doodle" && nightAlpha < 0.25) continue;
      this.drawPaperStar(
        ctx2,
        st.x,
        sy,
        st.size,
        st.rot,
        st.alt ? theme.paperStarAlt : theme.paperStarFill,
        theme.shadowColor
      );
    }
    if (theme.decorStyle !== "doodle" || nightAlpha < 0.5) {
      for (let i = 0; i < game.bgClouds.length; i++) {
        const cl = game.bgClouds[i];
        const cy = cl.y - camPar * 0.72;
        if (cy < minY || cy > maxY) continue;
        this.drawFeltCloudDecor(ctx2, cl.x, cy, cl.scale, theme, nightAlpha);
      }
    }
  }
  drawFeltCloudDecor(ctx2, x, y, scale, theme, nightAlpha) {
    ctx2.save();
    ctx2.translate(x, y);
    ctx2.scale(scale, scale);
    ctx2.globalAlpha = theme.decorStyle === "doodle" ? 0.55 * (1 - nightAlpha * 0.6) : 1 - nightAlpha * 0.28;
    if (theme.decorStyle !== "doodle") {
      ctx2.fillStyle = theme.shadowColor;
      this.traceCloudShape(ctx2, 2, 5);
      ctx2.fill();
    }
    ctx2.fillStyle = theme.cloudFill;
    this.traceCloudShape(ctx2, 0, 0);
    ctx2.fill();
    ctx2.strokeStyle = theme.cloudEdge;
    ctx2.lineWidth = theme.decorStyle === "doodle" ? 1.8 : 2;
    this.traceCloudShape(ctx2, 0, 0);
    ctx2.stroke();
    if (theme.decorStyle === "felt") {
      ctx2.save();
      ctx2.strokeStyle = theme.stitchColor;
      ctx2.lineWidth = 1.6;
      ctx2.lineCap = "round";
      ctx2.setLineDash([4.5, 4.5]);
      ctx2.beginPath();
      ctx2.moveTo(-24, 12);
      ctx2.lineTo(26, 12);
      ctx2.stroke();
      ctx2.beginPath();
      ctx2.arc(-6, -11, 13, Math.PI * 1.12, Math.PI * 1.85);
      ctx2.stroke();
      ctx2.restore();
    }
    ctx2.restore();
  }
  traceCloudShape(ctx2, ox, oy, s = 1) {
    ctx2.beginPath();
    ctx2.moveTo(ox - 28 * s, oy + 18 * s);
    ctx2.bezierCurveTo(ox - 44 * s, oy + 18 * s, ox - 44 * s, oy - 8 * s, ox - 24 * s, oy - 8 * s);
    ctx2.bezierCurveTo(ox - 24 * s, oy - 30 * s, ox + 4 * s, oy - 34 * s, ox + 12 * s, oy - 14 * s);
    ctx2.bezierCurveTo(ox + 28 * s, oy - 18 * s, ox + 38 * s, oy - 4 * s, ox + 34 * s, oy + 4 * s);
    ctx2.bezierCurveTo(ox + 44 * s, oy + 6 * s, ox + 42 * s, oy + 18 * s, ox + 28 * s, oy + 18 * s);
    ctx2.closePath();
  }
  drawLeftBorderDecor(ctx2, game, theme, vp) {
    const topWorldY = vp.visibleTop - 20;
    const bottomWorldY = vp.visibleBottom + 20;
    if (theme.decorStyle === "doodle") {
      ctx2.strokeStyle = theme.ribDark;
      ctx2.lineWidth = 2;
      ctx2.beginPath();
      ctx2.moveTo(34, topWorldY);
      ctx2.lineTo(34, bottomWorldY);
      ctx2.stroke();
      const holeStep = 148;
      const startY = Math.floor((game.cameraY + topWorldY) / holeStep) * holeStep;
      for (let wy = startY; wy <= game.cameraY + bottomWorldY + holeStep; wy += holeStep) {
        const sy = wy - game.cameraY;
        ctx2.fillStyle = "rgba(255, 255, 255, 0.72)";
        ctx2.strokeStyle = "rgba(130, 122, 108, 0.45)";
        ctx2.lineWidth = 1.4;
        ctx2.beginPath();
        ctx2.arc(16, sy, 6.5, 0, Math.PI * 2);
        ctx2.fill();
        ctx2.stroke();
      }
      return;
    }
    const rw = theme.decorStyle === "ink" ? 18 : 24;
    ctx2.fillStyle = theme.shadowColor;
    ctx2.fillRect(rw, topWorldY, theme.decorStyle === "ink" ? 3 : 5, bottomWorldY - topWorldY);
    ctx2.fillStyle = theme.rulerBg;
    ctx2.fillRect(0, topWorldY, rw, bottomWorldY - topWorldY);
    ctx2.fillStyle = theme.rulerEdge;
    ctx2.fillRect(rw - 2.5, topWorldY, 2.5, bottomWorldY - topWorldY);
    const step = 12;
    const startWorld = Math.floor((game.cameraY + topWorldY) / step) * step;
    const endWorld = game.cameraY + bottomWorldY + step;
    ctx2.strokeStyle = theme.rulerTick;
    for (let wy = startWorld; wy <= endWorld; wy += step) {
      const sy = wy - game.cameraY;
      const idx = Math.round(wy / step);
      const isMajor = idx % 10 === 0;
      const isMid = idx % 5 === 0;
      const tickW = (isMajor ? 13 : isMid ? 9 : 5) * (theme.decorStyle === "ink" ? 0.75 : 1);
      ctx2.lineWidth = isMajor ? 1.5 : 1;
      ctx2.beginPath();
      ctx2.moveTo(rw - 2.5 - tickW, sy);
      ctx2.lineTo(rw - 2.5, sy);
      ctx2.stroke();
    }
  }
  drawPlatform(ctx2, plat, theme) {
    const x = plat.x;
    const y = plat.y + plat.bounceOffset;
    const w = plat.w;
    const h = plat.h;
    if (plat.broken) {
      if (plat.breakTimer <= 0) return;
      ctx2.save();
      ctx2.globalAlpha = Math.max(0, plat.breakTimer / 0.32);
      ctx2.translate(x + w * 0.5, y + h * 0.5);
      if (theme.decorStyle === "doodle") {
        const drop = (0.32 - plat.breakTimer) * 60;
        ctx2.fillStyle = theme.cloudPlatFill;
        ctx2.strokeStyle = theme.cloudPlatEdge;
        ctx2.lineWidth = 2;
        ctx2.save();
        ctx2.translate(-w * 0.25, drop);
        ctx2.rotate(-0.35);
        roundRectPath(ctx2, -w * 0.25, -h * 0.45, w * 0.48, h * 0.88, 6);
        ctx2.fill();
        ctx2.stroke();
        ctx2.restore();
        ctx2.save();
        ctx2.translate(w * 0.25, drop);
        ctx2.rotate(0.35);
        roundRectPath(ctx2, -w * 0.23, -h * 0.45, w * 0.48, h * 0.88, 6);
        ctx2.fill();
        ctx2.stroke();
        ctx2.restore();
      } else {
        ctx2.scale(1 + (0.32 - plat.breakTimer) * 0.8, 1 - (0.32 - plat.breakTimer) * 0.6);
        ctx2.fillStyle = theme.cloudPlatFill;
        ctx2.beginPath();
        ctx2.arc(-18, 0, 12, 0, Math.PI * 2);
        ctx2.arc(0, -4, 15, 0, Math.PI * 2);
        ctx2.arc(18, 2, 12, 0, Math.PI * 2);
        ctx2.fill();
      }
      ctx2.restore();
      return;
    }
    if (theme.decorStyle === "doodle") {
      if (plat.kind === "stick") {
        const fill = theme.stickColors[plat.colorIndex % theme.stickColors.length];
        ctx2.fillStyle = fill;
        ctx2.strokeStyle = "#3b372e";
        ctx2.lineWidth = 2.2;
        roundRectPath(ctx2, x, y, w, h, 9);
        ctx2.fill();
        ctx2.stroke();
        ctx2.fillStyle = "rgba(255,255,255,0.34)";
        roundRectPath(ctx2, x + 6, y + 3, w - 12, 5, 3);
        ctx2.fill();
      } else if (plat.kind === "button") {
        const fill = theme.buttonColors[plat.colorIndex % theme.buttonColors.length];
        ctx2.fillStyle = fill;
        ctx2.strokeStyle = "#2d3b42";
        ctx2.lineWidth = 2.2;
        roundRectPath(ctx2, x, y, w, h - 2, 10);
        ctx2.fill();
        ctx2.stroke();
        ctx2.fillStyle = "rgba(255,255,255,0.38)";
        roundRectPath(ctx2, x + 6, y + 3, w - 12, 5, 3);
        ctx2.fill();
      } else {
        ctx2.fillStyle = theme.cloudPlatFill;
        ctx2.strokeStyle = theme.cloudPlatEdge;
        ctx2.lineWidth = 2.2;
        roundRectPath(ctx2, x, y, w, h - 2, 8);
        ctx2.fill();
        ctx2.stroke();
        ctx2.beginPath();
        ctx2.moveTo(x + w * 0.48, y);
        ctx2.lineTo(x + w * 0.44, y + h * 0.48);
        ctx2.lineTo(x + w * 0.54, y + h * 0.72);
        ctx2.lineTo(x + w * 0.5, y + h - 2);
        ctx2.stroke();
      }
      if (plat.hasSpring) this.drawYarnSpoolSpring(ctx2, x + w * 0.5, y, plat.springAnim, theme);
      return;
    }
    if (plat.kind === "stick") {
      const fill = theme.stickColors[plat.colorIndex % theme.stickColors.length];
      ctx2.fillStyle = theme.shadowColor;
      roundRectPath(ctx2, x + 2, y + 5, w, h, h * 0.5);
      ctx2.fill();
      ctx2.fillStyle = fill;
      roundRectPath(ctx2, x, y, w, h, h * 0.5);
      ctx2.fill();
      ctx2.fillStyle = theme.stickHighlight;
      roundRectPath(ctx2, x + 8, y + 3, w - 16, h * 0.32, h * 0.16);
      ctx2.fill();
      ctx2.strokeStyle = theme.decorStyle === "ink" ? "rgba(54, 72, 62, 0.36)" : "rgba(85, 62, 42, 0.24)";
      ctx2.lineWidth = 1.4;
      roundRectPath(ctx2, x, y, w, h, h * 0.5);
      ctx2.stroke();
      if (theme.decorStyle === "ink") {
        ctx2.strokeStyle = "rgba(42, 68, 56, 0.38)";
        ctx2.lineWidth = 1.8;
        ctx2.beginPath();
        ctx2.moveTo(x + w * 0.34, y + 2);
        ctx2.lineTo(x + w * 0.34, y + h - 2);
        ctx2.moveTo(x + w * 0.68, y + 2);
        ctx2.lineTo(x + w * 0.68, y + h - 2);
        ctx2.stroke();
      }
    } else if (plat.kind === "button") {
      const fill = theme.buttonColors[plat.colorIndex % theme.buttonColors.length];
      ctx2.fillStyle = theme.shadowColor;
      roundRectPath(ctx2, x + 2, y + 7, w, h, h * 0.5);
      ctx2.fill();
      ctx2.fillStyle = fill;
      roundRectPath(ctx2, x, y + 3, w, h, h * 0.5);
      ctx2.fill();
      ctx2.fillStyle = "rgba(0, 0, 0, 0.14)";
      roundRectPath(ctx2, x, y + 3, w, h, h * 0.5);
      ctx2.fill();
      ctx2.fillStyle = fill;
      roundRectPath(ctx2, x, y - 1, w, h - 2, (h - 2) * 0.5);
      ctx2.fill();
      ctx2.strokeStyle = "rgba(255, 255, 255, 0.36)";
      ctx2.lineWidth = 1.8;
      roundRectPath(ctx2, x + 8, y + 3, w - 16, h - 10, (h - 10) * 0.5);
      ctx2.stroke();
      const cx = x + w * 0.5;
      const cy = y + (h - 2) * 0.5 - 1;
      ctx2.fillStyle = "rgba(55, 36, 26, 0.45)";
      for (const dx of [-11, 11]) {
        ctx2.beginPath();
        ctx2.arc(cx + dx, cy - 2.5, 2.3, 0, Math.PI * 2);
        ctx2.arc(cx + dx, cy + 3.2, 2.3, 0, Math.PI * 2);
        ctx2.fill();
      }
      if (plat.vx !== 0) {
        ctx2.fillStyle = "rgba(255, 255, 255, 0.72)";
        ctx2.beginPath();
        ctx2.moveTo(x + 14, cy);
        ctx2.lineTo(x + 20, cy - 4);
        ctx2.lineTo(x + 20, cy + 4);
        ctx2.closePath();
        ctx2.moveTo(x + w - 14, cy);
        ctx2.lineTo(x + w - 20, cy - 4);
        ctx2.lineTo(x + w - 20, cy + 4);
        ctx2.closePath();
        ctx2.fill();
      }
    } else {
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;
      const rx = w * 0.5;
      ctx2.fillStyle = theme.shadowColor;
      this.traceCloudPlat(ctx2, cx + 2, cy + 5, rx, h * 0.78);
      ctx2.fill();
      ctx2.fillStyle = theme.cloudPlatFill;
      ctx2.strokeStyle = theme.cloudPlatEdge;
      ctx2.lineWidth = 2;
      this.traceCloudPlat(ctx2, cx, cy, rx, h * 0.78);
      ctx2.fill();
      ctx2.stroke();
      ctx2.save();
      ctx2.strokeStyle = theme.stitchColor;
      ctx2.lineWidth = 1.5;
      ctx2.lineCap = "round";
      ctx2.setLineDash([4, 4]);
      ctx2.beginPath();
      ctx2.moveTo(cx - rx * 0.62, cy + h * 0.25);
      ctx2.lineTo(cx + rx * 0.62, cy + h * 0.25);
      ctx2.stroke();
      ctx2.restore();
    }
    if (plat.hasSpring) {
      this.drawYarnSpoolSpring(ctx2, x + w * 0.5, y, plat.springAnim, theme);
    }
  }
  traceCloudPlat(ctx2, cx, cy, rx, ry) {
    ctx2.beginPath();
    ctx2.moveTo(cx - rx * 0.72, cy + ry * 0.68);
    ctx2.bezierCurveTo(cx - rx * 1.05, cy + ry * 0.68, cx - rx * 1.02, cy - ry * 0.45, cx - rx * 0.52, cy - ry * 0.45);
    ctx2.bezierCurveTo(cx - rx * 0.42, cy - ry * 1.12, cx + rx * 0.14, cy - ry * 1.15, cx + rx * 0.26, cy - ry * 0.52);
    ctx2.bezierCurveTo(cx + rx * 0.68, cy - ry * 0.68, cx + rx * 1.04, cy - ry * 0.12, cx + rx * 0.96, cy + ry * 0.34);
    ctx2.bezierCurveTo(cx + rx * 0.98, cy + ry * 0.68, cx + rx * 0.78, cy + ry * 0.68, cx + rx * 0.68, cy + ry * 0.68);
    ctx2.closePath();
  }
  drawYarnSpoolSpring(ctx2, cx, baseY, anim, theme) {
    const stretch = anim > 0 ? Math.sin(anim * Math.PI * 6) * 8 + 14 : 0;
    const h = 24 + stretch;
    const topY = baseY - h;
    if (theme.decorStyle === "doodle") {
      ctx2.strokeStyle = "#3b372e";
      ctx2.lineWidth = 3;
      ctx2.beginPath();
      ctx2.moveTo(cx - 12, baseY - 2);
      ctx2.lineTo(cx + 12, baseY - 7);
      ctx2.lineTo(cx - 12, topY + 11);
      ctx2.lineTo(cx + 12, topY + 5);
      ctx2.stroke();
      ctx2.fillStyle = "#a0a8b0";
      roundRectPath(ctx2, cx - 16, topY, 32, 7, 3);
      ctx2.fill();
      ctx2.strokeStyle = "#3b372e";
      ctx2.lineWidth = 2;
      ctx2.stroke();
      return;
    }
    ctx2.fillStyle = theme.shadowColor;
    roundRectPath(ctx2, cx - 18, baseY - 4, 40, 7, 3);
    ctx2.fill();
    ctx2.strokeStyle = "#efe0c2";
    ctx2.lineWidth = 4;
    ctx2.lineCap = "round";
    const coils = 4;
    for (let i = 0; i < coils; i++) {
      const cy = topY + 6 + i / Math.max(1, coils - 1) * (h - 12);
      ctx2.beginPath();
      ctx2.moveTo(cx - 12, cy);
      ctx2.lineTo(cx + 12, cy + 2.5);
      ctx2.stroke();
    }
    ctx2.strokeStyle = "#c9a675";
    ctx2.lineWidth = 1.6;
    for (let i = 0; i < coils; i++) {
      const cy = topY + 6 + i / Math.max(1, coils - 1) * (h - 12);
      ctx2.beginPath();
      ctx2.moveTo(cx - 12, cy + 1.8);
      ctx2.lineTo(cx + 12, cy + 4);
      ctx2.stroke();
    }
    ctx2.fillStyle = "#cf9e69";
    ctx2.strokeStyle = "#8b5f34";
    ctx2.lineWidth = 1.5;
    roundRectPath(ctx2, cx - 19, baseY - 7, 38, 7, 3.5);
    ctx2.fill();
    ctx2.stroke();
    ctx2.fillStyle = "#dca972";
    roundRectPath(ctx2, cx - 19, topY, 38, 8, 4);
    ctx2.fill();
    ctx2.stroke();
  }
  drawHookRing(ctx2, hk, theme, time, holeColor) {
    const bob = Math.sin(time * 3 + hk.id) * 3;
    const x = hk.x;
    const y = hk.y + bob;
    const r = hk.radius;
    ctx2.save();
    ctx2.strokeStyle = theme.dashThreadColor;
    ctx2.lineWidth = 1.6;
    ctx2.setLineDash([4, 4]);
    ctx2.beginPath();
    ctx2.moveTo(x, y - r - 26);
    ctx2.lineTo(x, y - r);
    ctx2.stroke();
    ctx2.restore();
    if (hk.cooldown <= 0) {
      const pulse = 1 + Math.sin(time * 5 + hk.id) * 0.14;
      ctx2.strokeStyle = "rgba(255, 248, 224, 0.55)";
      ctx2.lineWidth = 2;
      ctx2.beginPath();
      ctx2.arc(x, y, r * 1.42 * pulse, 0, Math.PI * 2);
      ctx2.stroke();
    }
    ctx2.fillStyle = theme.shadowColor;
    ctx2.beginPath();
    ctx2.arc(x + 2, y + 4, r, 0, Math.PI * 2);
    ctx2.fill();
    const ringColor = hk.cooldown > 0 ? "#cfc5b6" : theme.buttonColors[hk.colorIndex % theme.buttonColors.length];
    ctx2.fillStyle = ringColor;
    ctx2.strokeStyle = theme.decorStyle === "doodle" ? "#3b372e" : "#fff9ee";
    ctx2.lineWidth = 2.4;
    ctx2.beginPath();
    ctx2.arc(x, y, r, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.stroke();
    ctx2.fillStyle = holeColor;
    ctx2.beginPath();
    ctx2.arc(x, y, r * 0.42, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.fillStyle = "#fff9ee";
    for (let i = 0; i < 4; i++) {
      const ang = Math.PI * 0.5 * i + 0.4;
      ctx2.beginPath();
      ctx2.arc(x + Math.cos(ang) * r * 0.72, y + Math.sin(ang) * r * 0.72, 1.8, 0, Math.PI * 2);
      ctx2.fill();
    }
  }
  drawPickup(ctx2, item, theme) {
    const bob = Math.sin(item.phase) * 4;
    const x = item.x;
    const y = item.y + bob;
    if (item.kind === "star") {
      this.drawPaperStar(ctx2, x, y, 13, Math.sin(item.phase * 0.6) * 0.16, theme.starColor, theme.shadowColor, theme.starEdge);
    } else if (item.kind === "plane") {
      this.drawOrigamiPlane(ctx2, x, y, -0.35, 1, theme.shadowColor);
    } else {
      ctx2.save();
      ctx2.translate(x, y);
      ctx2.fillStyle = theme.shadowColor;
      ctx2.beginPath();
      ctx2.arc(2, 4, 17, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.fillStyle = "#e7f7f4";
      ctx2.strokeStyle = "#5ca99d";
      ctx2.lineWidth = 3;
      ctx2.beginPath();
      ctx2.arc(0, 0, 17, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.strokeStyle = "#d45a46";
      ctx2.lineWidth = 5;
      ctx2.lineCap = "round";
      ctx2.beginPath();
      ctx2.arc(0, -1, 7, Math.PI, 0, true);
      ctx2.moveTo(-7, -1);
      ctx2.lineTo(-7, -8);
      ctx2.moveTo(7, -1);
      ctx2.lineTo(7, -8);
      ctx2.stroke();
      ctx2.fillStyle = "#f3f7f8";
      ctx2.fillRect(-9.5, -10, 5, 4);
      ctx2.fillRect(4.5, -10, 5, 4);
      ctx2.restore();
    }
  }
  drawPaperStar(ctx2, x, y, r, rot, fill, shadow, stroke) {
    const trace = (ox, oy) => {
      ctx2.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r : r * 0.46;
        const ang = Math.PI / 5 * i - Math.PI * 0.5 + rot;
        const px = x + ox + Math.cos(ang) * rad;
        const py = y + oy + Math.sin(ang) * rad;
        if (i === 0) ctx2.moveTo(px, py);
        else ctx2.lineTo(px, py);
      }
      ctx2.closePath();
    };
    ctx2.fillStyle = shadow;
    trace(1.5, 3);
    ctx2.fill();
    ctx2.fillStyle = fill;
    trace(0, 0);
    ctx2.fill();
    if (stroke) {
      ctx2.strokeStyle = stroke;
      ctx2.lineWidth = 1.4;
      ctx2.stroke();
    }
  }
  drawOrigamiPlane(ctx2, x, y, rot, scale, shadow) {
    ctx2.save();
    ctx2.translate(x, y);
    ctx2.rotate(rot);
    ctx2.scale(scale, scale);
    ctx2.fillStyle = shadow;
    ctx2.beginPath();
    ctx2.moveTo(22, 4);
    ctx2.lineTo(-18, -10);
    ctx2.lineTo(-11, 14);
    ctx2.closePath();
    ctx2.fill();
    ctx2.fillStyle = "#fbf8f2";
    ctx2.strokeStyle = "#c8bfb0";
    ctx2.lineWidth = 1.4;
    ctx2.beginPath();
    ctx2.moveTo(22, 0);
    ctx2.lineTo(-19, -13);
    ctx2.lineTo(-10, 0);
    ctx2.closePath();
    ctx2.fill();
    ctx2.stroke();
    ctx2.fillStyle = "#e5dccb";
    ctx2.beginPath();
    ctx2.moveTo(22, 0);
    ctx2.lineTo(-10, 0);
    ctx2.lineTo(-13, 12);
    ctx2.closePath();
    ctx2.fill();
    ctx2.stroke();
    ctx2.restore();
  }
  drawEnemy(ctx2, en, px, py, theme) {
    ctx2.save();
    ctx2.translate(en.x, en.y);
    ctx2.rotate(en.rot);
    const snip = en.alive ? Math.sin(en.phase) * 0.24 : 0.4;
    if (theme.decorStyle === "doodle") {
      ctx2.fillStyle = "#53a5db";
      ctx2.strokeStyle = "#2d2b24";
      ctx2.lineWidth = 2.4;
      ctx2.beginPath();
      ctx2.arc(0, -2, 19, Math.PI, 0);
      ctx2.lineTo(19, 10);
      ctx2.lineTo(10, 6);
      ctx2.lineTo(0, 12);
      ctx2.lineTo(-10, 6);
      ctx2.lineTo(-19, 10);
      ctx2.closePath();
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = "#ffffff";
      ctx2.beginPath();
      ctx2.arc(-6, -4, 4.5, 0, Math.PI * 2);
      ctx2.arc(6, -4, 4.5, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.fillStyle = "#1d1b18";
      ctx2.beginPath();
      ctx2.arc(-6, -4, 2.2, 0, Math.PI * 2);
      ctx2.arc(6, -4, 2.2, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.strokeStyle = "#2d2b24";
      ctx2.lineWidth = 1.8;
      ctx2.beginPath();
      ctx2.moveTo(-6, 3);
      ctx2.lineTo(6, 3);
      ctx2.stroke();
      ctx2.restore();
      return;
    }
    for (const dir of [-1, 1]) {
      ctx2.save();
      ctx2.rotate(dir * (0.28 + snip));
      ctx2.fillStyle = dir < 0 ? "#aeb6be" : "#cfd5db";
      ctx2.strokeStyle = "#6c737b";
      ctx2.lineWidth = 1.4;
      ctx2.beginPath();
      ctx2.moveTo(0, 0);
      ctx2.lineTo(dir * 7, 26);
      ctx2.lineTo(0, 32);
      ctx2.lineTo(dir * -3, 12);
      ctx2.closePath();
      ctx2.fill();
      ctx2.stroke();
      ctx2.restore();
    }
    ctx2.fillStyle = "#6e767f";
    ctx2.beginPath();
    ctx2.arc(0, 6, 3.2, 0, Math.PI * 2);
    ctx2.fill();
    const lookAngle = Math.atan2(py - en.y, px - en.x);
    for (const dir of [-1, 1]) {
      const hx = dir * 13;
      const hy = -12;
      ctx2.fillStyle = "#c8a982";
      ctx2.strokeStyle = "#8b6e49";
      ctx2.lineWidth = 2;
      ctx2.beginPath();
      ctx2.arc(hx, hy, 12, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = "#ffffff";
      ctx2.strokeStyle = "#473c33";
      ctx2.lineWidth = 1.2;
      ctx2.beginPath();
      ctx2.arc(hx, hy - 1, 7.6, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = "#1b1817";
      ctx2.beginPath();
      ctx2.arc(hx + Math.cos(lookAngle) * 2.6, hy - 1 + Math.sin(lookAngle) * 2.6, 3.5, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.fillStyle = "#ffffff";
      ctx2.beginPath();
      ctx2.arc(hx + Math.cos(lookAngle) * 1.8 - 1, hy - 2.4 + Math.sin(lookAngle) * 1.8, 1.2, 0, Math.PI * 2);
      ctx2.fill();
    }
    ctx2.restore();
  }
  drawYarnBall(ctx2, b) {
    ctx2.save();
    ctx2.translate(b.x, b.y);
    ctx2.rotate(b.rot);
    ctx2.fillStyle = b.color;
    ctx2.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx2.lineWidth = 1.5;
    ctx2.beginPath();
    ctx2.arc(0, 0, 8.5, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.stroke();
    ctx2.strokeStyle = "rgba(60, 35, 20, 0.3)";
    ctx2.lineWidth = 1.3;
    ctx2.beginPath();
    ctx2.arc(0, 0, 5.2, 0.2, Math.PI * 1.4);
    ctx2.stroke();
    ctx2.restore();
  }
  drawPlayerWrapped(ctx2, game, skin, theme) {
    this.drawPlayer(ctx2, game, game.player.x, game.player.y, skin, theme);
    if (game.player.x < 40) {
      this.drawPlayer(ctx2, game, game.player.x + WORLD_W, game.player.y, skin, theme);
    } else if (game.player.x > WORLD_W - 40) {
      this.drawPlayer(ctx2, game, game.player.x - WORLD_W, game.player.y, skin, theme);
    }
  }
  drawPlayer(ctx2, game, x, y, skin, theme) {
    const p = game.player;
    ctx2.save();
    ctx2.translate(x, y);
    if (p.planeTimer > 0) {
      this.drawOrigamiPlane(ctx2, 0, 18, -Math.PI * 0.5, 1.35, theme.shadowColor);
    }
    if (p.magnetTimer > 0) {
      ctx2.strokeStyle = "rgba(130, 214, 200, 0.55)";
      ctx2.lineWidth = 2.5;
      ctx2.setLineDash([6, 6]);
      ctx2.beginPath();
      ctx2.arc(0, 0, 38 + Math.sin(game.time * 8) * 3, 0, Math.PI * 2);
      ctx2.stroke();
      ctx2.setLineDash([]);
    }
    ctx2.rotate(p.flipAngle + p.vx * 28e-5);
    ctx2.scale(p.facing * p.squashX, p.squashY);
    ctx2.fillStyle = theme.shadowColor;
    ctx2.beginPath();
    ctx2.ellipse(2, 16, 20, 10, 0, 0, Math.PI * 2);
    ctx2.fill();
    const spriteImg = assetLoader.getImage(skin.spritePath);
    if (spriteImg) {
      const sz = 68 * (skin.spriteScale ?? 1);
      ctx2.drawImage(spriteImg, -sz * 0.5, -sz * 0.54, sz, sz);
    } else {
      this.drawCharacterSprite(ctx2, skin, game.time, {
        scarfWave: p.scarfWave,
        armUp: p.vy < -100 || p.shootAnim > 0,
        shooting: p.shootAnim > 0,
        dizzy: p.dizzy
      });
    }
    ctx2.restore();
  }
  /** 对外复用的角色缩略预览绘制（供「角色与背景」装扮工坊卡片与海报使用） */
  drawCharacterPreview(ctx2, skin, x, y, scale, time) {
    ctx2.save();
    ctx2.translate(x, y);
    ctx2.scale(scale, scale);
    const spriteImg = assetLoader.getImage(skin.spritePath);
    if (spriteImg) {
      const sz = 66 * (skin.spriteScale ?? 1);
      ctx2.drawImage(spriteImg, -sz * 0.5, -sz * 0.52, sz, sz);
    } else {
      this.drawCharacterSprite(ctx2, skin, time, {
        scarfWave: time * 5,
        armUp: Math.sin(time * 3) > 0,
        shooting: false,
        dizzy: false
      });
    }
    ctx2.restore();
  }
  /** 对外复用的背景主题缩略小卡预览（供装扮工坊卡片使用） */
  drawThemePreviewSwatch(ctx2, theme, x, y, w, h) {
    ctx2.save();
    roundRectPath(ctx2, x, y, w, h, 8);
    ctx2.clip();
    const bgImg = assetLoader.getImage(theme.bgImagePath);
    if (bgImg) {
      const imgRatio = bgImg.width / Math.max(1, bgImg.height);
      const boxRatio = w / Math.max(1, h);
      let sw = bgImg.width;
      let sh = bgImg.height;
      let sx = 0;
      let sy = 0;
      if (boxRatio > imgRatio) {
        sh = bgImg.width / boxRatio;
        sy = (bgImg.height - sh) * 0.5;
      } else {
        sw = bgImg.height * boxRatio;
        sx = (bgImg.width - sw) * 0.5;
      }
      ctx2.drawImage(bgImg, sx, sy, sw, sh, x, y, w, h);
    } else {
      const g = ctx2.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, theme.bgTop);
      g.addColorStop(1, theme.bgBottom);
      ctx2.fillStyle = g;
      ctx2.fillRect(x, y, w, h);
      if (theme.decorStyle === "doodle") {
        ctx2.strokeStyle = theme.ribLight;
        ctx2.lineWidth = 1;
        for (let gx = x; gx < x + w; gx += 12) {
          ctx2.beginPath();
          ctx2.moveTo(gx, y);
          ctx2.lineTo(gx, y + h);
          ctx2.stroke();
        }
        for (let gy = y; gy < y + h; gy += 12) {
          ctx2.beginPath();
          ctx2.moveTo(x, gy);
          ctx2.lineTo(x + w, gy);
          ctx2.stroke();
        }
        ctx2.strokeStyle = theme.ribDark;
        ctx2.lineWidth = 1.5;
        ctx2.beginPath();
        ctx2.moveTo(x + 12, y);
        ctx2.lineTo(x + 12, y + h);
        ctx2.stroke();
      } else if (theme.decorStyle === "felt") {
        ctx2.fillStyle = theme.ribLight;
        for (let gx = x; gx < x + w; gx += 6) {
          ctx2.fillRect(gx, y, 1.5, h);
        }
        ctx2.fillStyle = theme.rulerBg;
        ctx2.fillRect(x, y, 8, h);
      } else {
        ctx2.fillStyle = "rgba(84, 122, 112, 0.35)";
        ctx2.beginPath();
        ctx2.moveTo(x, y + h);
        ctx2.quadraticCurveTo(x + w * 0.35, y + h * 0.42, x + w * 0.72, y + h * 0.68);
        ctx2.quadraticCurveTo(x + w * 0.88, y + h * 0.48, x + w, y + h * 0.76);
        ctx2.lineTo(x + w, y + h);
        ctx2.closePath();
        ctx2.fill();
      }
    }
    ctx2.fillStyle = theme.stickColors[0];
    roundRectPath(ctx2, x + w * 0.16, y + h * 0.62, w * 0.38, 7, 3.5);
    ctx2.fill();
    ctx2.fillStyle = theme.buttonColors[0];
    roundRectPath(ctx2, x + w * 0.5, y + h * 0.34, w * 0.36, 7, 3.5);
    ctx2.fill();
    this.drawPaperStar(ctx2, x + w * 0.72, y + h * 0.22, 5, 0.1, theme.starColor, "rgba(0,0,0,0)");
    ctx2.restore();
    ctx2.strokeStyle = "rgba(80, 62, 42, 0.24)";
    ctx2.lineWidth = 1.4;
    roundRectPath(ctx2, x, y, w, h, 8);
    ctx2.stroke();
  }
  drawCharacterSprite(ctx2, skin, time, state) {
    if (skin.earStyle === "doodler") {
      const kick2 = Math.sin(time * 12) * 2;
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 2.6;
      ctx2.lineCap = "round";
      for (const lx of [-13, -5, 5, 13]) {
        const dy2 = lx < 0 ? kick2 : -kick2;
        ctx2.beginPath();
        ctx2.moveTo(lx, 17);
        ctx2.lineTo(lx, 26 + dy2 * 0.6);
        ctx2.lineTo(lx + 5, 26 + dy2 * 0.6);
        ctx2.stroke();
      }
      ctx2.fillStyle = skin.bodyFill;
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 2.4;
      ctx2.beginPath();
      ctx2.arc(0, -4, 20, Math.PI, 0);
      ctx2.lineTo(20, 17);
      ctx2.lineTo(-20, 17);
      ctx2.closePath();
      ctx2.fill();
      ctx2.stroke();
      ctx2.save();
      ctx2.beginPath();
      ctx2.rect(-19, 5, 38, 12);
      ctx2.clip();
      ctx2.fillStyle = skin.scarfA;
      ctx2.fillRect(-19, 5, 38, 12);
      ctx2.fillStyle = skin.scarfB;
      ctx2.fillRect(-19, 9, 38, 3.5);
      ctx2.restore();
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 2;
      ctx2.beginPath();
      ctx2.moveTo(-20, 5);
      ctx2.lineTo(20, 5);
      ctx2.stroke();
      ctx2.save();
      if (state.shooting) {
        ctx2.rotate(-0.9);
      }
      ctx2.fillStyle = skin.muzzleFill;
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 2.2;
      ctx2.beginPath();
      ctx2.moveTo(12, -8);
      ctx2.lineTo(31, -6);
      ctx2.lineTo(31, 4);
      ctx2.lineTo(12, 2);
      ctx2.closePath();
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = skin.earInner;
      ctx2.beginPath();
      ctx2.ellipse(31, -1, 3.2, 6, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.restore();
      if (state.dizzy) {
        ctx2.strokeStyle = skin.eyeColor;
        ctx2.lineWidth = 2.2;
        for (const ex of [-4, 8]) {
          ctx2.beginPath();
          ctx2.moveTo(ex - 3, -13);
          ctx2.lineTo(ex + 3, -7);
          ctx2.moveTo(ex + 3, -13);
          ctx2.lineTo(ex - 3, -7);
          ctx2.stroke();
        }
      } else {
        ctx2.fillStyle = skin.eyeColor;
        ctx2.beginPath();
        ctx2.arc(-4, -10, 3.2, 0, Math.PI * 2);
        ctx2.arc(8, -10, 3.2, 0, Math.PI * 2);
        ctx2.fill();
      }
      return;
    }
    if (skin.earStyle === "pikachu") {
      const kick2 = Math.sin(time * 12) * 2;
      ctx2.save();
      ctx2.translate(-16, 12);
      ctx2.rotate(-0.18 + Math.sin(state.scarfWave) * 0.08);
      ctx2.fillStyle = "#c88c24";
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 1.6;
      ctx2.beginPath();
      ctx2.moveTo(0, 0);
      ctx2.lineTo(-10, -4);
      ctx2.lineTo(-7, -11);
      ctx2.lineTo(-18, -17);
      ctx2.lineTo(-13, -24);
      ctx2.lineTo(-4, -16);
      ctx2.lineTo(-6, -9);
      ctx2.lineTo(2, -4);
      ctx2.closePath();
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = skin.bodyFill;
      ctx2.beginPath();
      ctx2.moveTo(-7, -11);
      ctx2.lineTo(-18, -17);
      ctx2.lineTo(-13, -24);
      ctx2.lineTo(-4, -16);
      ctx2.closePath();
      ctx2.fill();
      ctx2.restore();
      for (const dir of [-1, 1]) {
        ctx2.save();
        ctx2.translate(dir * 10, -18);
        ctx2.rotate(dir * 0.42);
        ctx2.fillStyle = skin.bodyFill;
        ctx2.strokeStyle = skin.outlineColor;
        ctx2.lineWidth = 1.6;
        ctx2.beginPath();
        ctx2.ellipse(0, -13, 5.2, 14, 0, 0, Math.PI * 2);
        ctx2.fill();
        ctx2.stroke();
        ctx2.save();
        ctx2.beginPath();
        ctx2.ellipse(0, -13, 5.2, 14, 0, 0, Math.PI * 2);
        ctx2.clip();
        ctx2.fillStyle = skin.earInner;
        ctx2.fillRect(-7, -28, 14, 11);
        ctx2.restore();
        ctx2.restore();
      }
      ctx2.fillStyle = skin.bodyDark;
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 1.4;
      ctx2.beginPath();
      ctx2.ellipse(-10, 22 + kick2, 7, 4.6, -0.2, 0, Math.PI * 2);
      ctx2.ellipse(10, 22 - kick2, 7, 4.6, 0.2, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      const armOff = state.armUp ? -10 : 0;
      ctx2.fillStyle = skin.bodyFill;
      ctx2.beginPath();
      ctx2.ellipse(-20, 4 + armOff, 6, 4.5, 0.5, 0, Math.PI * 2);
      ctx2.ellipse(20, 4 + armOff, 6, 4.5, -0.5, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = skin.bodyFill;
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 1.8;
      ctx2.beginPath();
      ctx2.ellipse(0, 1, 21, 23, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = skin.blushColor;
      ctx2.beginPath();
      ctx2.arc(-10, -2, 5.2, 0, Math.PI * 2);
      ctx2.arc(15, -2, 5.2, 0, Math.PI * 2);
      ctx2.fill();
      this.drawSimpleEyes(ctx2, -4, 11, -10, skin.eyeColor, state.dizzy);
      ctx2.fillStyle = "#332418";
      ctx2.beginPath();
      ctx2.ellipse(4, -7, 2.2, 1.5, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.strokeStyle = "#332418";
      ctx2.lineWidth = 1.5;
      ctx2.beginPath();
      ctx2.arc(1.5, -3.5, 2.8, 0.1, Math.PI - 0.1);
      ctx2.arc(6.5, -3.5, 2.8, 0.1, Math.PI - 0.1);
      ctx2.stroke();
      return;
    }
    if (skin.earStyle === "patrick") {
      const kick2 = Math.sin(time * 12) * 2;
      const armOff = state.armUp ? -9 : 0;
      ctx2.fillStyle = skin.bodyFill;
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 1.8;
      ctx2.beginPath();
      ctx2.moveTo(0, -34);
      ctx2.quadraticCurveTo(14, -18, 17, 0);
      ctx2.lineTo(29, -4 + armOff);
      ctx2.quadraticCurveTo(32, 3 + armOff, 24, 9 + armOff);
      ctx2.lineTo(18, 10);
      ctx2.quadraticCurveTo(21, 20, 12, 24 - kick2);
      ctx2.lineTo(2, 24 - kick2);
      ctx2.lineTo(0, 18);
      ctx2.lineTo(-2, 24 + kick2);
      ctx2.lineTo(-12, 24 + kick2);
      ctx2.quadraticCurveTo(-21, 20, -18, 10);
      ctx2.lineTo(-24, 9 + armOff);
      ctx2.quadraticCurveTo(-32, 3 + armOff, -29, -4 + armOff);
      ctx2.lineTo(-17, 0);
      ctx2.quadraticCurveTo(-14, -18, 0, -34);
      ctx2.closePath();
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = skin.scarfA;
      ctx2.strokeStyle = "#3f6e2b";
      ctx2.lineWidth = 1.6;
      roundRectPath(ctx2, -19, 8, 38, 12, 5);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = skin.scarfB;
      ctx2.beginPath();
      ctx2.arc(-10, 14, 3.2, 0, Math.PI * 2);
      ctx2.arc(8, 15, 3, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.strokeStyle = "#2d1c1d";
      ctx2.lineWidth = 2.4;
      ctx2.lineCap = "round";
      ctx2.beginPath();
      ctx2.moveTo(-9, -18);
      ctx2.lineTo(-1, -16);
      ctx2.moveTo(4, -16);
      ctx2.lineTo(12, -18);
      ctx2.stroke();
      if (state.dizzy) {
        this.drawSimpleEyes(ctx2, -4, 7, -10, skin.eyeColor, true);
      } else {
        for (const ex of [-4, 7]) {
          ctx2.fillStyle = "#ffffff";
          ctx2.strokeStyle = "#2d1c1d";
          ctx2.lineWidth = 1.2;
          ctx2.beginPath();
          ctx2.ellipse(ex, -10, 4.5, 5.5, 0, 0, Math.PI * 2);
          ctx2.fill();
          ctx2.stroke();
          ctx2.fillStyle = skin.eyeColor;
          ctx2.beginPath();
          ctx2.arc(ex + 1, -10, 2, 0, Math.PI * 2);
          ctx2.fill();
        }
      }
      ctx2.strokeStyle = "#6c2f34";
      ctx2.lineWidth = 1.6;
      ctx2.beginPath();
      ctx2.arc(2, -1, 6.2, 0.1, Math.PI - 0.1);
      ctx2.stroke();
      return;
    }
    if (skin.earStyle === "mario") {
      const kick2 = Math.sin(time * 12) * 2;
      ctx2.fillStyle = "#6e4220";
      ctx2.strokeStyle = "#3b210e";
      ctx2.lineWidth = 1.4;
      ctx2.beginPath();
      ctx2.ellipse(-9, 22 + kick2, 7.5, 5, -0.1, 0, Math.PI * 2);
      ctx2.ellipse(9, 22 - kick2, 7.5, 5, 0.1, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      const armOff = state.armUp ? -11 : -1;
      ctx2.fillStyle = "#ffffff";
      ctx2.strokeStyle = "#5c5c5c";
      ctx2.beginPath();
      ctx2.arc(-21, 5 + armOff, 6.2, 0, Math.PI * 2);
      ctx2.arc(21, 5 + armOff, 6.2, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = skin.bellyFill;
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 1.6;
      roundRectPath(ctx2, -17, 1, 34, 21, 9);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = skin.bodyFill;
      roundRectPath(ctx2, -16, 7, 32, 16, 8);
      ctx2.fill();
      ctx2.fillRect(-12, 1, 6, 10);
      ctx2.fillRect(6, 1, 6, 10);
      ctx2.fillStyle = skin.scarfB;
      ctx2.beginPath();
      ctx2.arc(-9, 9, 2.7, 0, Math.PI * 2);
      ctx2.arc(9, 9, 2.7, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.fillStyle = skin.muzzleFill;
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 1.6;
      ctx2.beginPath();
      ctx2.arc(0, -10, 16.5, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = skin.scarfA;
      ctx2.beginPath();
      ctx2.arc(0, -14, 17, Math.PI, 0);
      ctx2.closePath();
      ctx2.fill();
      ctx2.stroke();
      roundRectPath(ctx2, -16, -18, 39, 6.5, 3.2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = "#ffffff";
      ctx2.beginPath();
      ctx2.arc(3, -23, 6.2, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.strokeStyle = skin.scarfA;
      ctx2.lineWidth = 1.8;
      ctx2.beginPath();
      ctx2.moveTo(-0.5, -20.5);
      ctx2.lineTo(-0.5, -25.5);
      ctx2.lineTo(3, -22);
      ctx2.lineTo(6.5, -25.5);
      ctx2.lineTo(6.5, -20.5);
      ctx2.stroke();
      this.drawSimpleEyes(ctx2, -4, 9, -11, skin.eyeColor, state.dizzy);
      ctx2.fillStyle = "#4a2b16";
      ctx2.beginPath();
      ctx2.ellipse(-1, -2.5, 7, 3.8, -0.15, 0, Math.PI * 2);
      ctx2.ellipse(9, -2.5, 7, 3.8, 0.15, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.fillStyle = skin.muzzleFill;
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 1.3;
      ctx2.beginPath();
      ctx2.ellipse(6, -6.5, 5.5, 4.4, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      return;
    }
    if (skin.earStyle === "jerry") {
      const kick2 = Math.sin(time * 12) * 2;
      ctx2.strokeStyle = skin.bodyDark;
      ctx2.lineWidth = 3;
      ctx2.lineCap = "round";
      ctx2.beginPath();
      ctx2.moveTo(-16, 14);
      ctx2.quadraticCurveTo(-30, 8, -26, -6);
      ctx2.stroke();
      for (const dir of [-1, 1]) {
        ctx2.fillStyle = skin.bodyFill;
        ctx2.strokeStyle = skin.outlineColor;
        ctx2.lineWidth = 1.6;
        ctx2.beginPath();
        ctx2.arc(dir * 17, -21, 12.5, 0, Math.PI * 2);
        ctx2.fill();
        ctx2.stroke();
        ctx2.fillStyle = skin.earInner;
        ctx2.beginPath();
        ctx2.arc(dir * 17, -21, 7.8, 0, Math.PI * 2);
        ctx2.fill();
      }
      ctx2.fillStyle = skin.bodyDark;
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 1.4;
      ctx2.beginPath();
      ctx2.ellipse(-9, 22 + kick2, 7, 4.5, -0.2, 0, Math.PI * 2);
      ctx2.ellipse(9, 22 - kick2, 7, 4.5, 0.2, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = skin.bodyFill;
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 1.8;
      ctx2.beginPath();
      ctx2.ellipse(0, 1, 20, 22, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = skin.bellyFill;
      ctx2.beginPath();
      ctx2.ellipse(2, 10, 12, 11, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.fillStyle = skin.muzzleFill;
      ctx2.beginPath();
      ctx2.ellipse(3, -5, 11, 7, 0, 0, Math.PI * 2);
      ctx2.fill();
      this.drawSimpleEyes(ctx2, -4, 10, -11, skin.eyeColor, state.dizzy);
      ctx2.fillStyle = "#2d1e17";
      ctx2.beginPath();
      ctx2.ellipse(6, -7, 3.2, 2.2, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 1.2;
      for (const wy of [-5, -2]) {
        ctx2.beginPath();
        ctx2.moveTo(-6, wy);
        ctx2.lineTo(-18, wy - 1);
        ctx2.moveTo(14, wy);
        ctx2.lineTo(25, wy - 1);
        ctx2.stroke();
      }
      return;
    }
    if (skin.earStyle === "tom") {
      const kick2 = Math.sin(time * 12) * 2;
      ctx2.strokeStyle = skin.bodyFill;
      ctx2.lineWidth = 6;
      ctx2.lineCap = "round";
      ctx2.beginPath();
      ctx2.moveTo(-16, 13);
      ctx2.quadraticCurveTo(-31, 6, -27, -10);
      ctx2.stroke();
      ctx2.fillStyle = "#ffffff";
      ctx2.beginPath();
      ctx2.arc(-27, -10, 3.8, 0, Math.PI * 2);
      ctx2.fill();
      for (const dir of [-1, 1]) {
        ctx2.fillStyle = skin.bodyFill;
        ctx2.strokeStyle = skin.outlineColor;
        ctx2.lineWidth = 1.6;
        ctx2.beginPath();
        ctx2.moveTo(dir * 7, -17);
        ctx2.lineTo(dir * 20, -34);
        ctx2.lineTo(dir * 21, -11);
        ctx2.closePath();
        ctx2.fill();
        ctx2.stroke();
        ctx2.fillStyle = skin.earInner;
        ctx2.beginPath();
        ctx2.moveTo(dir * 11, -17);
        ctx2.lineTo(dir * 18, -28);
        ctx2.lineTo(dir * 18, -13);
        ctx2.closePath();
        ctx2.fill();
      }
      ctx2.fillStyle = "#ffffff";
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 1.4;
      ctx2.beginPath();
      ctx2.ellipse(-9, 22 + kick2, 7.5, 4.8, -0.15, 0, Math.PI * 2);
      ctx2.ellipse(9, 22 - kick2, 7.5, 4.8, 0.15, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      const armOff = state.armUp ? -10 : 0;
      ctx2.beginPath();
      ctx2.arc(-21, 5 + armOff, 6, 0, Math.PI * 2);
      ctx2.arc(21, 5 + armOff, 6, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = skin.bodyFill;
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 1.8;
      ctx2.beginPath();
      ctx2.ellipse(0, 1, 21, 23, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = skin.bellyFill;
      ctx2.beginPath();
      ctx2.ellipse(2, 11, 13, 11, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.beginPath();
      ctx2.ellipse(3, -5, 14, 8, 0, 0, Math.PI * 2);
      ctx2.fill();
      if (state.dizzy) {
        this.drawSimpleEyes(ctx2, -4, 10, -11, skin.eyeColor, true);
      } else {
        for (const ex of [-4, 10]) {
          ctx2.fillStyle = "#f2e06b";
          ctx2.strokeStyle = "#3f4e61";
          ctx2.lineWidth = 1.2;
          ctx2.beginPath();
          ctx2.ellipse(ex, -11, 4.6, 5.2, 0, 0, Math.PI * 2);
          ctx2.fill();
          ctx2.stroke();
          ctx2.fillStyle = "#1b3d2b";
          ctx2.beginPath();
          ctx2.ellipse(ex + 0.8, -11, 2.2, 3.4, 0, 0, Math.PI * 2);
          ctx2.fill();
        }
      }
      ctx2.fillStyle = "#df8d96";
      ctx2.beginPath();
      ctx2.ellipse(5, -6, 3.4, 2.4, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 1.2;
      for (const wy of [-4, -1]) {
        ctx2.beginPath();
        ctx2.moveTo(-7, wy);
        ctx2.lineTo(-19, wy - 1);
        ctx2.moveTo(15, wy);
        ctx2.lineTo(26, wy - 1);
        ctx2.stroke();
      }
      return;
    }
    if (skin.earStyle === "squirtle") {
      const kick2 = Math.sin(time * 12) * 2;
      ctx2.fillStyle = skin.earInner;
      ctx2.strokeStyle = "#5c381f";
      ctx2.lineWidth = 1.6;
      ctx2.beginPath();
      ctx2.ellipse(-6, 5, 22, 20, -0.15, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = skin.bodyFill;
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.beginPath();
      ctx2.arc(-25, 11, 7, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = skin.bodyDark;
      ctx2.beginPath();
      ctx2.ellipse(-9, 22 + kick2, 6.8, 4.8, -0.2, 0, Math.PI * 2);
      ctx2.ellipse(9, 22 - kick2, 6.8, 4.8, 0.2, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      const armOff = state.armUp ? -10 : 0;
      ctx2.fillStyle = skin.bodyFill;
      ctx2.beginPath();
      ctx2.ellipse(21, 5 + armOff, 6.5, 4.6, -0.5, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.fillStyle = skin.bellyFill;
      ctx2.strokeStyle = "#b08f54";
      ctx2.lineWidth = 1.4;
      ctx2.beginPath();
      ctx2.ellipse(4, 9, 15, 14, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      ctx2.beginPath();
      ctx2.moveTo(-8, 9);
      ctx2.lineTo(16, 9);
      ctx2.moveTo(4, -4);
      ctx2.lineTo(4, 22);
      ctx2.stroke();
      ctx2.fillStyle = skin.bodyFill;
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 1.8;
      ctx2.beginPath();
      ctx2.arc(2, -10, 17, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.stroke();
      this.drawSimpleEyes(ctx2, -3, 11, -11, skin.eyeColor, state.dizzy);
      ctx2.fillStyle = skin.blushColor;
      ctx2.beginPath();
      ctx2.ellipse(-9, -4, 3.8, 2.2, 0, 0, Math.PI * 2);
      ctx2.ellipse(15, -4, 3.8, 2.2, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 1.5;
      ctx2.beginPath();
      ctx2.arc(4, -5, 5.2, 0.12, Math.PI - 0.12);
      ctx2.stroke();
      return;
    }
    const wave = Math.sin(state.scarfWave) * 5;
    ctx2.save();
    ctx2.translate(-14, 8);
    ctx2.rotate(0.28 + wave * 0.03);
    ctx2.fillStyle = skin.scarfA;
    roundRectPath(ctx2, -20, -4, 22, 9, 4);
    ctx2.fill();
    ctx2.fillStyle = skin.scarfB;
    ctx2.fillRect(-15, -4, 4, 9);
    ctx2.fillRect(-7, -4, 4, 9);
    ctx2.strokeStyle = skin.scarfA;
    ctx2.lineWidth = 2;
    ctx2.beginPath();
    ctx2.moveTo(-20, -2);
    ctx2.lineTo(-25, -4);
    ctx2.moveTo(-20, 1);
    ctx2.lineTo(-26, 1);
    ctx2.moveTo(-20, 4);
    ctx2.lineTo(-25, 6);
    ctx2.stroke();
    ctx2.restore();
    const kick = Math.sin(time * 12) * 2;
    ctx2.fillStyle = skin.bodyDark;
    ctx2.strokeStyle = skin.outlineColor;
    ctx2.lineWidth = 1.4;
    ctx2.beginPath();
    ctx2.ellipse(-10, 22 + kick, 7, 5, -0.2, 0, Math.PI * 2);
    ctx2.ellipse(10, 22 - kick, 7, 5, 0.2, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.stroke();
    const armOffset = state.armUp ? -12 : -2;
    ctx2.fillStyle = skin.bodyFill;
    ctx2.beginPath();
    ctx2.ellipse(-22, 4 + armOffset, 7, 5, 0.65, 0, Math.PI * 2);
    ctx2.ellipse(22, 4 + armOffset, 7, 5, -0.65, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.stroke();
    if (skin.earStyle === "bear") {
      for (const dir of [-1, 1]) {
        ctx2.fillStyle = skin.bodyFill;
        ctx2.strokeStyle = skin.outlineColor;
        ctx2.lineWidth = 1.6;
        ctx2.beginPath();
        ctx2.arc(dir * 16, -21, 9, 0, Math.PI * 2);
        ctx2.fill();
        ctx2.stroke();
        ctx2.fillStyle = skin.earInner;
        ctx2.beginPath();
        ctx2.arc(dir * 16, -21, 5, 0, Math.PI * 2);
        ctx2.fill();
      }
    } else if (skin.earStyle === "fox") {
      for (const dir of [-1, 1]) {
        ctx2.fillStyle = skin.bodyFill;
        ctx2.strokeStyle = skin.outlineColor;
        ctx2.lineWidth = 1.6;
        ctx2.beginPath();
        ctx2.moveTo(dir * 6, -18);
        ctx2.lineTo(dir * 22, -36);
        ctx2.lineTo(dir * 23, -12);
        ctx2.closePath();
        ctx2.fill();
        ctx2.stroke();
        ctx2.fillStyle = skin.earInner;
        ctx2.beginPath();
        ctx2.moveTo(dir * 11, -18);
        ctx2.lineTo(dir * 19, -29);
        ctx2.lineTo(dir * 20, -14);
        ctx2.closePath();
        ctx2.fill();
      }
    } else if (skin.earStyle === "bunny") {
      const wiggle = Math.sin(time * 7) * 0.08;
      for (const dir of [-1, 1]) {
        ctx2.save();
        ctx2.translate(dir * 10, -21);
        ctx2.rotate(dir * (0.18 + wiggle));
        ctx2.fillStyle = skin.bodyFill;
        ctx2.strokeStyle = skin.outlineColor;
        ctx2.lineWidth = 1.6;
        ctx2.beginPath();
        ctx2.ellipse(0, -15, 6.2, 16, 0, 0, Math.PI * 2);
        ctx2.fill();
        ctx2.stroke();
        ctx2.fillStyle = skin.earInner;
        ctx2.beginPath();
        ctx2.ellipse(0, -14, 3.2, 11, 0, 0, Math.PI * 2);
        ctx2.fill();
        ctx2.restore();
      }
    } else if (skin.earStyle === "frog") {
      for (const dir of [-1, 1]) {
        ctx2.fillStyle = skin.bodyFill;
        ctx2.strokeStyle = skin.outlineColor;
        ctx2.lineWidth = 1.6;
        ctx2.beginPath();
        ctx2.arc(dir * 12, -21, 9.5, 0, Math.PI * 2);
        ctx2.fill();
        ctx2.stroke();
      }
    } else {
      ctx2.fillStyle = skin.bodyDark;
      ctx2.beginPath();
      ctx2.moveTo(-4, -24);
      ctx2.lineTo(0, -33);
      ctx2.lineTo(5, -24);
      ctx2.closePath();
      ctx2.fill();
    }
    ctx2.fillStyle = skin.bodyFill;
    ctx2.strokeStyle = skin.outlineColor;
    ctx2.lineWidth = 1.8;
    ctx2.beginPath();
    ctx2.ellipse(0, 1, 22, 24, 0, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.stroke();
    ctx2.fillStyle = skin.bellyFill;
    ctx2.beginPath();
    ctx2.ellipse(2, 10, 13, 12, 0, 0, Math.PI * 2);
    ctx2.fill();
    if (skin.earStyle === "frog") {
      ctx2.strokeStyle = "rgba(255, 255, 255, 0.35)";
      ctx2.lineWidth = 1.4;
      ctx2.beginPath();
      ctx2.moveTo(-18, -4);
      ctx2.lineTo(0, 4);
      ctx2.lineTo(18, -4);
      ctx2.stroke();
    } else {
      ctx2.save();
      ctx2.strokeStyle = skin.stitchColor;
      ctx2.lineWidth = 1.3;
      ctx2.setLineDash([3.5, 3]);
      ctx2.beginPath();
      ctx2.ellipse(0, 1, 18.5, 20.5, 0, 0, Math.PI * 2);
      ctx2.stroke();
      ctx2.restore();
    }
    ctx2.fillStyle = skin.scarfA;
    roundRectPath(ctx2, -19, 3, 38, 7, 3.5);
    ctx2.fill();
    ctx2.fillStyle = skin.scarfB;
    ctx2.fillRect(-10, 3, 4.5, 7);
    ctx2.fillRect(0, 3, 4.5, 7);
    ctx2.fillRect(10, 3, 4.5, 7);
    if (skin.earStyle === "penguin") {
      ctx2.fillStyle = skin.muzzleFill;
      ctx2.strokeStyle = "#c88322";
      ctx2.lineWidth = 1.2;
      ctx2.beginPath();
      ctx2.moveTo(-4, -5);
      ctx2.lineTo(10, -2);
      ctx2.lineTo(-4, 2);
      ctx2.closePath();
      ctx2.fill();
      ctx2.stroke();
    } else if (skin.earStyle === "frog") {
      ctx2.strokeStyle = skin.outlineColor;
      ctx2.lineWidth = 1.8;
      ctx2.beginPath();
      ctx2.arc(3, -4, 7.5, 0.15, Math.PI - 0.15);
      ctx2.stroke();
    } else {
      ctx2.fillStyle = skin.muzzleFill;
      ctx2.beginPath();
      ctx2.ellipse(4, -5, 10, 7.5, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.fillStyle = skin.earStyle === "bunny" ? "#e59aa5" : "#2d1e17";
      ctx2.beginPath();
      ctx2.ellipse(6, -7, 3.2, 2.3, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.strokeStyle = "#2d1e17";
      ctx2.lineWidth = 1.4;
      ctx2.beginPath();
      ctx2.arc(3.5, -3.5, 2.6, 0, Math.PI);
      ctx2.arc(8.5, -3.5, 2.6, 0, Math.PI);
      ctx2.stroke();
    }
    ctx2.fillStyle = skin.blushColor;
    ctx2.beginPath();
    ctx2.ellipse(-9, -4, 4, 2.5, 0, 0, Math.PI * 2);
    ctx2.ellipse(15, -4, 4, 2.5, 0, 0, Math.PI * 2);
    ctx2.fill();
    const eyeY = skin.earStyle === "frog" ? -20 : -11;
    const eyePositions = skin.earStyle === "frog" ? [-12, 12] : [-5, 11];
    if (state.dizzy) {
      ctx2.strokeStyle = skin.eyeColor;
      ctx2.lineWidth = 2.2;
      for (const ex of eyePositions) {
        ctx2.beginPath();
        ctx2.moveTo(ex - 3.5, eyeY - 3.5);
        ctx2.lineTo(ex + 3.5, eyeY + 3.5);
        ctx2.moveTo(ex + 3.5, eyeY - 3.5);
        ctx2.lineTo(ex - 3.5, eyeY + 3.5);
        ctx2.stroke();
      }
    } else {
      for (const ex of eyePositions) {
        if (skin.earStyle === "frog") {
          ctx2.fillStyle = "#ffffff";
          ctx2.beginPath();
          ctx2.arc(ex, eyeY, 6, 0, Math.PI * 2);
          ctx2.fill();
        }
        ctx2.fillStyle = skin.eyeColor;
        ctx2.beginPath();
        ctx2.arc(ex, eyeY, skin.earStyle === "frog" ? 3.4 : 3.7, 0, Math.PI * 2);
        ctx2.fill();
        ctx2.fillStyle = "#ffffff";
        ctx2.beginPath();
        ctx2.arc(ex - 1.1, eyeY - 1.3, 1.3, 0, Math.PI * 2);
        ctx2.fill();
      }
    }
  }
  drawSimpleEyes(ctx2, leftX, rightX, eyeY, eyeColor, dizzy) {
    if (dizzy) {
      ctx2.strokeStyle = eyeColor;
      ctx2.lineWidth = 2.2;
      for (const ex of [leftX, rightX]) {
        ctx2.beginPath();
        ctx2.moveTo(ex - 3.2, eyeY - 3.2);
        ctx2.lineTo(ex + 3.2, eyeY + 3.2);
        ctx2.moveTo(ex + 3.2, eyeY - 3.2);
        ctx2.lineTo(ex - 3.2, eyeY + 3.2);
        ctx2.stroke();
      }
      return;
    }
    for (const ex of [leftX, rightX]) {
      ctx2.fillStyle = eyeColor;
      ctx2.beginPath();
      ctx2.arc(ex, eyeY, 3.6, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.fillStyle = "#ffffff";
      ctx2.beginPath();
      ctx2.arc(ex - 1.1, eyeY - 1.2, 1.3, 0, Math.PI * 2);
      ctx2.fill();
    }
  }
  /** 绘制简洁可爱的喇叭图标（用于左上角小静音开关） */
  drawSpeakerIcon(ctx2, cx, cy, enabled, color) {
    ctx2.save();
    ctx2.translate(cx, cy);
    ctx2.fillStyle = color;
    ctx2.strokeStyle = color;
    ctx2.lineWidth = 1.8;
    ctx2.lineCap = "round";
    ctx2.beginPath();
    ctx2.moveTo(-7, -3);
    ctx2.lineTo(-3, -3);
    ctx2.lineTo(2, -7);
    ctx2.lineTo(2, 7);
    ctx2.lineTo(-3, 3);
    ctx2.lineTo(-7, 3);
    ctx2.closePath();
    ctx2.fill();
    if (enabled) {
      ctx2.beginPath();
      ctx2.arc(2.5, 0, 4.5, -0.7, 0.7);
      ctx2.stroke();
      ctx2.beginPath();
      ctx2.arc(2.5, 0, 7.6, -0.65, 0.65);
      ctx2.stroke();
    } else {
      ctx2.beginPath();
      ctx2.moveTo(5, -3.5);
      ctx2.lineTo(10, 3.5);
      ctx2.moveTo(10, -3.5);
      ctx2.lineTo(5, 3.5);
      ctx2.stroke();
    }
    ctx2.restore();
  }
  drawParticles(ctx2, game) {
    for (let i = 0; i < game.particles.length; i++) {
      const pt = game.particles[i];
      const alpha = 1 - pt.life / pt.maxLife;
      ctx2.save();
      ctx2.globalAlpha = alpha;
      ctx2.translate(pt.x, pt.y);
      ctx2.rotate(pt.rot);
      if (pt.kind === "puff") {
        ctx2.fillStyle = pt.color;
        ctx2.beginPath();
        ctx2.arc(0, 0, pt.size * (0.8 + (1 - alpha) * 0.4), 0, Math.PI * 2);
        ctx2.fill();
      } else if (pt.kind === "star") {
        this.drawPaperStar(ctx2, 0, 0, pt.size, 0, pt.color, "rgba(0,0,0,0)");
      } else {
        ctx2.strokeStyle = pt.color;
        ctx2.lineWidth = 3;
        ctx2.lineCap = "round";
        ctx2.beginPath();
        ctx2.moveTo(-pt.size * 0.6, 0);
        ctx2.quadraticCurveTo(0, -4, pt.size * 0.6, 0);
        ctx2.stroke();
      }
      ctx2.restore();
    }
  }
  drawFloats(ctx2, game, fontFamily) {
    ctx2.textAlign = "center";
    ctx2.textBaseline = "middle";
    for (let i = 0; i < game.floats.length; i++) {
      const fl = game.floats[i];
      const alpha = Math.max(0, 1 - fl.life / fl.maxLife);
      ctx2.save();
      ctx2.globalAlpha = alpha;
      ctx2.font = `800 ${Math.round(18 * fl.scale)}px ${fontFamily}`;
      ctx2.lineWidth = 4;
      ctx2.strokeStyle = "rgba(72, 48, 28, 0.55)";
      ctx2.strokeText(fl.text, fl.x, fl.y);
      ctx2.fillStyle = fl.color;
      ctx2.fillText(fl.text, fl.x, fl.y);
      ctx2.restore();
    }
  }
  drawHud(ctx2, game, theme, vp, stageName) {
    const topY = Math.max(vp.visibleTop + 14, vp.safeTop + 12);
    this.drawStitchedTag(ctx2, 34, topY, 92, 42, theme);
    this.drawPaperStar(ctx2, 56, topY + 21, 9, -0.1, theme.starColor, "rgba(0,0,0,0)", theme.starEdge);
    ctx2.fillStyle = theme.tagText;
    ctx2.font = `800 18px ${vp.fontFamily}`;
    ctx2.textAlign = "left";
    ctx2.textBaseline = "middle";
    ctx2.fillText(String(game.starsRun), 72, topY + 22);
    const scoreW = 132;
    const scoreX = WORLD_W - scoreW - 16;
    this.drawStitchedTag(ctx2, scoreX, topY, scoreW, 46, theme, true);
    ctx2.fillStyle = theme.tagText;
    ctx2.font = `800 26px ${vp.fontFamily}`;
    ctx2.textAlign = "center";
    ctx2.textBaseline = "middle";
    ctx2.fillText(formatScore(game.score), scoreX + scoreW * 0.5, topY + 24);
    let barY = topY + 54;
    if (game.mode === "playing" && stageName) {
      ctx2.save();
      ctx2.fillStyle = "rgba(255, 249, 238, 0.85)";
      roundRectPath(ctx2, scoreX + 34, barY, scoreW - 34, 18, 9);
      ctx2.fill();
      ctx2.fillStyle = theme.tagSubText;
      ctx2.font = `700 10px ${vp.fontFamily}`;
      ctx2.textAlign = "center";
      ctx2.fillText(stageName, scoreX + 34 + (scoreW - 34) * 0.5, barY + 9.5);
      ctx2.restore();
      barY += 22;
    }
    if (game.player.planeTimer > 0) {
      this.drawMiniBar(ctx2, scoreX, barY, scoreW, game.player.planeTimer / 2.6, "#f6f2e8", "#e27456", "纸飞机", vp.fontFamily);
      barY += 22;
    }
    if (game.player.magnetTimer > 0) {
      this.drawMiniBar(ctx2, scoreX, barY, scoreW, game.player.magnetTimer / 8, "#d8f3ee", "#5ba395", "磁铁中", vp.fontFamily);
    }
  }
  drawMiniBar(ctx2, x, y, w, ratio, bg, fill, label, fontFamily) {
    const h = 16;
    ctx2.fillStyle = bg;
    roundRectPath(ctx2, x, y, w, h, 8);
    ctx2.fill();
    ctx2.fillStyle = fill;
    roundRectPath(ctx2, x + 2, y + 2, Math.max(8, (w - 4) * Math.max(0, Math.min(1, ratio))), h - 4, 6);
    ctx2.fill();
    ctx2.fillStyle = "#3d2d1d";
    ctx2.font = `700 10px ${fontFamily}`;
    ctx2.textAlign = "center";
    ctx2.textBaseline = "middle";
    ctx2.fillText(label, x + w * 0.5, y + h * 0.5 + 0.5);
  }
  drawStitchedTag(ctx2, x, y, w, h, theme, withPin = false) {
    ctx2.fillStyle = theme.shadowColor;
    roundRectPath(ctx2, x + 2, y + 4, w, h, 10);
    ctx2.fill();
    ctx2.fillStyle = theme.tagBg;
    ctx2.strokeStyle = theme.tagBorder;
    ctx2.lineWidth = 1.6;
    roundRectPath(ctx2, x, y, w, h, 10);
    ctx2.fill();
    ctx2.stroke();
    ctx2.save();
    ctx2.strokeStyle = theme.tagStitch;
    ctx2.lineWidth = 1.4;
    ctx2.setLineDash([4.5, 3.5]);
    roundRectPath(ctx2, x + 5, y + 5, w - 10, h - 10, 7);
    ctx2.stroke();
    ctx2.restore();
    if (withPin) {
      ctx2.fillStyle = theme.pinColor;
      ctx2.beginPath();
      ctx2.arc(x + w - 14, y + 10, 3.8, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.fillStyle = "rgba(255,255,255,0.6)";
      ctx2.beginPath();
      ctx2.arc(x + w - 15, y + 9, 1.3, 0, Math.PI * 2);
      ctx2.fill();
    }
  }
  drawFeltButton(ctx2, x, y, w, h, label, bg, shadowColor, textColor, fontFamily, fontSize = 18, pressed = false) {
    const dy2 = pressed ? 3 : 0;
    const r = Math.min(h * 0.5, 22);
    ctx2.fillStyle = shadowColor;
    roundRectPath(ctx2, x, y + 4, w, h, r);
    ctx2.fill();
    ctx2.fillStyle = bg;
    roundRectPath(ctx2, x, y + dy2, w, h, r);
    ctx2.fill();
    ctx2.fillStyle = "rgba(255, 255, 255, 0.22)";
    roundRectPath(ctx2, x + 8, y + dy2 + 4, w - 16, Math.max(6, h * 0.24), 6);
    ctx2.fill();
    ctx2.save();
    ctx2.strokeStyle = "rgba(255, 248, 232, 0.65)";
    ctx2.lineWidth = 1.4;
    ctx2.setLineDash([4.5, 3.5]);
    roundRectPath(ctx2, x + 5, y + dy2 + 5, w - 10, h - 10, Math.max(4, r - 4));
    ctx2.stroke();
    ctx2.restore();
    ctx2.fillStyle = textColor;
    ctx2.font = `800 ${fontSize}px ${fontFamily}`;
    ctx2.textAlign = "center";
    ctx2.textBaseline = "middle";
    ctx2.fillText(label, x + w * 0.5, y + dy2 + h * 0.5 + 1);
  }
}
const W = 720;
const H = 1560;
const MIN_HIT = 88;
const DESIGN_BOUNDS = { left: 0, top: 0, right: W, bottom: H };
const ready = dy.deferFeedReady();
const canvas = document.createElement("canvas");
document.body.appendChild(canvas);
const view = { dpr: 0, scale: 1, ox: 0, oy: 0 };
function applyCanvasSize() {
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
const ctxRaw = canvas.getContext("2d");
if (!ctxRaw) throw new Error("Canvas 2D context unavailable");
const ctx = ctxRaw;
let snapshot = null;
let lastSnapshot = void 0;
let wanted = "feed";
let regions = null;
let box = null;
let font = "sans-serif";
function toDesign(x, y) {
  return { x: (x * view.dpr - view.ox) / view.scale, y: (y * view.dpr - view.oy) / view.scale };
}
function pointerToDesign(e) {
  const uv = pointerToCanvasUV(e, canvas);
  if (!uv) return null;
  return { x: (uv.x * canvas.width - view.ox) / view.scale, y: (uv.y * canvas.height - view.oy) / view.scale };
}
function designRect(rect) {
  const a = toDesign(rect.left, rect.top);
  const b = toDesign(rect.right, rect.bottom);
  return { left: a.x, top: a.y, right: b.x, bottom: b.y };
}
function viewportDesignRect() {
  return {
    left: -view.ox / view.scale,
    top: -view.oy / view.scale,
    right: (canvas.width - view.ox) / view.scale,
    bottom: (canvas.height - view.oy) / view.scale
  };
}
function safeOpts() {
  return { transformRect: designRect, fallbackBounds: DESIGN_BOUNDS };
}
function computeRegions(scene = wanted) {
  return resolveSafeRegions(viewportDesignRect(), snapshot, scene, safeOpts());
}
function layoutBox(resolved = regions, scene = wanted) {
  return safeBox(resolved || computeRegions(scene), snapshot, scene, {
    ...safeOpts(),
    minWidth: MIN_HIT * 2,
    minHeight: MIN_HIT * 3
  });
}
const sound = new SoundEngine();
const renderer = new FeltRenderer();
const previewGame = new GameEngine({
  onSound: (k) => sound.play(k),
  onVibrate: (kind) => platform.vibrate(kind)
});
previewGame.autoPilot = true;
const playGame = new GameEngine({
  onSound: (k) => sound.play(k),
  onVibrate: (kind) => platform.vibrate(kind),
  onScore: (score) => {
    store.recordBest(score);
  }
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
  recordBest(score) {
    highScore.record(Math.floor(score));
    playGame.mergeExternalBest(score);
  }
};
const app = {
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
      reason: r.reason
    };
  },
  isPointInteractive(point, options) {
    return isPointInteractive(point, regions || computeRegions(wanted), snapshot, wanted, options);
  },
  applyDesignTransform(target) {
    target.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  },
  invalidate,
  vibrate(kind = "light") {
    platform.vibrate(kind);
  }
};
function loadDetailModule() {
  return __vitePreload(() => import("./scenes/detail.js"), true ? [] : void 0);
}
const loaded = { feed: createScene };
let active = null;
let activeName = "";
let switching = false;
let loadFailed = false;
let readyCalled = false;
let detailPreloaded = false;
let paused = true;
let last = 0;
let frameId = null;
let enteringDetail = false;
function prefetchDetailIfFeed() {
  if (detailPreloaded || paused || activeName !== "feed" || wanted !== "feed") return;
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
    ctx.fillStyle = "#9fcce0";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (wanted === "detail" && activeName !== wanted && box) {
    app.applyDesignTransform(ctx);
    ctx.fillStyle = "#efe5cf";
    ctx.fillRect(box.left, box.bottom - MIN_HIT, box.right - box.left, MIN_HIT);
    ctx.fillStyle = "#3d2d1d";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 30px ${font}`;
    ctx.fillText(
      loadFailed ? "加载失败，点此重试" : "正在进入工坊…",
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
    void platform.preloadStorageKeys([BEST_SCORE_KEY, TOTAL_STARS_KEY, THEME_STORAGE_KEY, CHAR_STORAGE_KEY, "felt_jump_sound"]).then(() => {
      playGame.syncBestFromStorage();
      skinManager.syncFromStorage();
      sound.syncFromStorage();
      invalidate();
    });
    prefetchDetailIfFeed();
    void loadFont();
    assetLoader.onLoad(() => invalidate());
    assetLoader.preloadAll([
      ...skinManager.getCharacters().map((c) => c.spritePath || "").filter(Boolean),
      ...skinManager.getThemes().map((t) => t.bgImagePath || "").filter(Boolean)
    ]);
  }, 0);
}
function switchScene(name) {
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
    activeName = "";
    render();
  }
  switching = true;
  loadDetailModule().then((mod) => {
    loaded.detail = mod.createScene;
  }).catch((err) => {
    console.warn("[scene] 详情分包加载失败", err);
    if (wanted === name) {
      loadFailed = true;
      invalidate();
    }
  }).finally(() => {
    switching = false;
    switchScene(wanted);
  });
}
function relayout(sizeChanged) {
  const snapshotChanged = snapshot !== lastSnapshot;
  const nextRegions = computeRegions(wanted);
  const nextBox = layoutBox(nextRegions, wanted);
  const sameBox = nextBox === box || nextBox && box && nextBox.left === box.left && nextBox.top === box.top && nextBox.right === box.right && nextBox.bottom === box.bottom;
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
  if (!safeAreaSub?.supportsChanges && typeof dy.refreshSafeArea === "function") {
    snapshot = dy.refreshSafeArea();
  }
  relayout(sizeChanged);
}
let safeAreaSub = null;
["pointerdown", "pointermove", "pointerup", "pointercancel"].forEach((type) => {
  canvas.addEventListener(type, (e) => {
    const point = pointerToDesign(e);
    if (paused || !point) return;
    if (loadFailed && wanted === "detail" && box && type === "pointerup" && point.x >= box.left && point.x <= box.right && point.y >= box.bottom - MIN_HIT && point.y <= box.bottom) {
      loadFailed = false;
      switchScene(wanted);
      invalidate();
      return;
    }
    if (active && activeName === wanted) {
      const action = active.onPointer(type, point, e);
      if (activeName === "feed" && action === "enter-detail" && !enteringDetail) {
        enteringDetail = true;
        dy.enterDetail().catch((err) => console.warn("[scene] 进入详情失败", err)).finally(() => {
          enteringDetail = false;
        });
      }
      if (type !== "pointermove") invalidate();
    }
  });
});
window.addEventListener("resize", handleResize);
function invalidate() {
  if (paused || frameId !== null) return;
  last = performance.now();
  frameId = requestAnimationFrame(frame);
}
function frame(now) {
  frameId = null;
  if (paused) return;
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1e3));
  last = now;
  const animating = active?.update ? active.update(dt) !== false : false;
  render();
  markReady();
  if (animating && frameId === null) frameId = requestAnimationFrame(frame);
}
async function loadFont() {
  const path = "fonts/FeltJump-Subset.ttf";
  let family = typeof dy.loadFont === "function" ? dy.loadFont(path) : null;
  if (!family && typeof FontFace === "function" && document.fonts) {
    try {
      const face = await new FontFace("FeltJumpFont", `url(${path})`).load();
      document.fonts.add(face);
      family = face.family;
    } catch {
    }
  }
  if (family) {
    font = `${JSON.stringify(family)}, sans-serif`;
    invalidate();
  }
}
if (typeof dy.setPreferredFramesPerSecond === "function") dy.setPreferredFramesPerSecond(60);
safeAreaSub = dy.watchSafeArea((next) => {
  snapshot = next;
  relayout(applyCanvasSize());
});
window.addEventListener("pagehide", (event) => {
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
  if (state.type === "show") void highScore.start();
  switchScene(state.scene === "detail" ? "detail" : "feed");
  if (readyCalled && state.type === "show") window.setTimeout(prefetchDetailIfFeed, 0);
  invalidate();
});
