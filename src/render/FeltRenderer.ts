import { GameEngine, WORLD_W, WORLD_H } from '../game/GameEngine';
import { clamp, formatScore, lerp, lerpColor, roundRectPath } from '../game/math';
import type { Enemy, HookRing, Pickup, Platform } from '../game/types';
import { skinManager } from '../skins/registry';
import type { CharacterSkin, ThemeSkin } from '../skins/types';
import { assetLoader } from './AssetLoader';

export interface RenderViewport {
  /** 画布物理像素尺寸 */
  canvasW: number;
  canvasH: number;
  /** 世界坐标映射到画布的缩放与偏移（等比覆盖宽度铺满全屏） */
  scale: number;
  offsetX: number;
  offsetY: number;
  /** 可见屏幕顶部/底部对应的世界坐标（防止超矮/超宽屏裁切 HUD 或产生屏外平台） */
  visibleTop: number;
  visibleBottom: number;
  /** 顶部/底部安全留白（世界坐标） */
  safeTop: number;
  safeBottom: number;
  fontFamily: string;
}

export interface AltitudeVisual {
  bgTop: string;
  bgBottom: string;
  nightAlpha: number;
  stageName: string;
}

/**
 * 综合手工毛毡（felt）、经典涂鸦格子本（doodle）与青云水墨（ink）的 Canvas 2D 渲染器
 * - 纹理仅在初始化/切换主题时构建一次并缓存（透明底），高度渐变每帧轻量 RGB 插值，零每帧离屏分配
 * - 仅使用标准 source-over 混合模式与 roundRectPath，兼容 Android 8.1 WebView 61 & 抖音容器
 */
export class FeltRenderer {
  private cachedThemeId = '';
  private bgTileCanvas: HTMLCanvasElement | null = null;
  private bgTileSize = 128;

  constructor() {
    skinManager.subscribe(() => {
      this.cachedThemeId = '';
    });
  }

  private ensureBgTile(theme: ThemeSkin): void {
    if (this.cachedThemeId === theme.id && this.bgTileCanvas) return;
    this.cachedThemeId = theme.id;
    if (typeof document === 'undefined') return;
    if (!this.bgTileCanvas) {
      this.bgTileCanvas = document.createElement('canvas');
      this.bgTileCanvas.width = this.bgTileSize;
      this.bgTileCanvas.height = this.bgTileSize;
    }
    const g = this.bgTileCanvas.getContext('2d');
    if (!g) return;
    const S = this.bgTileSize;
    g.clearRect(0, 0, S, S);

    if (theme.decorStyle === 'doodle') {
      // 经典方格笔记本网格（透明底，方便叠在高度渐变色上）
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
      // 极细纸张纤维感
      g.fillStyle = 'rgba(110, 96, 72, 0.04)';
      let seed = 2027;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let i = 0; i < 65; i++) {
        g.fillRect(rand() * S, rand() * S, 1.5, 1.5);
      }
      return;
    }

    if (theme.decorStyle === 'ink') {
      // 宣纸柔和横纹与细微纤维
      let seed = 7771;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      g.fillStyle = theme.ribLight;
      for (let y = 0; y < S; y += 6) {
        g.fillRect(0, y, S, 1);
      }
      g.fillStyle = theme.ribDark;
      for (let i = 0; i < 95; i++) {
        g.fillRect(rand() * S, rand() * S, 2 + rand() * 5, 1);
      }
      return;
    }

