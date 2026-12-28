var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
import { p as platform, s as skinManager } from "./registry-Dz51O9CC.js";
function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function parseHexByte(hex, idx) {
  const s = hex.charAt(0) === "#" ? hex.slice(1) : hex;
  const val = parseInt(s.slice(idx, idx + 2), 16);
  return Number.isFinite(val) ? val : 0;
}
function lerpColor(hexA, hexB, rawT) {
  const t = clamp(rawT, 0, 1);
  if (t <= 0) return hexA;
  if (t >= 1) return hexB;
  const r = Math.round(lerp(parseHexByte(hexA, 0), parseHexByte(hexB, 0), t));
  const g = Math.round(lerp(parseHexByte(hexA, 2), parseHexByte(hexB, 2), t));
  const b = Math.round(lerp(parseHexByte(hexA, 4), parseHexByte(hexB, 4), t));
  return `rgb(${r}, ${g}, ${b})`;
}
function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
function pointInRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}
function formatScore(n, digits = 5) {
  const s = String(Math.max(0, Math.floor(n)));
  return s.length >= digits ? s : "0".repeat(digits - s.length) + s;
}
const WORLD_W = 420;
const WORLD_H = 910;
const GRAVITY = 2350;
const JUMP_VY = -1020;
const SPRING_VY = -1760;
const HOOK_VY = -1420;
const STOMP_VY = -1180;
const PLANE_VY = -1120;
const PLANE_DURATION = 2.6;
const MAGNET_DURATION = 8;
const MAX_JUMP_H = JUMP_VY * JUMP_VY / (2 * GRAVITY);
const SAFE_STEP_MAX = Math.floor(MAX_JUMP_H * 0.76);
const SAFE_STEP_MIN = 82;
const PLAYER_HALF_W = 24;
const PLAYER_HALF_H = 26;
const BEST_SCORE_KEY = "felt_jump_best_score";
const TOTAL_STARS_KEY = "felt_jump_total_stars";
const MAX_PARTICLES = 90;
const MAX_YARN_BALLS = 10;
class GameEngine {
  constructor(callbacks) {
    __publicField(this, "mode", "ready");
    __publicField(this, "score", 0);
    __publicField(this, "bestScore", 0);
    __publicField(this, "isNewBest", false);
    __publicField(this, "starsRun", 0);
    __publicField(this, "totalStars", 0);
    __publicField(this, "maxHeight", 0);
    __publicField(this, "cameraY", 0);
    /** 真实可见屏幕边界（世界坐标），由入口根据视口实时同步，确保屏外平台立即失效不可踩踏 */
    __publicField(this, "visibleTop", 0);
    __publicField(this, "visibleBottom", WORLD_H);
    /** 当前所处高度背景阶段索引（0..3） */
    __publicField(this, "altitudeStageIndex", 0);
    __publicField(this, "time", 0);
    __publicField(this, "shakeTimer", 0);
    __publicField(this, "shakeAmp", 0);
    __publicField(this, "autoPilot", false);
    /** 横向控制输入：-1..1（键盘/按钮） */
    __publicField(this, "moveAxis", 0);
    /** 目标跟随横坐标（触屏/鼠标拖动时使用，null 表示不激活） */
    __publicField(this, "dragTargetX", null);
    /** 回调 */
    __publicField(this, "callbacks", {});
    __publicField(this, "player");
    __publicField(this, "platforms", []);
    __publicField(this, "hooks", []);
    __publicField(this, "pickups", []);
    __publicField(this, "enemies", []);
    __publicField(this, "yarnBalls", []);
    __publicField(this, "particles", []);
    __publicField(this, "floats", []);
    __publicField(this, "bgClouds", []);
    __publicField(this, "bgStars", []);
    __publicField(this, "nextId", 1);
    __publicField(this, "topSolidY", 0);
    __publicField(this, "topAnyY", 0);
    __publicField(this, "topBgY", 0);
    __publicField(this, "lastShootAt", -1);
    __publicField(this, "overDelay", 0);
    if (callbacks) this.callbacks = callbacks;
    this.player = this.createPlayer();
    this.syncBestFromStorage();
    this.resetWorld("ready");
  }
  createPlayer() {
    return {
      x: WORLD_W * 0.5,
      y: WORLD_H * 0.68,
      vx: 0,
      vy: 0,
      facing: 1,
      squashX: 1,
      squashY: 1,
      flipAngle: 0,
      flipTimer: 0,
      planeTimer: 0,
      magnetTimer: 0,
      hookTargetId: null,
      hookTimer: 0,
      hookX: 0,
      hookY: 0,
      dizzy: false,
      scarfWave: 0,
      shootAnim: 0
    };
  }
  syncBestFromStorage() {
    const rawBest = platform.storageGet(BEST_SCORE_KEY);
    if (rawBest) {
      const parsed = parseInt(rawBest, 10);
      if (Number.isFinite(parsed) && parsed > this.bestScore) {
        this.bestScore = parsed;
      }
    }
    const rawStars = platform.storageGet(TOTAL_STARS_KEY);
    if (rawStars) {
      const parsed = parseInt(rawStars, 10);
      if (Number.isFinite(parsed) && parsed > this.totalStars) {
        this.totalStars = parsed;
      }
    }
  }
  /** 供外部（如抖音云存档）合并最高分 */
  mergeExternalBest(best) {
    if (Number.isFinite(best) && best > this.bestScore) {
      this.bestScore = Math.floor(best);
      platform.storageSet(BEST_SCORE_KEY, String(this.bestScore));
    }
  }
  /** 同步真实可见视口上下边界（世界坐标） */
  setVisibleBounds(top, bottom) {
    if (Number.isFinite(top) && Number.isFinite(bottom) && bottom - top > 200) {
      this.visibleTop = top;
      this.visibleBottom = bottom;
    }
  }
  resetWorld(nextMode) {
    this.mode = nextMode;
    this.score = 0;
    this.starsRun = 0;
    this.isNewBest = false;
    this.maxHeight = 0;
    this.cameraY = 0;
    this.altitudeStageIndex = 0;
    this.shakeTimer = 0;
    this.shakeAmp = 0;
    this.overDelay = 0;
    this.moveAxis = 0;
    this.dragTargetX = null;
    this.platforms = [];
    this.hooks = [];
    this.pickups = [];
    this.enemies = [];
    this.yarnBalls = [];
    this.particles = [];
    this.floats = [];
    this.bgClouds = [];
    this.bgStars = [];
    this.nextId = 1;
    this.player = this.createPlayer();
    const visibleH = this.visibleBottom - this.visibleTop;
    const basePlatY = this.visibleTop + visibleH * 0.78;
    this.player.x = WORLD_W * 0.5;
    this.player.y = basePlatY - PLAYER_HALF_H - 2;
    this.player.vy = nextMode === "playing" || this.autoPilot ? JUMP_VY : -840;
    this.platforms.push({
      id: this.nextId++,
      x: WORLD_W * 0.5 - 56,
      y: basePlatY,
      w: 112,
      h: 22,
      kind: "stick",
      colorIndex: 0,
      vx: 0,
      bounceOffset: 0,
      hasSpring: false,
      springAnim: 0,
      broken: false,
      breakTimer: 0
    });
    this.platforms.push({
      id: this.nextId++,
      x: 52,
      y: basePlatY - 122,
      w: 98,
      h: 24,
      kind: "button",
      colorIndex: 1,
      vx: 0,
      bounceOffset: 0,
      hasSpring: false,
      springAnim: 0,
      broken: false,
      breakTimer: 0
    });
    this.platforms.push({
      id: this.nextId++,
      x: WORLD_W - 148,
      y: basePlatY - 210,
      w: 100,
      h: 22,
      kind: "stick",
      colorIndex: 2,
      vx: 0,
      bounceOffset: 0,
      hasSpring: true,
      springAnim: 0,
      broken: false,
      breakTimer: 0
    });
    this.pickups.push({
      id: this.nextId++,
      x: WORLD_W * 0.5 + 90,
      y: basePlatY - 155,
      kind: "star",
      phase: 0.4,
      collected: false
    });
    this.hooks.push({
      id: this.nextId++,
      x: WORLD_W * 0.5 - 66,
      y: basePlatY - 350,
      radius: 17,
      colorIndex: 0,
      cooldown: 0,
      pulse: 0,
      used: false
    });
    this.topSolidY = basePlatY - 210;
    this.topAnyY = basePlatY - 210;
    this.topBgY = WORLD_H + 100;
    this.generateBgUpTo(-WORLD_H * 0.6);
    this.generatePlatformsUpTo(-WORLD_H * 0.5);
  }
  startGame() {
    this.autoPilot = false;
    this.resetWorld("playing");
    this.player.vy = JUMP_VY;
    this.player.squashX = 0.84;
    this.player.squashY = 1.2;
    this.spawnPuffs(this.player.x, this.player.y + PLAYER_HALF_H, 7);
    this.callbacks.onSound?.("jump");
    this.callbacks.onVibrate?.("light");
  }
  /** Feed 预览模式：原地欢快跳跃一下并喷出棉絮 */
  feedHopBurst() {
    this.player.vy = Math.min(this.player.vy, -940);
    this.player.squashX = 0.8;
    this.player.squashY = 1.26;
    this.player.flipTimer = 0.45;
    this.spawnPuffs(this.player.x, this.player.y + PLAYER_HALF_H, 10);
    this.spawnStarBurst(this.player.x, this.player.y - 10, 6);
    this.addFloat(this.player.x, this.player.y - 44, "嘭!", "#fff9ef", 1.15);
    this.callbacks.onSound?.("jump");
    this.callbacks.onVibrate?.("light");
  }
  /** 换肤瞬间撒一波庆祝彩线和棉絮 */
  spawnSkinSwitchBurst() {
    this.spawnPuffs(this.player.x, this.player.y, 10);
    this.spawnStarBurst(this.player.x, this.player.y, 10);
    this.callbacks.onSound?.("star");
    this.callbacks.onVibrate?.("light");
  }
  /** 发射彩色毛线球 */
  shootYarnBall() {
    if (this.mode !== "playing") return false;
    if (this.time - this.lastShootAt < 0.19) return false;
    if (this.yarnBalls.length >= MAX_YARN_BALLS) return false;
    this.lastShootAt = this.time;
    const charSkin = skinManager.getCharacter();
    const color = charSkin.yarnColors[Math.floor(Math.random() * charSkin.yarnColors.length)];
    this.yarnBalls.push({
      x: this.player.x,
      y: this.player.y - PLAYER_HALF_H + 4,
      vx: this.player.vx * 0.16,
      vy: -980,
      color,
      rot: 0,
      life: 1.4
    });
    this.player.shootAnim = 0.16;
    this.player.squashX = 0.9;
    this.player.squashY = 1.12;
    this.callbacks.onSound?.("shoot");
    this.callbacks.onVibrate?.("light");
    return true;
  }
  update(rawDt) {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    this.time += dt;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    this.updateParticles(dt);
    this.updateFloats(dt);
    this.updatePlatformsAnim(dt);
    this.updateHooksAnim(dt);
    if (this.mode === "ready" && !this.autoPilot) {
      this.updateReadyBounce(dt);
      return;
    }
    if (this.mode === "over") {
      this.overDelay += dt;
      if (this.player.y - this.cameraY < WORLD_H + 140) {
        this.player.vy += GRAVITY * dt;
        this.player.y += this.player.vy * dt;
        this.player.x += this.player.vx * 0.3 * dt;
        this.player.scarfWave += dt * 10;
      }
      this.recoverSquash(dt);
      return;
    }
    const p = this.player;
    p.scarfWave += dt * (p.planeTimer > 0 ? 18 : 9 + Math.abs(p.vy) * 4e-3);
    if (p.shootAnim > 0) p.shootAnim = Math.max(0, p.shootAnim - dt);
    if (p.magnetTimer > 0) p.magnetTimer = Math.max(0, p.magnetTimer - dt);
    if (p.hookTimer > 0) {
      p.hookTimer = Math.max(0, p.hookTimer - dt);
      if (p.hookTimer <= 0) p.hookTargetId = null;
    }
    if (p.flipTimer > 0) {
      p.flipTimer = Math.max(0, p.flipTimer - dt);
      p.flipAngle += dt * (Math.PI * 2 / 0.45);
      if (p.flipTimer <= 0) p.flipAngle = 0;
    }
    if (this.autoPilot) {
      this.updateAutoPilotInput();
    } else if (this.dragTargetX !== null) {
      const diff = this.dragTargetX - p.x;
      let wrappedDiff = diff;
      if (wrappedDiff > WORLD_W * 0.5) wrappedDiff -= WORLD_W;
      if (wrappedDiff < -WORLD_W * 0.5) wrappedDiff += WORLD_W;
      const desiredVx = clamp(wrappedDiff * 12, -560, 560);
      p.vx = lerp(p.vx, desiredVx, clamp(dt * 18, 0, 1));
    } else {
      const maxVx = 420;
      const targetVx = this.moveAxis * maxVx;
      const accel = this.moveAxis !== 0 ? 15 : 9;
      p.vx = lerp(p.vx, targetVx, clamp(dt * accel, 0, 1));
    }
    if (Math.abs(p.vx) > 22) {
      p.facing = p.vx > 0 ? 1 : -1;
    }
    const prevFootY = p.y + PLAYER_HALF_H;
    if (p.planeTimer > 0) {
      p.planeTimer -= dt;
      p.vy = PLANE_VY;
      if (Math.random() < dt * 28) {
        this.spawnPuffs(p.x, p.y + PLAYER_HALF_H + 6, 1, 0.7);
      }
      if (p.planeTimer <= 0) {
        p.planeTimer = 0;
        p.vy = JUMP_VY * 0.94;
        this.spawnPuffs(p.x, p.y + PLAYER_HALF_H, 6);
      }
    } else {
      p.vy += GRAVITY * dt;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.x < 0) p.x += WORLD_W;
    else if (p.x > WORLD_W) p.x -= WORLD_W;
    const currFootY = p.y + PLAYER_HALF_H;
    const viewBottomWorld = this.cameraY + this.visibleBottom;
    if (p.vy > 0 && p.planeTimer <= 0) {
      for (let i = 0; i < this.platforms.length; i++) {
        const plat = this.platforms[i];
        if (plat.broken) continue;
        const platTop = plat.y;
        if (platTop > viewBottomWorld - 2) continue;
        if (prevFootY <= platTop + 8 && currFootY >= platTop) {
          const hit = this.checkHorizontalOverlap(p.x, PLAYER_HALF_W * 0.78, plat.x, plat.w);
          if (hit) {
            if (plat.kind === "cloud") {
              plat.broken = true;
              plat.breakTimer = 0.32;
              p.y = platTop - PLAYER_HALF_H;
              p.vy = JUMP_VY * 0.98;
              p.squashX = 1.24;
              p.squashY = 0.76;
              this.spawnPuffs(plat.x + plat.w * 0.5, plat.y + plat.h * 0.5, 11);
              if (!this.autoPilot) {
                this.callbacks.onSound?.("cloud");
                this.callbacks.onVibrate?.("light");
              }
            } else if (plat.hasSpring && this.checkHorizontalOverlap(p.x, PLAYER_HALF_W * 0.75, plat.x + plat.w * 0.5 - 24, 48)) {
              p.y = platTop - PLAYER_HALF_H;
              p.vy = SPRING_VY;
              p.squashX = 0.72;
              p.squashY = 1.38;
              p.flipTimer = 0.45;
              plat.bounceOffset = 9;
              plat.springAnim = 0.5;
              this.spawnPuffs(plat.x + plat.w * 0.5, platTop, 10);
              this.spawnStarBurst(plat.x + plat.w * 0.5, platTop - 16, 6);
              if (!this.autoPilot) {
                this.addFloat(p.x, p.y - 36, "弹射!", "#ffe473", 1.15);
                this.triggerShake(0.14, 4);
                this.callbacks.onSound?.("spring");
                this.callbacks.onVibrate?.("medium");
              }
            } else {
              p.y = platTop - PLAYER_HALF_H;
              p.vy = JUMP_VY;
              p.squashX = 1.26;
              p.squashY = 0.74;
              plat.bounceOffset = 7;
              this.spawnPuffs(p.x, platTop, 5, 0.75);
              if (!this.autoPilot) {
                this.callbacks.onSound?.("jump");
                this.callbacks.onVibrate?.("light");
              }
            }
            break;
          }
        }
      }
    }
    if (p.vy > 80 && p.planeTimer <= 0 && !p.dizzy) {
      for (let i = 0; i < this.hooks.length; i++) {
        const hk = this.hooks[i];
        if (hk.cooldown > 0 || hk.y > viewBottomWorld - 8) continue;
        const dx = p.x - hk.x;
        const dy = p.y - hk.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 62 && p.y >= hk.y - 10) {
          hk.cooldown = 1.3;
          hk.used = true;
          hk.pulse = 0.5;
          p.hookTargetId = hk.id;
          p.hookX = hk.x;
          p.hookY = hk.y;
          p.hookTimer = 0.24;
          p.vy = HOOK_VY;
          p.squashX = 0.78;
          p.squashY = 1.3;
          this.spawnThreadBurst(hk.x, hk.y, 7);
          if (!this.autoPilot) {
            this.addFloat(hk.x, hk.y - 30, "拉住啦!", "#fff9ef", 1.1);
            this.triggerShake(0.1, 3);
            this.callbacks.onSound?.("hook");
            this.callbacks.onVibrate?.("medium");
          }
          break;
        }
      }
    }
    for (let i = 0; i < this.pickups.length; i++) {
      const item = this.pickups[i];
      if (item.collected) continue;
      item.phase += dt * 3.4;
      if (item.kind === "star" && p.magnetTimer > 0) {
        const dx = p.x - item.x;
        const dy = p.y - item.y;
        const d2 = Math.hypot(dx, dy);
        if (d2 < 195 && d2 > 1) {
          const pull = 620 * dt;
          item.x += dx / d2 * pull;
          item.y += dy / d2 * pull;
        }
      }
      const d = Math.hypot(p.x - item.x, p.y - item.y);
      if (d < 42) {
        item.collected = true;
        if (item.kind === "star") {
          this.starsRun += 1;
          this.totalStars += 1;
          this.score += 25;
          if (!this.autoPilot) {
            platform.storageSet(TOTAL_STARS_KEY, String(this.totalStars));
            this.addFloat(item.x, item.y - 12, "+25", "#ffe169", 1);
            this.callbacks.onSound?.("star");
            this.callbacks.onVibrate?.("light");
          }
          this.spawnStarBurst(item.x, item.y, 6);
        } else if (item.kind === "plane" && !this.autoPilot) {
          p.planeTimer = PLANE_DURATION;
          p.vy = PLANE_VY;
          p.dizzy = false;
          this.addFloat(p.x, p.y - 36, "纸飞机起飞!", "#fff9ef", 1.2);
          this.spawnPuffs(p.x, p.y, 10);
          this.triggerShake(0.16, 4);
          this.callbacks.onSound?.("plane");
          this.callbacks.onVibrate?.("medium");
        } else if (item.kind === "magnet" && !this.autoPilot) {
          p.magnetTimer = MAGNET_DURATION;
          this.addFloat(p.x, p.y - 36, "吸星磁铁!", "#96e2d8", 1.15);
          this.spawnStarBurst(p.x, p.y, 8);
          this.callbacks.onSound?.("hook");
          this.callbacks.onVibrate?.("medium");
        }
      }
    }
    this.updateYarnBalls(dt);
    this.updateEnemies(dt, prevFootY, currFootY);
    const visibleH = this.visibleBottom - this.visibleTop;
    const targetCamY = p.y - (this.visibleTop + visibleH * 0.44);
    if (targetCamY < this.cameraY) {
      this.cameraY = targetCamY;
      const newH = Math.floor(-this.cameraY);
      if (newH > this.maxHeight) {
        const delta = newH - this.maxHeight;
        this.maxHeight = newH;
        if (!this.autoPilot) {
          this.score += delta;
          this.checkAltitudeStage();
        }
      }
    }
    this.generatePlatformsUpTo(this.cameraY + this.visibleTop - 380);
    this.generateBgUpTo(this.cameraY + this.visibleTop - 400);
    this.cullBelow(this.cameraY + this.visibleBottom + 2);
    if (p.y - PLAYER_HALF_H > this.cameraY + this.visibleBottom + 8) {
      if (this.autoPilot) {
        p.y = this.cameraY + this.visibleBottom - 26;
        p.vy = SPRING_VY * 0.88;
        this.spawnPuffs(p.x, p.y, 8);
      } else {
        this.triggerGameOver();
      }
    }
    this.recoverSquash(dt);
  }
  updateReadyBounce(dt) {
    const p = this.player;
    const basePlat = this.platforms[0];
    if (!basePlat) return;
    p.scarfWave += dt * 7;
    p.vy += GRAVITY * 0.85 * dt;
    p.y += p.vy * dt;
    if (p.y + PLAYER_HALF_H >= basePlat.y && p.vy > 0) {
      p.y = basePlat.y - PLAYER_HALF_H;
      p.vy = -820;
      p.squashX = 1.24;
      p.squashY = 0.76;
      basePlat.bounceOffset = 7;
      this.spawnPuffs(p.x, basePlat.y, 4, 0.72);
    }
    this.recoverSquash(dt);
  }
  updateAutoPilotInput() {
    const p = this.player;
    let bestPlat = null;
    let bestScore = Infinity;
    for (let i = 0; i < this.platforms.length; i++) {
      const plat = this.platforms[i];
      if (plat.broken) continue;
      const dy = plat.y - (p.y + PLAYER_HALF_H);
      if (dy < -10 || dy > 260) continue;
      const cx = plat.x + plat.w * 0.5;
      const distX = Math.abs(cx - p.x);
      const val = dy * 0.9 + distX * 0.65;
      if (val < bestScore) {
        bestScore = val;
        bestPlat = plat;
      }
    }
    if (bestPlat) {
      const tx = bestPlat.x + bestPlat.w * 0.5;
      const diff = tx - p.x;
      p.vx = lerp(p.vx, clamp(diff * 4.5, -240, 240), 0.08);
    }
  }
  updatePlatformsAnim(dt) {
    for (let i = 0; i < this.platforms.length; i++) {
      const plat = this.platforms[i];
      if (plat.bounceOffset > 0) {
        plat.bounceOffset = Math.max(0, plat.bounceOffset - dt * 42);
      }
      if (plat.springAnim > 0) {
        plat.springAnim = Math.max(0, plat.springAnim - dt);
      }
      if (plat.broken && plat.breakTimer > 0) {
        plat.breakTimer = Math.max(0, plat.breakTimer - dt);
      }
      if (plat.vx !== 0 && !plat.broken) {
        plat.x += plat.vx * dt;
        const pad = 34;
        if (plat.x < pad) {
          plat.x = pad;
          plat.vx = Math.abs(plat.vx);
        } else if (plat.x + plat.w > WORLD_W - 18) {
          plat.x = WORLD_W - 18 - plat.w;
          plat.vx = -Math.abs(plat.vx);
        }
      }
    }
  }
  updateHooksAnim(dt) {
    for (let i = 0; i < this.hooks.length; i++) {
      const hk = this.hooks[i];
      if (hk.cooldown > 0) hk.cooldown = Math.max(0, hk.cooldown - dt);
      if (hk.pulse > 0) hk.pulse = Math.max(0, hk.pulse - dt);
    }
  }
  updateYarnBalls(dt) {
    for (let i = this.yarnBalls.length - 1; i >= 0; i--) {
      const b = this.yarnBalls[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += dt * 12;
      b.life -= dt;
      if (b.x < -16 || b.x > WORLD_W + 16 || b.life <= 0) {
        this.yarnBalls.splice(i, 1);
        continue;
      }
      let hitEnemy = false;
      for (let j = 0; j < this.enemies.length; j++) {
        const en = this.enemies[j];
        if (!en.alive) continue;
        if (Math.hypot(b.x - en.x, b.y - en.y) < 34) {
          en.alive = false;
          en.fallVy = -280;
          hitEnemy = true;
          this.score += 100;
          this.spawnThreadBurst(en.x, en.y, 12);
          this.spawnStarBurst(en.x, en.y, 7);
          this.addFloat(en.x, en.y - 22, "+100!", "#ffe169", 1.2);
          this.triggerShake(0.12, 4);
          this.callbacks.onSound?.("bonk");
          this.callbacks.onVibrate?.("medium");
          break;
        }
      }
      if (hitEnemy) {
        this.yarnBalls.splice(i, 1);
      }
    }
  }
  updateEnemies(dt, prevFootY, currFootY) {
    const p = this.player;
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
      en.phase += dt * 5.2;
      if (!en.alive) {
        en.fallVy += GRAVITY * 0.9 * dt;
        en.y += en.fallVy * dt;
        en.rot += dt * 7;
        continue;
      }
      en.x += en.vx * dt;
      if (en.x < en.minX) {
        en.x = en.minX;
        en.vx = Math.abs(en.vx);
      } else if (en.x > en.maxX) {
        en.x = en.maxX;
        en.vx = -Math.abs(en.vx);
      }
      if (this.autoPilot || this.mode !== "playing") continue;
      const dist = Math.hypot(p.x - en.x, p.y - en.y);
      if (p.planeTimer > 0 && dist < 44) {
        en.alive = false;
        en.fallVy = -320;
        this.score += 100;
        this.spawnThreadBurst(en.x, en.y, 12);
        this.addFloat(en.x, en.y - 20, "+100!", "#ffe169", 1.2);
        this.callbacks.onSound?.("bonk");
        this.callbacks.onVibrate?.("medium");
        continue;
      }
      if (dist < 36) {
        if (p.vy > 0 && prevFootY <= en.y + 6 && currFootY >= en.y - 22) {
          en.alive = false;
          en.fallVy = -220;
          p.vy = STOMP_VY;
          p.squashX = 0.78;
          p.squashY = 1.28;
          p.flipTimer = 0.45;
          this.score += 100;
          this.spawnThreadBurst(en.x, en.y, 12);
          this.spawnStarBurst(en.x, en.y, 6);
          this.addFloat(en.x, en.y - 26, "踩中 +100!", "#ffe169", 1.2);
          this.triggerShake(0.14, 5);
          this.callbacks.onSound?.("bonk");
          this.callbacks.onVibrate?.("medium");
        } else {
          p.dizzy = true;
          this.triggerGameOver(true);
        }
      }
    }
  }
  triggerGameOver(hitEnemy = false) {
    if (this.mode === "over") return;
    this.mode = "over";
    this.overDelay = 0;
    this.dragTargetX = null;
    this.moveAxis = 0;
    if (hitEnemy) {
      this.player.vy = -480;
      this.spawnPuffs(this.player.x, this.player.y, 10);
      this.triggerShake(0.22, 6);
    }
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.isNewBest = true;
      platform.storageSet(BEST_SCORE_KEY, String(this.bestScore));
    }
    this.callbacks.onScore?.(this.score, this.bestScore, this.isNewBest);
    this.callbacks.onSound?.("over");
    this.callbacks.onVibrate?.("heavy");
  }
  recoverSquash(dt) {
    const rate = clamp(dt * 12, 0, 1);
    this.player.squashX = lerp(this.player.squashX, 1, rate);
    this.player.squashY = lerp(this.player.squashY, 1, rate);
  }
  triggerShake(duration, amp) {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeAmp = Math.max(this.shakeAmp, amp);
  }
  checkHorizontalOverlap(px, halfW, rx, rw) {
    if (px + halfW >= rx && px - halfW <= rx + rw) return true;
    if (px - WORLD_W + halfW >= rx && px - WORLD_W - halfW <= rx + rw) return true;
    if (px + WORLD_W + halfW >= rx && px + WORLD_W - halfW <= rx + rw) return true;
    return false;
  }
  generatePlatformsUpTo(targetY) {
    while (this.topSolidY > targetY) {
      const difficulty = clamp(-this.topSolidY / 14e3, 0, 1);
      const gapMin = lerp(SAFE_STEP_MIN, 118, difficulty);
      const gapMax = lerp(136, SAFE_STEP_MAX, difficulty);
      const stepY = gapMin + Math.random() * (gapMax - gapMin);
      const nextY = this.topSolidY - stepY;
      if (Math.random() < lerp(0.14, 0.3, difficulty) && this.topAnyY - nextY > 110) {
        const cloudY = nextY + stepY * 0.48;
        const cw = 90;
        const cx = 36 + Math.random() * (WORLD_W - 36 - 18 - cw);
        this.platforms.push({
          id: this.nextId++,
          x: cx,
          y: cloudY,
          w: cw,
          h: 22,
          kind: "cloud",
          colorIndex: 0,
          vx: 0,
          bounceOffset: 0,
          hasSpring: false,
          springAnim: 0,
          broken: false,
          breakTimer: 0
        });
      }
      const buttonChance = lerp(0.24, 0.52, difficulty);
      const kind = Math.random() < buttonChance ? "button" : "stick";
      const w = kind === "button" ? lerp(94, 78, difficulty) : lerp(102, 82, difficulty);
      const x = 36 + Math.random() * (WORLD_W - 36 - 18 - w);
      const moving = kind === "button" && Math.random() < lerp(0.32, 0.85, difficulty);
      const speed = moving ? (Math.random() < 0.5 ? -1 : 1) * lerp(58, 128, difficulty) : 0;
      const hasSpring = !moving && Math.random() < lerp(0.13, 0.08, difficulty);
      this.platforms.push({
        id: this.nextId++,
        x,
        y: nextY,
        w,
        h: kind === "button" ? 24 : 20,
        kind,
        colorIndex: Math.floor(Math.random() * 4),
        vx: speed,
        bounceOffset: 0,
        hasSpring,
        springAnim: 0,
        broken: false,
        breakTimer: 0
      });
      if (Math.random() < 0.38) {
        this.pickups.push({
          id: this.nextId++,
          x: x + w * 0.5 + (Math.random() - 0.5) * 34,
          y: nextY - 38 - Math.random() * 26,
          kind: "star",
          phase: Math.random() * Math.PI * 2,
          collected: false
        });
      }
      if (!hasSpring && Math.random() < 0.032) {
        this.pickups.push({
          id: this.nextId++,
          x: x + w * 0.5,
          y: nextY - 36,
          kind: Math.random() < 0.62 ? "plane" : "magnet",
          phase: Math.random() * Math.PI * 2,
          collected: false
        });
      }
      if (Math.random() < 0.14) {
        const hx = 56 + Math.random() * (WORLD_W - 112);
        const hy = nextY - 46 - Math.random() * 34;
        this.hooks.push({
          id: this.nextId++,
          x: hx,
          y: hy,
          radius: 17,
          colorIndex: Math.floor(Math.random() * 4),
          cooldown: 0,
          pulse: 0,
          used: false
        });
      }
      if (!this.autoPilot && -nextY > 950 && Math.random() < lerp(0.06, 0.14, difficulty)) {
        const span = 55 + Math.random() * 80;
        const centerX = clamp(x + w * 0.5 + (Math.random() < 0.5 ? 90 : -90), 80, WORLD_W - 70);
        this.enemies.push({
          id: this.nextId++,
          x: centerX,
          y: nextY - 56,
          vx: (Math.random() < 0.5 ? -1 : 1) * lerp(48, 92, difficulty),
          minX: Math.max(52, centerX - span),
          maxX: Math.min(WORLD_W - 40, centerX + span),
          phase: Math.random() * Math.PI * 2,
          alive: true,
          fallVy: 0,
          rot: 0
        });
      }
      this.topSolidY = nextY;
      this.topAnyY = nextY;
    }
  }
  generateBgUpTo(targetY) {
    while (this.topBgY > targetY) {
      this.topBgY -= 150 + Math.random() * 140;
      const side = Math.random() < 0.5 ? 0 : 1;
      this.bgClouds.push({
        x: side === 0 ? 12 + Math.random() * 130 : WORLD_W - 12 - Math.random() * 120,
        y: this.topBgY,
        scale: 0.72 + Math.random() * 0.56,
        seed: Math.random() * 10
      });
      const stars = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < stars; i++) {
        this.bgStars.push({
          x: 42 + Math.random() * (WORLD_W - 60),
          y: this.topBgY + (Math.random() - 0.5) * 140,
          size: 6 + Math.random() * 7,
          rot: Math.random() * Math.PI,
          alt: Math.random() < 0.35
        });
      }
    }
  }
  checkAltitudeStage() {
    const stages = skinManager.getTheme().altitudeStages;
    if (!stages || stages.length === 0) return;
    let idx = 0;
    for (let i = 0; i < stages.length; i++) {
      if (this.maxHeight >= stages[i].height) idx = i;
    }
    if (idx > this.altitudeStageIndex) {
      this.altitudeStageIndex = idx;
      const stage = stages[idx];
      this.addFloat(WORLD_W * 0.5, this.cameraY + this.visibleTop + 150, `跃入${stage.name}!`, "#ffe473", 1.18);
      this.spawnStarBurst(this.player.x, this.player.y - 16, 8);
      this.callbacks.onSound?.("star");
    }
  }
  cullBelow(maxPlatformY) {
    this.platforms = this.platforms.filter((o) => o.y <= maxPlatformY - 2);
    this.hooks = this.hooks.filter((o) => o.y <= maxPlatformY - 8);
    this.pickups = this.pickups.filter((o) => !o.collected && o.y < maxPlatformY + 24);
    this.enemies = this.enemies.filter((o) => o.y < maxPlatformY + 120);
    this.bgClouds = this.bgClouds.filter((o) => o.y < maxPlatformY + 160);
    this.bgStars = this.bgStars.filter((o) => o.y < maxPlatformY + 80);
  }
  pushParticle(pt) {
    if (this.particles.length >= MAX_PARTICLES) {
      this.particles.shift();
    }
    this.particles.push(pt);
  }
  spawnPuffs(x, y, count, scale = 1) {
    const color = skinManager.getCharacter().puffColor;
    for (let i = 0; i < count; i++) {
      const ang = Math.PI * 0.1 + Math.random() * Math.PI * 0.8;
      const spd = (55 + Math.random() * 120) * scale;
      this.pushParticle({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 6,
        vx: Math.cos(ang) * spd * (Math.random() < 0.5 ? -1 : 1),
        vy: -Math.sin(ang) * spd * 0.55 - 20,
        size: (5 + Math.random() * 6) * scale,
        color,
        life: 0,
        maxLife: 0.38 + Math.random() * 0.25,
        kind: "puff",
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 4,
        gravity: 220
      });
    }
  }
  spawnStarBurst(x, y, count) {
    const theme = skinManager.getTheme();
    for (let i = 0; i < count; i++) {
      const ang = Math.PI * 2 * i / count + (Math.random() - 0.5) * 0.4;
      const spd = 110 + Math.random() * 120;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        size: 6 + Math.random() * 5,
        color: i % 2 === 0 ? theme.starColor : "#fff7dc",
        life: 0,
        maxLife: 0.46 + Math.random() * 0.2,
        kind: "star",
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 9,
        gravity: 360
      });
    }
  }
  spawnThreadBurst(x, y, count) {
    const colors = skinManager.getCharacter().yarnColors;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 95 + Math.random() * 170;
      this.pushParticle({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 80,
        size: 8 + Math.random() * 6,
        color: colors[i % colors.length],
        life: 0,
        maxLife: 0.48 + Math.random() * 0.24,
        kind: "thread",
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 14,
        gravity: 520
      });
    }
  }
  addFloat(x, y, text, color, scale = 1) {
    this.floats.push({
      x,
      y,
      vy: -88,
      text,
      color,
      life: 0,
      maxLife: 0.72,
      scale
    });
  }
  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vrot * dt;
    }
  }
  updateFloats(dt) {
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const fl = this.floats[i];
      fl.life += dt;
      if (fl.life >= fl.maxLife) {
        this.floats.splice(i, 1);
        continue;
      }
      fl.y += fl.vy * dt;
      fl.vy *= 0.94;
    }
  }
  canRestart() {
    return this.mode === "over" && this.overDelay > 0.35;
  }
}
export {
  BEST_SCORE_KEY as B,
  GameEngine as G,
  TOTAL_STARS_KEY as T,
  WORLD_W as W,
  lerpColor as a,
  WORLD_H as b,
  clamp as c,
  formatScore as f,
  lerp as l,
  pointInRect as p,
  roundRectPath as r
};