    // felt：瓦楞卡纸竖向细条纹 + 手作微噪点
    const ribW = 8;
    for (let x = 0; x < S; x += ribW) {
      g.fillStyle = theme.ribLight;
      g.fillRect(x, 0, 2, S);
      g.fillStyle = theme.ribDark;
      g.fillRect(x + 4, 0, 2, S);
    }
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    g.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for (let i = 0; i < 140; i++) {
      g.fillRect(rand() * S, rand() * S, 1.5, 1.5);
    }
    g.fillStyle = 'rgba(60, 40, 20, 0.05)';
    for (let i = 0; i < 100; i++) {
      g.fillRect(rand() * S, rand() * S, 1.4, 1.4);
    }
  }

  sampleAltitude(theme: ThemeSkin, height: number): AltitudeVisual {
    const stages = theme.altitudeStages;
    if (!stages || stages.length === 0) {
      return { bgTop: theme.bgTop, bgBottom: theme.bgBottom, nightAlpha: 0, stageName: '' };
    }
    const h = Math.max(0, height);
    if (h <= stages[0].height) {
      return {
        bgTop: stages[0].bgTop,
        bgBottom: stages[0].bgBottom,
        nightAlpha: stages[0].nightAlpha,
        stageName: stages[0].name,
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
          stageName: t < 0.65 ? a.name : b.name,
        };
      }
    }
    const last = stages[stages.length - 1];
    return {
      bgTop: last.bgTop,
      bgBottom: last.bgBottom,
      nightAlpha: last.nightAlpha,
      stageName: last.name,
    };
  }

  computeViewport(
    canvasW: number,
    canvasH: number,
    fontFamily: string,
    safeTopPx = 0,
    safeBottomPx = 0
  ): RenderViewport {
    const scaleByW = canvasW / WORLD_W;
    const scaleByH = canvasH / WORLD_H;
    const scale = Math.min(scaleByW, scaleByH * 1.15);
    const offsetX = (canvasW - WORLD_W * scale) * 0.5;
    const offsetY = (canvasH - WORLD_H * scale) * 0.5;
    const visibleTop = -offsetY / Math.max(scale, 0.001);
    const visibleBottom = (canvasH - offsetY) / Math.max(scale, 0.001);
    const safeTop = visibleTop + Math.max(0, safeTopPx) / Math.max(scale, 0.001);
    const safeBottom = visibleBottom - Math.max(0, safeBottomPx) / Math.max(scale, 0.001);
    return { canvasW, canvasH, scale, offsetX, offsetY, visibleTop, visibleBottom, safeTop, safeBottom, fontFamily };
  }

  render(ctx: CanvasRenderingContext2D, game: GameEngine, vp: RenderViewport, showHud = true): void {
    const theme = skinManager.getTheme();
    const charSkin = skinManager.getCharacter();
    this.ensureBgTile(theme);

    const alt = this.sampleAltitude(theme, game.maxHeight);

    // 1. 随高度平滑演变的天空底色渐变（或真实高清背景图 + 高度氛围叠加层）
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const bgImg = assetLoader.getImage(theme.bgImagePath);
    if (bgImg) {
      // Cover 等比铺满全屏 + 随高度极柔和微视差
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
      const par = Math.sin(game.cameraY * 0.0006) * Math.min(24, (dh - vp.canvasH) * 0.45);
      const dy = (vp.canvasH - dh) * 0.5 + par;
      ctx.drawImage(bgImg, dx, dy, dw, dh);

      // 随攀升高度平滑叠加柔和大气滤镜（低空保留原图通透，高空渐变为晚霞/星夜氛围）
      const altT = clamp(game.maxHeight / 6500, 0, 1);
      const baseAlpha = theme.bgOverlayAlpha ?? 0.14;
      const overlayAlpha = clamp(baseAlpha + altT * 0.54, 0, 0.72);
      ctx.save();
      ctx.globalAlpha = overlayAlpha;
      const ovGrad = ctx.createLinearGradient(0, 0, 0, vp.canvasH);
      ovGrad.addColorStop(0, alt.bgTop);
      ovGrad.addColorStop(1, alt.bgBottom);
      ctx.fillStyle = ovGrad;
      ctx.fillRect(0, 0, vp.canvasW, vp.canvasH);
      ctx.restore();
    } else {
      const bgGrad = ctx.createLinearGradient(0, 0, 0, vp.canvasH);
      bgGrad.addColorStop(0, alt.bgTop);
      bgGrad.addColorStop(1, alt.bgBottom);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, vp.canvasW, vp.canvasH);

      // 叠铺预缓存透明底纹理块
      if (this.bgTileCanvas) {
        const tile = this.bgTileCanvas;
        const step = this.bgTileSize * Math.max(1, vp.scale * (theme.decorStyle === 'doodle' ? 0.8 : 0.55));
        const scrollY = ((-game.cameraY * 0.2 * vp.scale) % step + step) % step;
        for (let y = -step + scrollY; y < vp.canvasH + step; y += step) {
          for (let x = 0; x < vp.canvasW; x += step) {
            ctx.drawImage(tile, x, y, step, step);
          }
        }
      }
    }

    // 屏幕震动
    let shakeX = 0;
    let shakeY = 0;
    if (game.shakeTimer > 0) {
      const k = game.shakeTimer * 5;
      shakeX = (Math.random() - 0.5) * game.shakeAmp * Math.min(1, k) * 2;
      shakeY = (Math.random() - 0.5) * game.shakeAmp * Math.min(1, k) * 2;
    }

    ctx.setTransform(vp.scale, 0, 0, vp.scale, vp.offsetX + shakeX * vp.scale, vp.offsetY + shakeY * vp.scale);

    // 2. 高空星辉 / 弯月 / 远山（随高度显现）
    this.drawAltitudeSkyDecor(ctx, game, theme, vp, alt.nightAlpha);

    // 3. 视差装饰层（纸星 + 虚线针脚 + 毛毡白云）
    this.drawBgDecor(ctx, game, theme, vp, alt.nightAlpha);

    // 4. 游戏世界主体（已去除左右标尺，保持画面清爽通透）
    ctx.save();
    ctx.translate(0, -game.cameraY);

    for (let i = 0; i < game.platforms.length; i++) {
      this.drawPlatform(ctx, game.platforms[i], theme);
    }

    for (let i = 0; i < game.hooks.length; i++) {
      this.drawHookRing(ctx, game.hooks[i], theme, game.time, alt.bgTop);
    }

    if (game.player.hookTimer > 0 && game.player.hookTargetId !== null) {
      ctx.save();
      ctx.strokeStyle = theme.hookString;
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 4]);
      ctx.beginPath();
      ctx.moveTo(game.player.x, game.player.y - 10);
      ctx.quadraticCurveTo(
        (game.player.x + game.player.hookX) * 0.5 + 12,
        (game.player.y + game.player.hookY) * 0.5,
        game.player.hookX,
        game.player.hookY
      );
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < game.pickups.length; i++) {
      const item = game.pickups[i];
      if (!item.collected) this.drawPickup(ctx, item, theme);
    }

    for (let i = 0; i < game.enemies.length; i++) {
      this.drawEnemy(ctx, game.enemies[i], game.player.x, game.player.y, theme);
    }

    for (let i = 0; i < game.yarnBalls.length; i++) {
      this.drawYarnBall(ctx, game.yarnBalls[i]);
    }

    this.drawPlayerWrapped(ctx, game, charSkin, theme);
    this.drawParticles(ctx, game);
    this.drawFloats(ctx, game, vp.fontFamily);

    ctx.restore();

    // 6. 局内缝线布标 HUD
    if (showHud) {
      this.drawHud(ctx, game, theme, vp, alt.stageName);
    }
  }

  private drawAltitudeSkyDecor(
    ctx: CanvasRenderingContext2D,
    game: GameEngine,
    theme: ThemeSkin,
    vp: RenderViewport,
    nightAlpha: number
  ): void {
    // 水墨远山剪影（青云水墨主题）
    if (theme.decorStyle === 'ink') {
      const fadeOut = clamp(1 - nightAlpha * 0.55, 0.25, 1);
      const baseY = vp.visibleBottom + 20;
      ctx.save();
      ctx.globalAlpha = 0.26 * fadeOut;
      ctx.fillStyle = '#5f857b';
      ctx.beginPath();
      ctx.moveTo(-20, baseY);
      ctx.quadraticCurveTo(75, baseY - 290, 175, baseY - 140);
      ctx.quadraticCurveTo(285, baseY - 340, 440, baseY - 120);
      ctx.lineTo(440, baseY);
      ctx.closePath();
      ctx.fill();

      ctx.globalAlpha = 0.22 * fadeOut;
      ctx.fillStyle = '#3d5c5a';
      ctx.beginPath();
      ctx.moveTo(-20, baseY);
      ctx.quadraticCurveTo(120, baseY - 180, 260, baseY - 95);
      ctx.quadraticCurveTo(350, baseY - 210, 440, baseY - 70);
      ctx.lineTo(440, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 高空星辉 + 弯月（随高度平滑显现）
    if (nightAlpha > 0.04) {
      ctx.save();
      // 弯月 / 手作纸月
      ctx.globalAlpha = nightAlpha * 0.92;
      const moonX = 334;
      const moonY = vp.visibleTop + 148 + Math.sin(game.time * 0.4) * 4;
      ctx.fillStyle = '#f9e7a8';
      ctx.beginPath();
      ctx.arc(moonX, moonY, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.altitudeStages[theme.altitudeStages.length - 1]?.bgTop || '#243059';
      ctx.beginPath();
      ctx.arc(moonX + 10, moonY - 6, 22, 0, Math.PI * 2);
      ctx.fill();

      // 闪烁星点
      for (let i = 0; i < 20; i++) {
        const sx = ((i * 89 + 37) % (WORLD_W - 40)) + 20;
        const sy = vp.visibleTop + ((i * 131 + 23) % Math.max(300, Math.floor(vp.visibleBottom - vp.visibleTop)));
        const twinkle = 0.45 + 0.55 * Math.sin(game.time * (2.2 + (i % 4) * 0.6) + i);
        ctx.globalAlpha = nightAlpha * twinkle * 0.85;
        ctx.fillStyle = i % 3 === 0 ? '#fff6cf' : '#dcecff';
        ctx.beginPath();
        ctx.arc(sx, sy, i % 4 === 0 ? 2.4 : 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawBgDecor(
    ctx: CanvasRenderingContext2D,
    game: GameEngine,
    theme: ThemeSkin,
    vp: RenderViewport,
    nightAlpha: number
  ): void {
    const camPar = game.cameraY * 0.35;
    const minY = vp.visibleTop - 140;
    const maxY = vp.visibleBottom + 140;

    // 装饰针脚虚线（经典格子本弱化）
    if (theme.decorStyle !== 'doodle') {
      ctx.save();
      ctx.strokeStyle = theme.dashThreadColor;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      for (let i = 0; i < 4; i++) {
        const baseY = (((i * 250 - camPar * 0.85) % (WORLD_H + 160)) + (WORLD_H + 160)) % (WORLD_H + 160) - 80;
        const sx = i % 2 === 0 ? 74 : 265;
        ctx.beginPath();
        ctx.moveTo(sx, baseY);
        ctx.quadraticCurveTo(sx + 46, baseY - 22, sx + 96, baseY + 6);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 使用真实高清背景图时减少多余矢量纸云，保持画面通透高级
    if (theme.bgImagePath && assetLoader.getImage(theme.bgImagePath)) {
      if (nightAlpha > 0.25) {
        for (let i = 0; i < game.bgStars.length; i++) {
          const st = game.bgStars[i];
          const sy = st.y - camPar;
          if (sy < minY || sy > maxY) continue;
          this.drawPaperStar(
            ctx,
            st.x,
            sy,
            st.size * 0.78,
            st.rot,
            st.alt ? theme.paperStarAlt : theme.paperStarFill,
            'rgba(0,0,0,0)'
          );
        }
      }
      return;
    }

    // 散落小纸星 / 墨点
    for (let i = 0; i < game.bgStars.length; i++) {
      const st = game.bgStars[i];
      const sy = st.y - camPar;
      if (sy < minY || sy > maxY) continue;
      if (theme.decorStyle === 'doodle' && nightAlpha < 0.25) continue;
      this.drawPaperStar(
        ctx,
        st.x,
        sy,
        st.size,
        st.rot,
        st.alt ? theme.paperStarAlt : theme.paperStarFill,
        theme.shadowColor
      );
    }

    // 毛毡白云 / 水墨祥云
    if (theme.decorStyle !== 'doodle' || nightAlpha < 0.5) {
      for (let i = 0; i < game.bgClouds.length; i++) {
        const cl = game.bgClouds[i];
        const cy = cl.y - camPar * 0.72;
        if (cy < minY || cy > maxY) continue;
        this.drawFeltCloudDecor(ctx, cl.x, cy, cl.scale, theme, nightAlpha);
      }
    }
  }

  private drawFeltCloudDecor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    theme: ThemeSkin,
    nightAlpha: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = theme.decorStyle === 'doodle' ? 0.55 * (1 - nightAlpha * 0.6) : 1 - nightAlpha * 0.28;

    if (theme.decorStyle !== 'doodle') {
      ctx.fillStyle = theme.shadowColor;
      this.traceCloudShape(ctx, 2, 5);
      ctx.fill();
    }

    ctx.fillStyle = theme.cloudFill;
    this.traceCloudShape(ctx, 0, 0);
    ctx.fill();

    ctx.strokeStyle = theme.cloudEdge;
    ctx.lineWidth = theme.decorStyle === 'doodle' ? 1.8 : 2;
    this.traceCloudShape(ctx, 0, 0);
    ctx.stroke();

    if (theme.decorStyle === 'felt') {
      ctx.save();
      ctx.strokeStyle = theme.stitchColor;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.setLineDash([4.5, 4.5]);
      ctx.beginPath();
      ctx.moveTo(-24, 12);
      ctx.lineTo(26, 12);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-6, -11, 13, Math.PI * 1.12, Math.PI * 1.85);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private traceCloudShape(ctx: CanvasRenderingContext2D, ox: number, oy: number, s = 1): void {
    ctx.beginPath();
    ctx.moveTo(ox - 28 * s, oy + 18 * s);
    ctx.bezierCurveTo(ox - 44 * s, oy + 18 * s, ox - 44 * s, oy - 8 * s, ox - 24 * s, oy - 8 * s);
    ctx.bezierCurveTo(ox - 24 * s, oy - 30 * s, ox + 4 * s, oy - 34 * s, ox + 12 * s, oy - 14 * s);
    ctx.bezierCurveTo(ox + 28 * s, oy - 18 * s, ox + 38 * s, oy - 4 * s, ox + 34 * s, oy + 4 * s);
    ctx.bezierCurveTo(ox + 44 * s, oy + 6 * s, ox + 42 * s, oy + 18 * s, ox + 28 * s, oy + 18 * s);
    ctx.closePath();
  }

  private drawPlatform(ctx: CanvasRenderingContext2D, plat: Platform, theme: ThemeSkin): void {
    const x = plat.x;
    const y = plat.y + plat.bounceOffset;
    const w = plat.w;
    const h = plat.h;

    if (plat.broken) {
      if (plat.breakTimer <= 0) return;
      ctx.save();
      ctx.globalAlpha = Math.max(0, plat.breakTimer / 0.32);
      ctx.translate(x + w * 0.5, y + h * 0.5);
      if (theme.decorStyle === 'doodle') {
        // 经典裂成两半坠落
        const drop = (0.32 - plat.breakTimer) * 60;
        ctx.fillStyle = theme.cloudPlatFill;
        ctx.strokeStyle = theme.cloudPlatEdge;
        ctx.lineWidth = 2;
        ctx.save();
        ctx.translate(-w * 0.25, drop);
        ctx.rotate(-0.35);
        roundRectPath(ctx, -w * 0.25, -h * 0.45, w * 0.48, h * 0.88, 6);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        ctx.save();
        ctx.translate(w * 0.25, drop);
        ctx.rotate(0.35);
        roundRectPath(ctx, -w * 0.23, -h * 0.45, w * 0.48, h * 0.88, 6);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.scale(1 + (0.32 - plat.breakTimer) * 0.8, 1 - (0.32 - plat.breakTimer) * 0.6);
        ctx.fillStyle = theme.cloudPlatFill;
        ctx.beginPath();
        ctx.arc(-18, 0, 12, 0, Math.PI * 2);
        ctx.arc(0, -4, 15, 0, Math.PI * 2);
        ctx.arc(18, 2, 12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    if (theme.decorStyle === 'doodle') {
      // 经典原版手绘描边平台
      if (plat.kind === 'stick') {
        const fill = theme.stickColors[plat.colorIndex % theme.stickColors.length];
        ctx.fillStyle = fill;
        ctx.strokeStyle = '#3b372e';
        ctx.lineWidth = 2.2;
        roundRectPath(ctx, x, y, w, h, 9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        roundRectPath(ctx, x + 6, y + 3, w - 12, 5, 3);
        ctx.fill();
      } else if (plat.kind === 'button') {
        const fill = theme.buttonColors[plat.colorIndex % theme.buttonColors.length];
        ctx.fillStyle = fill;
        ctx.strokeStyle = '#2d3b42';
        ctx.lineWidth = 2.2;
        roundRectPath(ctx, x, y, w, h - 2, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.38)';
        roundRectPath(ctx, x + 6, y + 3, w - 12, 5, 3);
        ctx.fill();
      } else {
        // 棕色裂纹脆板
        ctx.fillStyle = theme.cloudPlatFill;
        ctx.strokeStyle = theme.cloudPlatEdge;
        ctx.lineWidth = 2.2;
        roundRectPath(ctx, x, y, w, h - 2, 8);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + w * 0.48, y);
        ctx.lineTo(x + w * 0.44, y + h * 0.48);
        ctx.lineTo(x + w * 0.54, y + h * 0.72);
        ctx.lineTo(x + w * 0.5, y + h - 2);
        ctx.stroke();
      }
      if (plat.hasSpring) this.drawYarnSpoolSpring(ctx, x + w * 0.5, y, plat.springAnim, theme);
      return;
    }

    if (plat.kind === 'stick') {
      const fill = theme.stickColors[plat.colorIndex % theme.stickColors.length];
      ctx.fillStyle = theme.shadowColor;
      roundRectPath(ctx, x + 2, y + 5, w, h, h * 0.5);
      ctx.fill();
      ctx.fillStyle = fill;
      roundRectPath(ctx, x, y, w, h, h * 0.5);
      ctx.fill();
      ctx.fillStyle = theme.stickHighlight;
      roundRectPath(ctx, x + 8, y + 3, w - 16, h * 0.32, h * 0.16);
      ctx.fill();
      ctx.strokeStyle = theme.decorStyle === 'ink' ? 'rgba(54, 72, 62, 0.36)' : 'rgba(85, 62, 42, 0.24)';
      ctx.lineWidth = 1.4;
      roundRectPath(ctx, x, y, w, h, h * 0.5);
      ctx.stroke();
      // 水墨竹节细节
      if (theme.decorStyle === 'ink') {
        ctx.strokeStyle = 'rgba(42, 68, 56, 0.38)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.34, y + 2);
        ctx.lineTo(x + w * 0.34, y + h - 2);
        ctx.moveTo(x + w * 0.68, y + 2);
        ctx.lineTo(x + w * 0.68, y + h - 2);
        ctx.stroke();
      }
    } else if (plat.kind === 'button') {
      const fill = theme.buttonColors[plat.colorIndex % theme.buttonColors.length];
      ctx.fillStyle = theme.shadowColor;
      roundRectPath(ctx, x + 2, y + 7, w, h, h * 0.5);
      ctx.fill();
      ctx.fillStyle = fill;
      roundRectPath(ctx, x, y + 3, w, h, h * 0.5);
      ctx.fill();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      roundRectPath(ctx, x, y + 3, w, h, h * 0.5);
      ctx.fill();
      ctx.fillStyle = fill;
      roundRectPath(ctx, x, y - 1, w, h - 2, (h - 2) * 0.5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.lineWidth = 1.8;
      roundRectPath(ctx, x + 8, y + 3, w - 16, h - 10, (h - 10) * 0.5);
      ctx.stroke();
      const cx = x + w * 0.5;
      const cy = y + (h - 2) * 0.5 - 1;
      ctx.fillStyle = 'rgba(55, 36, 26, 0.45)';
      for (const dx of [-11, 11]) {
        ctx.beginPath();
        ctx.arc(cx + dx, cy - 2.5, 2.3, 0, Math.PI * 2);
        ctx.arc(cx + dx, cy + 3.2, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      if (plat.vx !== 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.moveTo(x + 14, cy);
        ctx.lineTo(x + 20, cy - 4);
        ctx.lineTo(x + 20, cy + 4);
        ctx.closePath();
        ctx.moveTo(x + w - 14, cy);
        ctx.lineTo(x + w - 20, cy - 4);
        ctx.lineTo(x + w - 20, cy + 4);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;
      const rx = w * 0.5;
      ctx.fillStyle = theme.shadowColor;
      this.traceCloudPlat(ctx, cx + 2, cy + 5, rx, h * 0.78);
      ctx.fill();
      ctx.fillStyle = theme.cloudPlatFill;
      ctx.strokeStyle = theme.cloudPlatEdge;
      ctx.lineWidth = 2;
      this.traceCloudPlat(ctx, cx, cy, rx, h * 0.78);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.strokeStyle = theme.stitchColor;
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.62, cy + h * 0.25);
      ctx.lineTo(cx + rx * 0.62, cy + h * 0.25);
      ctx.stroke();
      ctx.restore();
    }

    if (plat.hasSpring) {
      this.drawYarnSpoolSpring(ctx, x + w * 0.5, y, plat.springAnim, theme);
    }
  }

  private traceCloudPlat(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.72, cy + ry * 0.68);
    ctx.bezierCurveTo(cx - rx * 1.05, cy + ry * 0.68, cx - rx * 1.02, cy - ry * 0.45, cx - rx * 0.52, cy - ry * 0.45);
    ctx.bezierCurveTo(cx - rx * 0.42, cy - ry * 1.12, cx + rx * 0.14, cy - ry * 1.15, cx + rx * 0.26, cy - ry * 0.52);
    ctx.bezierCurveTo(cx + rx * 0.68, cy - ry * 0.68, cx + rx * 1.04, cy - ry * 0.12, cx + rx * 0.96, cy + ry * 0.34);
    ctx.bezierCurveTo(cx + rx * 0.98, cy + ry * 0.68, cx + rx * 0.78, cy + ry * 0.68, cx + rx * 0.68, cy + ry * 0.68);
    ctx.closePath();
  }

  private drawYarnSpoolSpring(
    ctx: CanvasRenderingContext2D,
    cx: number,
    baseY: number,
    anim: number,
    theme: ThemeSkin
  ): void {
    const stretch = anim > 0 ? Math.sin(anim * Math.PI * 6) * 8 + 14 : 0;
    const h = 24 + stretch;
    const topY = baseY - h;

    if (theme.decorStyle === 'doodle') {
      ctx.strokeStyle = '#3b372e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 12, baseY - 2);
      ctx.lineTo(cx + 12, baseY - 7);
      ctx.lineTo(cx - 12, topY + 11);
      ctx.lineTo(cx + 12, topY + 5);
      ctx.stroke();
      ctx.fillStyle = '#a0a8b0';
      roundRectPath(ctx, cx - 16, topY, 32, 7, 3);
      ctx.fill();
      ctx.strokeStyle = '#3b372e';
      ctx.lineWidth = 2;
      ctx.stroke();
      return;
    }

    ctx.fillStyle = theme.shadowColor;
    roundRectPath(ctx, cx - 18, baseY - 4, 40, 7, 3);
    ctx.fill();

    ctx.strokeStyle = '#efe0c2';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    const coils = 4;
    for (let i = 0; i < coils; i++) {
      const cy = topY + 6 + (i / Math.max(1, coils - 1)) * (h - 12);
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy);
      ctx.lineTo(cx + 12, cy + 2.5);
      ctx.stroke();
    }
    ctx.strokeStyle = '#c9a675';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < coils; i++) {
      const cy = topY + 6 + (i / Math.max(1, coils - 1)) * (h - 12);
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy + 1.8);
      ctx.lineTo(cx + 12, cy + 4);
      ctx.stroke();
    }

    ctx.fillStyle = '#cf9e69';
    ctx.strokeStyle = '#8b5f34';
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, cx - 19, baseY - 7, 38, 7, 3.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#dca972';
    roundRectPath(ctx, cx - 19, topY, 38, 8, 4);
    ctx.fill();
    ctx.stroke();
  }

  private drawHookRing(ctx: CanvasRenderingContext2D, hk: HookRing, theme: ThemeSkin, time: number, holeColor: string): void {
    const bob = Math.sin(time * 3 + hk.id) * 3;
    const x = hk.x;
    const y = hk.y + bob;
    const r = hk.radius;

    ctx.save();
    ctx.strokeStyle = theme.dashThreadColor;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x, y - r - 26);
    ctx.lineTo(x, y - r);
    ctx.stroke();
    ctx.restore();

    if (hk.cooldown <= 0) {
      const pulse = 1 + Math.sin(time * 5 + hk.id) * 0.14;
      ctx.strokeStyle = 'rgba(255, 248, 224, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.42 * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = theme.shadowColor;
    ctx.beginPath();
    ctx.arc(x + 2, y + 4, r, 0, Math.PI * 2);
    ctx.fill();

    const ringColor = hk.cooldown > 0 ? '#cfc5b6' : theme.buttonColors[hk.colorIndex % theme.buttonColors.length];
    ctx.fillStyle = ringColor;
    ctx.strokeStyle = theme.decorStyle === 'doodle' ? '#3b372e' : '#fff9ee';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = holeColor;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff9ee';
    for (let i = 0; i < 4; i++) {
      const ang = Math.PI * 0.5 * i + 0.4;
      ctx.beginPath();
      ctx.arc(x + Math.cos(ang) * r * 0.72, y + Math.sin(ang) * r * 0.72, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawPickup(ctx: CanvasRenderingContext2D, item: Pickup, theme: ThemeSkin): void {
    const bob = Math.sin(item.phase) * 4;
    const x = item.x;
    const y = item.y + bob;

    if (item.kind === 'star') {
      this.drawPaperStar(ctx, x, y, 13, Math.sin(item.phase * 0.6) * 0.16, theme.starColor, theme.shadowColor, theme.starEdge);
    } else if (item.kind === 'plane') {
      this.drawOrigamiPlane(ctx, x, y, -0.35, 1, theme.shadowColor);
    } else {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = theme.shadowColor;
      ctx.beginPath();
      ctx.arc(2, 4, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e7f7f4';
      ctx.strokeStyle = '#5ca99d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#d45a46';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, -1, 7, Math.PI, 0, true);
      ctx.moveTo(-7, -1);
      ctx.lineTo(-7, -8);
      ctx.moveTo(7, -1);
      ctx.lineTo(7, -8);
      ctx.stroke();
      ctx.fillStyle = '#f3f7f8';
      ctx.fillRect(-9.5, -10, 5, 4);
      ctx.fillRect(4.5, -10, 5, 4);
      ctx.restore();
    }
  }

  drawPaperStar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    rot: number,
    fill: string,
    shadow: string,
    stroke?: string
  ): void {
    const trace = (ox: number, oy: number) => {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r : r * 0.46;
        const ang = (Math.PI / 5) * i - Math.PI * 0.5 + rot;
        const px = x + ox + Math.cos(ang) * rad;
        const py = y + oy + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };
    ctx.fillStyle = shadow;
    trace(1.5, 3);
    ctx.fill();

    ctx.fillStyle = fill;
    trace(0, 0);
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }

  private drawOrigamiPlane(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rot: number,
    scale: number,
    shadow: string
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale);

    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.moveTo(22, 4);
    ctx.lineTo(-18, -10);
    ctx.lineTo(-11, 14);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fbf8f2';
    ctx.strokeStyle = '#c8bfb0';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(-19, -13);
    ctx.lineTo(-10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e5dccb';
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(-10, 0);
    ctx.lineTo(-13, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, en: Enemy, px: number, py: number, theme: ThemeSkin): void {
    ctx.save();
    ctx.translate(en.x, en.y);
    ctx.rotate(en.rot);
    const snip = en.alive ? Math.sin(en.phase) * 0.24 : 0.4;

    if (theme.decorStyle === 'doodle') {
      // 经典手绘小蓝怪（微笑长腿涂鸦怪物）
      ctx.fillStyle = '#53a5db';
      ctx.strokeStyle = '#2d2b24';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, -2, 19, Math.PI, 0);
      ctx.lineTo(19, 10);
      ctx.lineTo(10, 6);
      ctx.lineTo(0, 12);
      ctx.lineTo(-10, 6);
      ctx.lineTo(-19, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-6, -4, 4.5, 0, Math.PI * 2);
      ctx.arc(6, -4, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d1b18';
      ctx.beginPath();
      ctx.arc(-6, -4, 2.2, 0, Math.PI * 2);
      ctx.arc(6, -4, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2d2b24';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-6, 3);
      ctx.lineTo(6, 3);
      ctx.stroke();
      ctx.restore();
      return;
    }

    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.rotate(dir * (0.28 + snip));
      ctx.fillStyle = dir < 0 ? '#aeb6be' : '#cfd5db';
      ctx.strokeStyle = '#6c737b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(dir * 7, 26);
      ctx.lineTo(0, 32);
      ctx.lineTo(dir * -3, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = '#6e767f';
    ctx.beginPath();
    ctx.arc(0, 6, 3.2, 0, Math.PI * 2);
    ctx.fill();

    const lookAngle = Math.atan2(py - en.y, px - en.x);
    for (const dir of [-1, 1]) {
      const hx = dir * 13;
      const hy = -12;
      ctx.fillStyle = '#c8a982';
      ctx.strokeStyle = '#8b6e49';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#473c33';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(hx, hy - 1, 7.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#1b1817';
      ctx.beginPath();
      ctx.arc(hx + Math.cos(lookAngle) * 2.6, hy - 1 + Math.sin(lookAngle) * 2.6, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(hx + Math.cos(lookAngle) * 1.8 - 1, hy - 2.4 + Math.sin(lookAngle) * 1.8, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawYarnBall(ctx: CanvasRenderingContext2D, b: { x: number; y: number; color: string; rot: number }): void {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    ctx.fillStyle = b.color;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(60, 35, 20, 0.3)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0.2, Math.PI * 1.4);
    ctx.stroke();
    ctx.restore();
  }

  private drawPlayerWrapped(ctx: CanvasRenderingContext2D, game: GameEngine, skin: CharacterSkin, theme: ThemeSkin): void {
    this.drawPlayer(ctx, game, game.player.x, game.player.y, skin, theme);
    if (game.player.x < 40) {
      this.drawPlayer(ctx, game, game.player.x + WORLD_W, game.player.y, skin, theme);
    } else if (game.player.x > WORLD_W - 40) {
      this.drawPlayer(ctx, game, game.player.x - WORLD_W, game.player.y, skin, theme);
    }
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    game: GameEngine,
    x: number,
    y: number,
    skin: CharacterSkin,
    theme: ThemeSkin
  ): void {
    const p = game.player;
    ctx.save();
    ctx.translate(x, y);

    if (p.planeTimer > 0) {
      this.drawOrigamiPlane(ctx, 0, 18, -Math.PI * 0.5, 1.35, theme.shadowColor);
    }

    if (p.magnetTimer > 0) {
      ctx.strokeStyle = 'rgba(130, 214, 200, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 38 + Math.sin(game.time * 8) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.rotate(p.flipAngle + p.vx * 0.00028);
    ctx.scale(p.facing * p.squashX, p.squashY);

    // 柔和投影
    ctx.fillStyle = theme.shadowColor;
    ctx.beginPath();
    ctx.ellipse(2, 16, 20, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    const spriteImg = assetLoader.getImage(skin.spritePath);
    if (spriteImg) {
      const sz = 68 * (skin.spriteScale ?? 1);
      ctx.drawImage(spriteImg, -sz * 0.5, -sz * 0.54, sz, sz);
    } else {
      this.drawCharacterSprite(ctx, skin, game.time, {
        scarfWave: p.scarfWave,
        armUp: p.vy < -100 || p.shootAnim > 0,
        shooting: p.shootAnim > 0,
        dizzy: p.dizzy,
      });
    }

    ctx.restore();
  }

  /** 对外复用的角色缩略预览绘制（供「角色与背景」装扮工坊卡片与海报使用） */
  drawCharacterPreview(
    ctx: CanvasRenderingContext2D,
    skin: CharacterSkin,
    x: number,
    y: number,
    scale: number,
    time: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const spriteImg = assetLoader.getImage(skin.spritePath);
    if (spriteImg) {
      const sz = 66 * (skin.spriteScale ?? 1);
      ctx.drawImage(spriteImg, -sz * 0.5, -sz * 0.52, sz, sz);
    } else {
      this.drawCharacterSprite(ctx, skin, time, {
        scarfWave: time * 5,
        armUp: Math.sin(time * 3) > 0,
        shooting: false,
        dizzy: false,
      });
    }
    ctx.restore();
  }

  /** 对外复用的背景主题缩略小卡预览（供装扮工坊卡片使用） */
  drawThemePreviewSwatch(
    ctx: CanvasRenderingContext2D,
    theme: ThemeSkin,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, 8);
    ctx.clip();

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
      ctx.drawImage(bgImg, sx, sy, sw, sh, x, y, w, h);
    } else {
      const g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, theme.bgTop);
      g.addColorStop(1, theme.bgBottom);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);

      if (theme.decorStyle === 'doodle') {
        ctx.strokeStyle = theme.ribLight;
        ctx.lineWidth = 1;
        for (let gx = x; gx < x + w; gx += 12) {
          ctx.beginPath();
          ctx.moveTo(gx, y);
          ctx.lineTo(gx, y + h);
          ctx.stroke();
        }
        for (let gy = y; gy < y + h; gy += 12) {
          ctx.beginPath();
          ctx.moveTo(x, gy);
          ctx.lineTo(x + w, gy);
          ctx.stroke();
        }
        ctx.strokeStyle = theme.ribDark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + 12, y);
        ctx.lineTo(x + 12, y + h);
        ctx.stroke();
      } else if (theme.decorStyle === 'felt') {
        ctx.fillStyle = theme.ribLight;
        for (let gx = x; gx < x + w; gx += 6) {
          ctx.fillRect(gx, y, 1.5, h);
        }
        ctx.fillStyle = theme.rulerBg;
        ctx.fillRect(x, y, 8, h);
      } else {
        ctx.fillStyle = 'rgba(84, 122, 112, 0.35)';
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        ctx.quadraticCurveTo(x + w * 0.35, y + h * 0.42, x + w * 0.72, y + h * 0.68);
        ctx.quadraticCurveTo(x + w * 0.88, y + h * 0.48, x + w, y + h * 0.76);
        ctx.lineTo(x + w, y + h);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 缩微踏板
    ctx.fillStyle = theme.stickColors[0];
    roundRectPath(ctx, x + w * 0.16, y + h * 0.62, w * 0.38, 7, 3.5);
    ctx.fill();
    ctx.fillStyle = theme.buttonColors[0];
    roundRectPath(ctx, x + w * 0.5, y + h * 0.34, w * 0.36, 7, 3.5);
    ctx.fill();
    this.drawPaperStar(ctx, x + w * 0.72, y + h * 0.22, 5, 0.1, theme.starColor, 'rgba(0,0,0,0)');

    ctx.restore();
    ctx.strokeStyle = 'rgba(80, 62, 42, 0.24)';
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, x, y, w, h, 8);
    ctx.stroke();
  }

  private drawCharacterSprite(
    ctx: CanvasRenderingContext2D,
    skin: CharacterSkin,
    time: number,
    state: { scarfWave: number; armUp: boolean; shooting: boolean; dizzy: boolean }
  ): void {
    // --- 经典原版涂鸦怪（致敬 Doodle Jump） ---
    if (skin.earStyle === 'doodler') {
      const kick = Math.sin(time * 12) * 2;
      // 四条标志性细腿
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (const lx of [-13, -5, 5, 13]) {
        const dy = lx < 0 ? kick : -kick;
        ctx.beginPath();
        ctx.moveTo(lx, 17);
        ctx.lineTo(lx, 26 + dy * 0.6);
        ctx.lineTo(lx + 5, 26 + dy * 0.6);
        ctx.stroke();
      }

      // 身体轮廓（经典钟形）
      ctx.fillStyle = skin.bodyFill;
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, -4, 20, Math.PI, 0);
      ctx.lineTo(20, 17);
      ctx.lineTo(-20, 17);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 下半身绿条纹短裤
      ctx.save();
      ctx.beginPath();
      ctx.rect(-19, 5, 38, 12);
      ctx.clip();
      ctx.fillStyle = skin.scarfA;
      ctx.fillRect(-19, 5, 38, 12);
      ctx.fillStyle = skin.scarfB;
      ctx.fillRect(-19, 9, 38, 3.5);
      ctx.restore();
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-20, 5);
      ctx.lineTo(20, 5);
      ctx.stroke();

      // 标志性长筒吹管鼻
      ctx.save();
      if (state.shooting) {
        ctx.rotate(-0.9);
      }
      ctx.fillStyle = skin.muzzleFill;
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(12, -8);
      ctx.lineTo(31, -6);
      ctx.lineTo(31, 4);
      ctx.lineTo(12, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 吹管喇叭口
      ctx.fillStyle = skin.earInner;
      ctx.beginPath();
      ctx.ellipse(31, -1, 3.2, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 圆眼睛（眩晕时打叉）
      if (state.dizzy) {
        ctx.strokeStyle = skin.eyeColor;
        ctx.lineWidth = 2.2;
        for (const ex of [-4, 8]) {
          ctx.beginPath();
          ctx.moveTo(ex - 3, -13);
          ctx.lineTo(ex + 3, -7);
          ctx.moveTo(ex + 3, -13);
          ctx.lineTo(ex - 3, -7);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = skin.eyeColor;
        ctx.beginPath();
        ctx.arc(-4, -10, 3.2, 0, Math.PI * 2);
        ctx.arc(8, -10, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    // --- 闪电黄鼠（宝可梦皮卡丘风手作玩偶） ---
    if (skin.earStyle === 'pikachu') {
      const kick = Math.sin(time * 12) * 2;
      // 闪电折线尾巴
      ctx.save();
      ctx.translate(-16, 12);
      ctx.rotate(-0.18 + Math.sin(state.scarfWave) * 0.08);
      ctx.fillStyle = '#c88c24';
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-10, -4);
      ctx.lineTo(-7, -11);
      ctx.lineTo(-18, -17);
      ctx.lineTo(-13, -24);
      ctx.lineTo(-4, -16);
      ctx.lineTo(-6, -9);
      ctx.lineTo(2, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = skin.bodyFill;
      ctx.beginPath();
      ctx.moveTo(-7, -11);
      ctx.lineTo(-18, -17);
      ctx.lineTo(-13, -24);
      ctx.lineTo(-4, -16);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 长尖耳 + 标志黑耳尖
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.translate(dir * 10, -18);
        ctx.rotate(dir * 0.42);
        ctx.fillStyle = skin.bodyFill;
        ctx.strokeStyle = skin.outlineColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, -13, 5.2, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, -13, 5.2, 14, 0, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = skin.earInner;
        ctx.fillRect(-7, -28, 14, 11);
        ctx.restore();
        ctx.restore();
      }

      // 小脚与小手
      ctx.fillStyle = skin.bodyDark;
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(-10, 22 + kick, 7, 4.6, -0.2, 0, Math.PI * 2);
      ctx.ellipse(10, 22 - kick, 7, 4.6, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const armOff = state.armUp ? -10 : 0;
      ctx.fillStyle = skin.bodyFill;
      ctx.beginPath();
      ctx.ellipse(-20, 4 + armOff, 6, 4.5, 0.5, 0, Math.PI * 2);
      ctx.ellipse(20, 4 + armOff, 6, 4.5, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 明黄圆滚滚身体
      ctx.fillStyle = skin.bodyFill;
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 1, 21, 23, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 圆红腮红
      ctx.fillStyle = skin.blushColor;
      ctx.beginPath();
      ctx.arc(-10, -2, 5.2, 0, Math.PI * 2);
      ctx.arc(15, -2, 5.2, 0, Math.PI * 2);
      ctx.fill();

      // 眼睛与猫嘴微笑
      this.drawSimpleEyes(ctx, -4, 11, -10, skin.eyeColor, state.dizzy);
      ctx.fillStyle = '#332418';
      ctx.beginPath();
      ctx.ellipse(4, -7, 2.2, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#332418';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(1.5, -3.5, 2.8, 0.1, Math.PI - 0.1);
      ctx.arc(6.5, -3.5, 2.8, 0.1, Math.PI - 0.1);
      ctx.stroke();
      return;
    }

    // --- 粉红海星（派大星风） ---
    if (skin.earStyle === 'patrick') {
      const kick = Math.sin(time * 12) * 2;
      const armOff = state.armUp ? -9 : 0;
      ctx.fillStyle = skin.bodyFill;
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 1.8;

      // 尖尖五角海星身躯
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.quadraticCurveTo(14, -18, 17, 0);
      ctx.lineTo(29, -4 + armOff);
      ctx.quadraticCurveTo(32, 3 + armOff, 24, 9 + armOff);
      ctx.lineTo(18, 10);
      ctx.quadraticCurveTo(21, 20, 12, 24 - kick);
      ctx.lineTo(2, 24 - kick);
      ctx.lineTo(0, 18);
      ctx.lineTo(-2, 24 + kick);
      ctx.lineTo(-12, 24 + kick);
      ctx.quadraticCurveTo(-21, 20, -18, 10);
      ctx.lineTo(-24, 9 + armOff);
      ctx.quadraticCurveTo(-32, 3 + armOff, -29, -4 + armOff);
      ctx.lineTo(-17, 0);
      ctx.quadraticCurveTo(-14, -18, 0, -34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 经典荧光绿紫花纹沙滩短裤
      ctx.fillStyle = skin.scarfA;
      ctx.strokeStyle = '#3f6e2b';
      ctx.lineWidth = 1.6;
      roundRectPath(ctx, -19, 8, 38, 12, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = skin.scarfB;
      ctx.beginPath();
      ctx.arc(-10, 14, 3.2, 0, Math.PI * 2);
      ctx.arc(8, 15, 3, 0, Math.PI * 2);
      ctx.fill();

      // 粗黑弯眉与大圆眼
      ctx.strokeStyle = '#2d1c1d';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-9, -18);
      ctx.lineTo(-1, -16);
      ctx.moveTo(4, -16);
      ctx.lineTo(12, -18);
      ctx.stroke();
      if (state.dizzy) {
        this.drawSimpleEyes(ctx, -4, 7, -10, skin.eyeColor, true);
      } else {
        for (const ex of [-4, 7]) {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#2d1c1d';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.ellipse(ex, -10, 4.5, 5.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = skin.eyeColor;
          ctx.beginPath();
          ctx.arc(ex + 1, -10, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // 呆萌大笑嘴
      ctx.strokeStyle = '#6c2f34';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(2, -1, 6.2, 0.1, Math.PI - 0.1);
      ctx.stroke();
      return;
    }

    // --- 红帽水管工（马里奥风） ---
    if (skin.earStyle === 'mario') {
      const kick = Math.sin(time * 12) * 2;
      // 棕皮鞋
      ctx.fillStyle = '#6e4220';
      ctx.strokeStyle = '#3b210e';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(-9, 22 + kick, 7.5, 5, -0.1, 0, Math.PI * 2);
      ctx.ellipse(9, 22 - kick, 7.5, 5, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 白手套小手
      const armOff = state.armUp ? -11 : -1;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#5c5c5c';
      ctx.beginPath();
      ctx.arc(-21, 5 + armOff, 6.2, 0, Math.PI * 2);
      ctx.arc(21, 5 + armOff, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 红上衣 + 蓝背带裤身体
      ctx.fillStyle = skin.bellyFill;
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 1.6;
      roundRectPath(ctx, -17, 1, 34, 21, 9);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = skin.bodyFill;
      roundRectPath(ctx, -16, 7, 32, 16, 8);
      ctx.fill();
      ctx.fillRect(-12, 1, 6, 10);
      ctx.fillRect(6, 1, 6, 10);
      // 双金扣
      ctx.fillStyle = skin.scarfB;
      ctx.beginPath();
      ctx.arc(-9, 9, 2.7, 0, Math.PI * 2);
      ctx.arc(9, 9, 2.7, 0, Math.PI * 2);
      ctx.fill();

      // 圆圆头部
      ctx.fillStyle = skin.muzzleFill;
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -10, 16.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 标志大红帽 + 白圆徽章 M
      ctx.fillStyle = skin.scarfA;
      ctx.beginPath();
      ctx.arc(0, -14, 17, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      roundRectPath(ctx, -16, -18, 39, 6.5, 3.2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(3, -23, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = skin.scarfA;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-0.5, -20.5);
      ctx.lineTo(-0.5, -25.5);
      ctx.lineTo(3, -22);
      ctx.lineTo(6.5, -25.5);
      ctx.lineTo(6.5, -20.5);
      ctx.stroke();

      // 眼睛、浓密波浪八字胡与大圆鼻
      this.drawSimpleEyes(ctx, -4, 9, -11, skin.eyeColor, state.dizzy);
      ctx.fillStyle = '#4a2b16';
      ctx.beginPath();
      ctx.ellipse(-1, -2.5, 7, 3.8, -0.15, 0, Math.PI * 2);
      ctx.ellipse(9, -2.5, 7, 3.8, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = skin.muzzleFill;
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(6, -6.5, 5.5, 4.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return;
    }

    // --- 机灵小棕鼠（杰瑞风） ---
    if (skin.earStyle === 'jerry') {
      const kick = Math.sin(time * 12) * 2;
      // 细长尾巴
      ctx.strokeStyle = skin.bodyDark;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-16, 14);
      ctx.quadraticCurveTo(-30, 8, -26, -6);
      ctx.stroke();

      // 超大圆润粉内鼠耳
      for (const dir of [-1, 1]) {
        ctx.fillStyle = skin.bodyFill;
        ctx.strokeStyle = skin.outlineColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(dir * 17, -21, 12.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = skin.earInner;
        ctx.beginPath();
        ctx.arc(dir * 17, -21, 7.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // 身体
      ctx.fillStyle = skin.bodyDark;
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(-9, 22 + kick, 7, 4.5, -0.2, 0, Math.PI * 2);
      ctx.ellipse(9, 22 - kick, 7, 4.5, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = skin.bodyFill;
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 1, 20, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 浅米肚皮
      ctx.fillStyle = skin.bellyFill;
      ctx.beginPath();
      ctx.ellipse(2, 10, 12, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      // 脸部 + 胡须
      ctx.fillStyle = skin.muzzleFill;
      ctx.beginPath();
      ctx.ellipse(3, -5, 11, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      this.drawSimpleEyes(ctx, -4, 10, -11, skin.eyeColor, state.dizzy);
      ctx.fillStyle = '#2d1e17';
      ctx.beginPath();
      ctx.ellipse(6, -7, 3.2, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 1.2;
      for (const wy of [-5, -2]) {
        ctx.beginPath();
        ctx.moveTo(-6, wy);
        ctx.lineTo(-18, wy - 1);
        ctx.moveTo(14, wy);
        ctx.lineTo(25, wy - 1);
        ctx.stroke();
      }
      return;
    }

    // --- 蓝灰大猫（汤姆风） ---
    if (skin.earStyle === 'tom') {
      const kick = Math.sin(time * 12) * 2;
      // 翘尾巴
      ctx.strokeStyle = skin.bodyFill;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-16, 13);
      ctx.quadraticCurveTo(-31, 6, -27, -10);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-27, -10, 3.8, 0, Math.PI * 2);
      ctx.fill();

      // 尖尖猫耳
      for (const dir of [-1, 1]) {
        ctx.fillStyle = skin.bodyFill;
        ctx.strokeStyle = skin.outlineColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(dir * 7, -17);
        ctx.lineTo(dir * 20, -34);
        ctx.lineTo(dir * 21, -11);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = skin.earInner;
        ctx.beginPath();
        ctx.moveTo(dir * 11, -17);
        ctx.lineTo(dir * 18, -28);
        ctx.lineTo(dir * 18, -13);
        ctx.closePath();
        ctx.fill();
      }

      // 白手套脚 & 手
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(-9, 22 + kick, 7.5, 4.8, -0.15, 0, Math.PI * 2);
      ctx.ellipse(9, 22 - kick, 7.5, 4.8, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const armOff = state.armUp ? -10 : 0;
      ctx.beginPath();
      ctx.arc(-21, 5 + armOff, 6, 0, Math.PI * 2);
      ctx.arc(21, 5 + armOff, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 蓝灰身体
      ctx.fillStyle = skin.bodyFill;
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 1, 21, 23, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 白胸毛 + 白脸颊
      ctx.fillStyle = skin.bellyFill;
      ctx.beginPath();
      ctx.ellipse(2, 11, 13, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(3, -5, 14, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // 亮黄绿猫眼
      if (state.dizzy) {
        this.drawSimpleEyes(ctx, -4, 10, -11, skin.eyeColor, true);
      } else {
        for (const ex of [-4, 10]) {
          ctx.fillStyle = '#f2e06b';
          ctx.strokeStyle = '#3f4e61';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.ellipse(ex, -11, 4.6, 5.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#1b3d2b';
          ctx.beginPath();
          ctx.ellipse(ex + 0.8, -11, 2.2, 3.4, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // 粉鼻头 + 胡须
      ctx.fillStyle = '#df8d96';
      ctx.beginPath();
      ctx.ellipse(5, -6, 3.4, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 1.2;
      for (const wy of [-4, -1]) {
        ctx.beginPath();
        ctx.moveTo(-7, wy);
        ctx.lineTo(-19, wy - 1);
        ctx.moveTo(15, wy);
        ctx.lineTo(26, wy - 1);
        ctx.stroke();
      }
      return;
    }

    // --- 水蓝小龟（杰尼龟风） ---
    if (skin.earStyle === 'squirtle') {
      const kick = Math.sin(time * 12) * 2;
      // 棕壳边缘（露在两侧与后背）
      ctx.fillStyle = skin.earInner;
      ctx.strokeStyle = '#5c381f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(-6, 5, 22, 20, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 卷卷水蓝小尾巴
      ctx.fillStyle = skin.bodyFill;
      ctx.strokeStyle = skin.outlineColor;
      ctx.beginPath();
      ctx.arc(-25, 11, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 小脚与小手
      ctx.fillStyle = skin.bodyDark;
      ctx.beginPath();
      ctx.ellipse(-9, 22 + kick, 6.8, 4.8, -0.2, 0, Math.PI * 2);
      ctx.ellipse(9, 22 - kick, 6.8, 4.8, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const armOff = state.armUp ? -10 : 0;
      ctx.fillStyle = skin.bodyFill;
      ctx.beginPath();
      ctx.ellipse(21, 5 + armOff, 6.5, 4.6, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 奶油腹甲
      ctx.fillStyle = skin.bellyFill;
      ctx.strokeStyle = '#b08f54';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(4, 9, 15, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-8, 9);
      ctx.lineTo(16, 9);
      ctx.moveTo(4, -4);
      ctx.lineTo(4, 22);
      ctx.stroke();

      // 圆滚滚水蓝头
      ctx.fillStyle = skin.bodyFill;
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(2, -10, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      this.drawSimpleEyes(ctx, -3, 11, -11, skin.eyeColor, state.dizzy);
      ctx.fillStyle = skin.blushColor;
      ctx.beginPath();
      ctx.ellipse(-9, -4, 3.8, 2.2, 0, 0, Math.PI * 2);
      ctx.ellipse(15, -4, 3.8, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(4, -5, 5.2, 0.12, Math.PI - 0.12);
      ctx.stroke();
      return;
    }

    // --- 手工毛毡 / 黏土 / 折纸角色家族 ---
    const wave = Math.sin(state.scarfWave) * 5;
    ctx.save();
    ctx.translate(-14, 8);
    ctx.rotate(0.28 + wave * 0.03);
    ctx.fillStyle = skin.scarfA;
    roundRectPath(ctx, -20, -4, 22, 9, 4);
    ctx.fill();
    ctx.fillStyle = skin.scarfB;
    ctx.fillRect(-15, -4, 4, 9);
    ctx.fillRect(-7, -4, 4, 9);
    ctx.strokeStyle = skin.scarfA;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-20, -2);
    ctx.lineTo(-25, -4);
    ctx.moveTo(-20, 1);
    ctx.lineTo(-26, 1);
    ctx.moveTo(-20, 4);
    ctx.lineTo(-25, 6);
    ctx.stroke();
    ctx.restore();

    // 小脚丫
    const kick = Math.sin(time * 12) * 2;
    ctx.fillStyle = skin.bodyDark;
    ctx.strokeStyle = skin.outlineColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(-10, 22 + kick, 7, 5, -0.2, 0, Math.PI * 2);
    ctx.ellipse(10, 22 - kick, 7, 5, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 小手
    const armOffset = state.armUp ? -12 : -2;
    ctx.fillStyle = skin.bodyFill;
    ctx.beginPath();
    ctx.ellipse(-22, 4 + armOffset, 7, 5, 0.65, 0, Math.PI * 2);
    ctx.ellipse(22, 4 + armOffset, 7, 5, -0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 耳朵 / 头顶特征
    if (skin.earStyle === 'bear') {
      for (const dir of [-1, 1]) {
        ctx.fillStyle = skin.bodyFill;
        ctx.strokeStyle = skin.outlineColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(dir * 16, -21, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = skin.earInner;
        ctx.beginPath();
        ctx.arc(dir * 16, -21, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (skin.earStyle === 'fox') {
      for (const dir of [-1, 1]) {
        ctx.fillStyle = skin.bodyFill;
        ctx.strokeStyle = skin.outlineColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(dir * 6, -18);
        ctx.lineTo(dir * 22, -36);
        ctx.lineTo(dir * 23, -12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = skin.earInner;
        ctx.beginPath();
        ctx.moveTo(dir * 11, -18);
        ctx.lineTo(dir * 19, -29);
        ctx.lineTo(dir * 20, -14);
        ctx.closePath();
        ctx.fill();
      }
    } else if (skin.earStyle === 'bunny') {
      const wiggle = Math.sin(time * 7) * 0.08;
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.translate(dir * 10, -21);
        ctx.rotate(dir * (0.18 + wiggle));
        ctx.fillStyle = skin.bodyFill;
        ctx.strokeStyle = skin.outlineColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, -15, 6.2, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = skin.earInner;
        ctx.beginPath();
        ctx.ellipse(0, -14, 3.2, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (skin.earStyle === 'frog') {
      // 青蛙头顶凸起大圆眼眶
      for (const dir of [-1, 1]) {
        ctx.fillStyle = skin.bodyFill;
        ctx.strokeStyle = skin.outlineColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(dir * 12, -21, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      // 企鹅头顶绒毛
      ctx.fillStyle = skin.bodyDark;
      ctx.beginPath();
      ctx.moveTo(-4, -24);
      ctx.lineTo(0, -33);
      ctx.lineTo(5, -24);
      ctx.closePath();
      ctx.fill();
    }

    // 圆滚滚毛毡身体
    ctx.fillStyle = skin.bodyFill;
    ctx.strokeStyle = skin.outlineColor;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 1, 22, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 肚皮补丁
    ctx.fillStyle = skin.bellyFill;
    ctx.beginPath();
    ctx.ellipse(2, 10, 13, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // 折纸青蛙轻微折痕三角形
    if (skin.earStyle === 'frog') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-18, -4);
      ctx.lineTo(0, 4);
      ctx.lineTo(18, -4);
      ctx.stroke();
    } else {
      // 锁边缝线细节
      ctx.save();
      ctx.strokeStyle = skin.stitchColor;
      ctx.lineWidth = 1.3;
      ctx.setLineDash([3.5, 3]);
      ctx.beginPath();
      ctx.ellipse(0, 1, 18.5, 20.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 围巾项圈
    ctx.fillStyle = skin.scarfA;
    roundRectPath(ctx, -19, 3, 38, 7, 3.5);
    ctx.fill();
    ctx.fillStyle = skin.scarfB;
    ctx.fillRect(-10, 3, 4.5, 7);
    ctx.fillRect(0, 3, 4.5, 7);
    ctx.fillRect(10, 3, 4.5, 7);

    // 脸部口鼻区
    if (skin.earStyle === 'penguin') {
      ctx.fillStyle = skin.muzzleFill;
      ctx.strokeStyle = '#c88322';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-4, -5);
      ctx.lineTo(10, -2);
      ctx.lineTo(-4, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (skin.earStyle === 'frog') {
      ctx.strokeStyle = skin.outlineColor;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(3, -4, 7.5, 0.15, Math.PI - 0.15);
      ctx.stroke();
    } else {
      ctx.fillStyle = skin.muzzleFill;
      ctx.beginPath();
      ctx.ellipse(4, -5, 10, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = skin.earStyle === 'bunny' ? '#e59aa5' : '#2d1e17';
      ctx.beginPath();
      ctx.ellipse(6, -7, 3.2, 2.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2d1e17';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(3.5, -3.5, 2.6, 0, Math.PI);
      ctx.arc(8.5, -3.5, 2.6, 0, Math.PI);
      ctx.stroke();
    }

    // 腮红
    ctx.fillStyle = skin.blushColor;
    ctx.beginPath();
    ctx.ellipse(-9, -4, 4, 2.5, 0, 0, Math.PI * 2);
    ctx.ellipse(15, -4, 4, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 眼睛
    const eyeY = skin.earStyle === 'frog' ? -20 : -11;
    const eyePositions = skin.earStyle === 'frog' ? [-12, 12] : [-5, 11];
    if (state.dizzy) {
      ctx.strokeStyle = skin.eyeColor;
      ctx.lineWidth = 2.2;
      for (const ex of eyePositions) {
        ctx.beginPath();
        ctx.moveTo(ex - 3.5, eyeY - 3.5);
        ctx.lineTo(ex + 3.5, eyeY + 3.5);
        ctx.moveTo(ex + 3.5, eyeY - 3.5);
        ctx.lineTo(ex - 3.5, eyeY + 3.5);
        ctx.stroke();
      }
    } else {
      for (const ex of eyePositions) {
        if (skin.earStyle === 'frog') {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ex, eyeY, 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = skin.eyeColor;
        ctx.beginPath();
        ctx.arc(ex, eyeY, skin.earStyle === 'frog' ? 3.4 : 3.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 1.1, eyeY - 1.3, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawSimpleEyes(
    ctx: CanvasRenderingContext2D,
    leftX: number,
    rightX: number,
    eyeY: number,
    eyeColor: string,
    dizzy: boolean
  ): void {
    if (dizzy) {
      ctx.strokeStyle = eyeColor;
      ctx.lineWidth = 2.2;
      for (const ex of [leftX, rightX]) {
        ctx.beginPath();
        ctx.moveTo(ex - 3.2, eyeY - 3.2);
        ctx.lineTo(ex + 3.2, eyeY + 3.2);
        ctx.moveTo(ex + 3.2, eyeY - 3.2);
        ctx.lineTo(ex - 3.2, eyeY + 3.2);
        ctx.stroke();
      }
      return;
    }
    for (const ex of [leftX, rightX]) {
      ctx.fillStyle = eyeColor;
      ctx.beginPath();
      ctx.arc(ex, eyeY, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 1.1, eyeY - 1.2, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** 绘制简洁可爱的喇叭图标（用于左上角小静音开关） */
  drawSpeakerIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, enabled: boolean, color: string): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7, -3);
    ctx.lineTo(-3, -3);
    ctx.lineTo(2, -7);
    ctx.lineTo(2, 7);
    ctx.lineTo(-3, 3);
    ctx.lineTo(-7, 3);
    ctx.closePath();
    ctx.fill();
    if (enabled) {
      ctx.beginPath();
      ctx.arc(2.5, 0, 4.5, -0.7, 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(2.5, 0, 7.6, -0.65, 0.65);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(5, -3.5);
      ctx.lineTo(10, 3.5);
      ctx.moveTo(10, -3.5);
      ctx.lineTo(5, 3.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, game: GameEngine): void {
    for (let i = 0; i < game.particles.length; i++) {
      const pt = game.particles[i];
      const alpha = 1 - pt.life / pt.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      if (pt.kind === 'puff') {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(0, 0, pt.size * (0.8 + (1 - alpha) * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.kind === 'star') {
        this.drawPaperStar(ctx, 0, 0, pt.size, 0, pt.color, 'rgba(0,0,0,0)');
      } else {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-pt.size * 0.6, 0);
        ctx.quadraticCurveTo(0, -4, pt.size * 0.6, 0);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawFloats(ctx: CanvasRenderingContext2D, game: GameEngine, fontFamily: string): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < game.floats.length; i++) {
      const fl = game.floats[i];
      const alpha = Math.max(0, 1 - fl.life / fl.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(18 * fl.scale)}px ${fontFamily}`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(72, 48, 28, 0.55)';
      ctx.strokeText(fl.text, fl.x, fl.y);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fl.y);
      ctx.restore();
    }
  }

  private drawHud(
    ctx: CanvasRenderingContext2D,
    game: GameEngine,
    theme: ThemeSkin,
    vp: RenderViewport,
    stageName: string
  ): void {
    const topY = Math.max(vp.visibleTop + 14, vp.safeTop + 8);

    this.drawStitchedTag(ctx, 16, topY, 92, 42, theme);
    this.drawPaperStar(ctx, 38, topY + 21, 9, -0.1, theme.starColor, 'rgba(0,0,0,0)', theme.starEdge);
    ctx.fillStyle = theme.tagText;
    ctx.font = `800 18px ${vp.fontFamily}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(game.starsRun), 54, topY + 22);

    const scoreW = 132;
    const scoreX = WORLD_W - scoreW - 16;
    this.drawStitchedTag(ctx, scoreX, topY, scoreW, 46, theme, true);
    ctx.fillStyle = theme.tagText;
    ctx.font = `800 26px ${vp.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatScore(game.score), scoreX + scoreW * 0.5, topY + 24);

    // 高度层小徽章（游玩中显示当前大气层名）
    let barY = topY + 54;
    if (game.mode === 'playing' && stageName) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 249, 238, 0.85)';
      roundRectPath(ctx, scoreX + 34, barY, scoreW - 34, 18, 9);
      ctx.fill();
      ctx.fillStyle = theme.tagSubText;
      ctx.font = `700 10px ${vp.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.fillText(stageName, scoreX + 34 + (scoreW - 34) * 0.5, barY + 9.5);
      ctx.restore();
      barY += 22;
    }

    if (game.player.planeTimer > 0) {
      this.drawMiniBar(ctx, scoreX, barY, scoreW, game.player.planeTimer / 2.6, '#f6f2e8', '#e27456', '纸飞机', vp.fontFamily);
      barY += 22;
    }
    if (game.player.magnetTimer > 0) {
      this.drawMiniBar(ctx, scoreX, barY, scoreW, game.player.magnetTimer / 8.0, '#d8f3ee', '#5ba395', '磁铁中', vp.fontFamily);
    }
  }

  private drawMiniBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    ratio: number,
    bg: string,
    fill: string,
    label: string,
    fontFamily: string
  ): void {
    const h = 16;
    ctx.fillStyle = bg;
    roundRectPath(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.fillStyle = fill;
    roundRectPath(ctx, x + 2, y + 2, Math.max(8, (w - 4) * Math.max(0, Math.min(1, ratio))), h - 4, 6);
    ctx.fill();
    ctx.fillStyle = '#3d2d1d';
    ctx.font = `700 10px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w * 0.5, y + h * 0.5 + 0.5);
  }

  drawStitchedTag(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    theme: ThemeSkin,
    withPin = false
  ): void {
    ctx.fillStyle = theme.shadowColor;
    roundRectPath(ctx, x + 2, y + 4, w, h, 10);
    ctx.fill();

    ctx.fillStyle = theme.tagBg;
    ctx.strokeStyle = theme.tagBorder;
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.strokeStyle = theme.tagStitch;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4.5, 3.5]);
    roundRectPath(ctx, x + 5, y + 5, w - 10, h - 10, 7);
    ctx.stroke();
    ctx.restore();

    if (withPin) {
      ctx.fillStyle = theme.pinColor;
      ctx.beginPath();
      ctx.arc(x + w - 14, y + 10, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.arc(x + w - 15, y + 9, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawFeltButton(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    bg: string,
    shadowColor: string,
    textColor: string,
    fontFamily: string,
    fontSize = 18,
    pressed = false
  ): void {
    const dy = pressed ? 3 : 0;
    const r = Math.min(h * 0.5, 22);

    ctx.fillStyle = shadowColor;
    roundRectPath(ctx, x, y + 4, w, h, r);
    ctx.fill();

    ctx.fillStyle = bg;
    roundRectPath(ctx, x, y + dy, w, h, r);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    roundRectPath(ctx, x + 8, y + dy + 4, w - 16, Math.max(6, h * 0.24), 6);
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 248, 232, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4.5, 3.5]);
    roundRectPath(ctx, x + 5, y + dy + 5, w - 10, h - 10, Math.max(4, r - 4));
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = textColor;
    ctx.font = `800 ${fontSize}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w * 0.5, y + dy + h * 0.5 + 1);
  }

  /**
   * 醒目金色「全民排行」入口按钮（呼吸微光 + 斜向扫光 + 奖杯图标 + 冲榜角标）
   */
  drawRankCtaButton(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    time: number,
    fontFamily: string,
    pressed = false
  ): void {
    const dy = pressed ? 2.5 : 0;
    const r = h * 0.5;
    const pulse = 0.5 + 0.5 * Math.sin(time * 3.4);

    // 柔和金色呼吸外光晕
    ctx.save();
    ctx.globalAlpha = 0.22 + pulse * 0.22;
    ctx.fillStyle = '#ffe56b';
    roundRectPath(ctx, x - 4, y + dy - 4, w + 8, h + 10, r + 4);
    ctx.fill();
    ctx.restore();

    // 立体深焦糖底座
    ctx.fillStyle = '#c26d0f';
    roundRectPath(ctx, x, y + 4, w, h, r);
    ctx.fill();

    // 暖阳金色渐变主体
    const grad = ctx.createLinearGradient(x, y + dy, x, y + dy + h);
    grad.addColorStop(0, '#ffe470');
    grad.addColorStop(0.55, '#ffc93c');
    grad.addColorStop(1, '#f5a623');
    ctx.fillStyle = grad;
    roundRectPath(ctx, x, y + dy, w, h, r);
    ctx.fill();

    // 裁剪斜向扫光动画
    ctx.save();
    roundRectPath(ctx, x, y + dy, w, h, r);
    ctx.clip();
    const sweepT = (time * 0.42) % 2.4;
    if (sweepT < 1.0) {
      const sx = x - 40 + sweepT * (w + 80);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.beginPath();
      ctx.moveTo(sx, y + dy - 6);
      ctx.lineTo(sx + 26, y + dy - 6);
      ctx.lineTo(sx + 4, y + dy + h + 6);
      ctx.lineTo(sx - 22, y + dy + h + 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 奶油白内缝线描边
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 251, 236, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4.5, 3]);
    roundRectPath(ctx, x + 4.5, y + dy + 4.5, w - 9, h - 9, r - 4);
    ctx.stroke();
    ctx.restore();

    // 左侧精致矢量奖杯图标
    const tx = x + 30;
    const ty = y + dy + h * 0.5;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.strokeStyle = '#7a3d00';
    ctx.lineWidth = 1.8;
    ctx.fillStyle = '#fff3b8';
    // 双耳
    ctx.beginPath();
    ctx.arc(-7.5, -3.5, 3.8, Math.PI * 0.5, Math.PI * 1.55);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(7.5, -3.5, 3.8, -Math.PI * 0.55, Math.PI * 0.5);
    ctx.stroke();
    // 杯身
    ctx.beginPath();
    ctx.moveTo(-6.5, -8.5);
    ctx.lineTo(6.5, -8.5);
    ctx.lineTo(5.2, -0.5);
    ctx.quadraticCurveTo(0, 4.2, -5.2, -0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 杯柱与底座
    ctx.fillStyle = '#8e4800';
    ctx.fillRect(-1.8, 3, 3.6, 4);
    roundRectPath(ctx, -6, 6.5, 12, 3.2, 1.5);
    ctx.fill();
    // 高光点
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(-2.5, -5.2, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 中央深棕粗体文案
    ctx.fillStyle = '#5c2f00';
    ctx.font = `900 ${Math.round(h * 0.41)}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w * 0.5 + 6, y + dy + h * 0.5 + 1);

    // 右侧小箭头 ›
    ctx.strokeStyle = '#7a3d00';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x + w - 22, y + dy + h * 0.5 - 5);
    ctx.lineTo(x + w - 16, y + dy + h * 0.5);
    ctx.lineTo(x + w - 22, y + dy + h * 0.5 + 5);
    ctx.stroke();

    // 右上角珊瑚红「冲榜」小徽标
    const badgeW = 36;
    const badgeH = 18;
    const bx = x + w - badgeW - 6;
    const by = y + dy - 9;
    ctx.fillStyle = '#eb5241';
    ctx.strokeStyle = '#fffaf0';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, bx, by, badgeW, badgeH, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 10px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('冲榜', bx + badgeW * 0.5, by + badgeH * 0.5 + 0.5);
  }

  /**
   * 清新天蓝「好友榜」按钮（双人剪影矢量图标 + 奶油白缝线描边）
   */
  drawFriendRankButton(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    fontFamily: string,
    pressed = false
  ): void {
    const dy = pressed ? 2.5 : 0;
    const r = h * 0.5;

    ctx.fillStyle = '#1a61a8';
    roundRectPath(ctx, x, y + 4, w, h, r);
    ctx.fill();

    const grad = ctx.createLinearGradient(x, y + dy, x, y + dy + h);
    grad.addColorStop(0, '#62c6f8');
    grad.addColorStop(0.55, '#3aa5ea');
    grad.addColorStop(1, '#2c8ee0');
    ctx.fillStyle = grad;
    roundRectPath(ctx, x, y + dy, w, h, r);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    roundRectPath(ctx, x + 8, y + dy + 4, w - 16, Math.max(6, h * 0.22), 6);
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 251, 240, 0.78)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4.5, 3]);
    roundRectPath(ctx, x + 4.5, y + dy + 4.5, w - 9, h - 9, r - 4);
    ctx.stroke();
    ctx.restore();

    // 左侧双人剪影图标
    const ix = x + 26;
    const iy = y + dy + h * 0.5;
    ctx.save();
    ctx.translate(ix, iy);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.arc(5, -5, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(5, 5.5, 5.5, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-2.5, -4, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-2.5, 7, 6.6, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(h * 0.38)}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w * 0.5 + 10, y + dy + h * 0.5 + 1);
  }

  /**
   * 温暖珊瑚粉「赞赏」胶囊按钮（左侧矢量爱心图标 + 奶油白缝线描边）
   */
  drawRewardButton(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    fontFamily: string,
    pressed = false
  ): void {
    const dy = pressed ? 2 : 0;
    const r = h * 0.5;

    ctx.fillStyle = '#b32e3c';
    roundRectPath(ctx, x, y + 3.5, w, h, r);
    ctx.fill();

    const grad = ctx.createLinearGradient(x, y + dy, x, y + dy + h);
    grad.addColorStop(0, '#ff8882');
    grad.addColorStop(0.55, '#f26269');
    grad.addColorStop(1, '#e84f5b');
    ctx.fillStyle = grad;
    roundRectPath(ctx, x, y + dy, w, h, r);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    roundRectPath(ctx, x + 7, y + dy + 3.5, w - 14, Math.max(5, h * 0.22), 5);
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 248, 240, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    roundRectPath(ctx, x + 4, y + dy + 4, w - 8, h - 8, r - 3.5);
    ctx.stroke();
    ctx.restore();

    // 左侧精致矢量爱心
    const hx = x + 17;
    const hy = y + dy + h * 0.5 + 0.5;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.fillStyle = '#fff5e6';
    ctx.beginPath();
    ctx.moveTo(0, 5.2);
    ctx.bezierCurveTo(-7, 1, -7.2, -5.8, -3.2, -6.2);
    ctx.bezierCurveTo(-1.1, -6.4, 0, -4.6, 0, -3.6);
    ctx.bezierCurveTo(0, -4.6, 1.1, -6.4, 3.2, -6.2);
    ctx.bezierCurveTo(7.2, -5.8, 7, 1, 0, 5.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#fffaf4';
    ctx.font = `900 ${Math.round(h * 0.36)}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w * 0.5 + 8, y + dy + h * 0.5 + 0.5);
  }
}
