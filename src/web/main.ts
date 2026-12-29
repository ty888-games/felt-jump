import { SoundEngine } from '../audio/SoundEngine';
import { BEST_SCORE_KEY, GameEngine, TOTAL_STARS_KEY, WORLD_W } from '../game/GameEngine';
import { formatScore, pointInRect } from '../game/math';
import type { HitRect } from '../game/types';
import { platform, type PkChallengeSnapshot } from '../platform/PlatformAdapter';
import { assetLoader } from '../render/AssetLoader';
import { FeltRenderer } from '../render/FeltRenderer';
import { CHAR_STORAGE_KEY, skinManager, THEME_STORAGE_KEY } from '../skins/registry';
import { generateResultPoster } from '../ui/PosterGenerator';
import { RankBoardView } from '../ui/RankBoardView';
import { WardrobeView } from '../ui/WardrobeView';

const FONT_FAMILY = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

const stageEl = document.getElementById('stage') as HTMLDivElement;
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d');
if (!ctx) throw new Error('Canvas 2D context unavailable');
const context: CanvasRenderingContext2D = ctx;

const sound = new SoundEngine();
const renderer = new FeltRenderer();
const wardrobe = new WardrobeView();
const rankBoard = new RankBoardView();

let cachedPosterUrl = '';
let statusTip = '';
let statusTipTimer = 0;
let pkChallenge: PkChallengeSnapshot | null = null;

function showStatusTip(msg: string): void {
  statusTip = msg;
  statusTipTimer = 2.6;
}

const game = new GameEngine({
  onSound: (key) => sound.play(key),
  onVibrate: (kind) => platform.vibrate(kind),
  onScore: (score, best, isNewBest) => {
    platform.setCloseRetention(platform.canRewardAuthor());
    const stageName = renderer.sampleAltitude(skinManager.getTheme(), game.maxHeight).stageName;
    cachedPosterUrl = generateResultPoster(renderer, {
      score,
      bestScore: best,
      starsRun: game.starsRun,
      stageName,
      isNewBest,
      fontFamily: FONT_FAMILY,
    });
    platform.preparePosterTempFile(cachedPosterUrl);
    void platform.submitXhsScore(score);
    void platform.submitXhsFriendRankScore(score);
  },
});

let canvasW = 420;
let canvasH = 910;
let dpr = 1;
let topBarCss = 0;
let safeTopCss = 0;
let safeBottomCss = 0;
let xhsTopBarInset = 0;
let xhsSafeInsetTop = 0;
let xhsSafeInsetBottom = 0;
let paused = false;

const safeProbeEl = document.getElementById('safe-probe') as HTMLDivElement | null;

function isIosTallScreen(): boolean {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  return isIOS && window.innerWidth < 600 && window.innerHeight >= 760;
}

function updateSafeInsets(): void {
  if (window.innerWidth >= 600) {
    topBarCss = 0;
    safeTopCss = 0;
    safeBottomCss = 0;
    return;
  }
  let cssTop = 0;
  let cssBottom = 0;
  if (safeProbeEl) {
    const cs = window.getComputedStyle(safeProbeEl);
    cssTop = parseFloat(cs.paddingTop) || 0;
    cssBottom = parseFloat(cs.paddingBottom) || 0;
  }
  const tall = isIosTallScreen();
  if (platform.isXhs) {
    // 左上角操作行与小红书右侧胶囊齐平，局内 HUD/标题/弹窗避开胶囊底部
    topBarCss = xhsTopBarInset > 0 ? xhsTopBarInset : cssTop > 0 ? cssTop + 4 : tall ? 56 : 16;
    safeTopCss = Math.max(xhsSafeInsetTop, topBarCss + 42, tall ? 100 : 62);
    safeBottomCss = Math.max(xhsSafeInsetBottom, cssBottom, tall ? 24 : 8);
  } else {
    topBarCss = cssTop > 0 ? cssTop + 6 : tall ? 52 : 8;
    safeTopCss = topBarCss;
    safeBottomCss = Math.max(cssBottom, tall ? 24 : 0);
  }
}
let rafId: number | null = null;
let lastTime = performance.now();

// 交互按钮命中矩形（世界坐标）
type ButtonId = '' | 'play' | 'role' | 'bg' | 'sound' | 'reward' | 'rank' | 'friendRank' | 'save' | 'note' | 'pk';
let btnPlay: HitRect = { x: 0, y: 0, w: 0, h: 0 };
let btnRole: HitRect = { x: 0, y: 0, w: 0, h: 0 };
let btnBg: HitRect = { x: 0, y: 0, w: 0, h: 0 };
let btnSound: HitRect = { x: 0, y: 0, w: 0, h: 0 };
let btnReward: HitRect = { x: 0, y: 0, w: 0, h: 0 };
let btnRank: HitRect = { x: 0, y: 0, w: 0, h: 0 };
let btnFriendRank: HitRect = { x: 0, y: 0, w: 0, h: 0 };
let btnSave: HitRect = { x: 0, y: 0, w: 0, h: 0 };
let btnNote: HitRect = { x: 0, y: 0, w: 0, h: 0 };
let btnPk: HitRect = { x: 0, y: 0, w: 0, h: 0 };
let pressedBtn: ButtonId = '';

// 拖动/键盘控制状态
const keys = { left: false, right: false };
let pointerId: number | null = null;
let pointerStartX = 0;
let pointerStartY = 0;
let pointerStartTime = 0;
let pointerStartPlayerX = WORLD_W * 0.5;
let pointerMoved = false;
let pointerBtn: ButtonId = '';

function updateStageLayout(): void {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const isWide = vw >= 600 && vh >= 600 && vw / vh > 0.72;
  if (isWide) {
    const h = Math.max(480, Math.min(vh - 28, 960));
    const w = Math.round((h * 9) / 16);
    stageEl.style.width = `${w}px`;
    stageEl.style.height = `${h}px`;
  } else {
    stageEl.style.width = '100%';
    stageEl.style.height = '100%';
  }

  const rect = stageEl.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvasW = Math.max(1, Math.round(rect.width * dpr));
  canvasH = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== canvasW) canvas.width = canvasW;
  if (canvas.height !== canvasH) canvas.height = canvasH;
  updateSafeInsets();
}

function getViewport() {
  const vp = renderer.computeViewport(canvasW, canvasH, FONT_FAMILY, safeTopCss * dpr, safeBottomCss * dpr);
  game.setVisibleBounds(vp.visibleTop, vp.visibleBottom);
  return vp;
}

function clientToWorld(clientX: number, clientY: number): { x: number; y: number } {
  const r = canvas.getBoundingClientRect();
  const vp = getViewport();
  const px = (clientX - r.left) * (canvasW / Math.max(1, r.width));
  const py = (clientY - r.top) * (canvasH / Math.max(1, r.height));
  return {
    x: (px - vp.offsetX) / vp.scale,
    y: (py - vp.offsetY) / vp.scale,
  };
}

function getWardrobeBounds(vp: { safeTop: number; safeBottom: number; visibleTop: number; visibleBottom: number }) {
  const topY = Math.max(vp.visibleTop + 58, vp.safeTop + 8);
  const bottomY = Math.min(vp.visibleBottom - 10, vp.safeBottom - 10);
  return {
    x: 0,
    y: topY,
    w: WORLD_W,
    h: Math.max(380, bottomY - topY),
    fontFamily: FONT_FAMILY,
    uiScale: 1,
  };
}

function computeUiRects(vp: {
  scale: number;
  safeTop: number;
  safeBottom: number;
  visibleTop: number;
  visibleBottom: number;
}): void {
  const topBarY = vp.visibleTop + Math.max(12, (topBarCss * dpr) / Math.max(vp.scale, 0.001));
  const hudTopY = Math.max(vp.visibleTop + 14, vp.safeTop + 8);

  // 左上角：与小红书右侧胶囊水平齐平的双入口 + 静音 + 赞赏（右端 x=266，距右侧胶囊留足间距）
  btnRole = { x: 16, y: topBarY, w: 64, h: 36 };
  btnBg = { x: 86, y: topBarY, w: 64, h: 36 };
  btnSound = { x: 156, y: topBarY, w: 38, h: 36 };
  btnReward = { x: 200, y: topBarY, w: 66, h: 36 };

  // 主行动按钮放在底部安全区上方，避开 iPhone Home 指示条
  const playW = 240;
  const playH = 58;
  const playY = Math.min(vp.visibleBottom - 114, vp.safeBottom - 114);
  btnPlay = { x: (WORLD_W - playW) * 0.5, y: playY, w: playW, h: playH };

  // 「全民排行」金色醒目入口 + 9.61+ 原生「好友榜」（仅小红书且可用时展示）
  const hasFriend = platform.canShowFriendRank();
  const rankRowY = game.mode === 'over' ? hudTopY + 72 + 124 : playY - 56;
  const rankH = game.mode === 'over' ? 40 : 44;
  if (hasFriend) {
    const rw = 162;
    const fw = 122;
    const gap = 10;
    const sx = (WORLD_W - (rw + fw + gap)) * 0.5;
    btnRank = { x: sx, y: rankRowY, w: rw, h: rankH };
    btnFriendRank = { x: sx + rw + gap, y: rankRowY, w: fw, h: rankH };
  } else {
    btnRank = { x: (WORLD_W - 190) * 0.5, y: rankRowY, w: 190, h: rankH };
    btnFriendRank = { x: 0, y: 0, w: 0, h: 0 };
  }

  // 结算态平台差异化快捷操作条
  const actionY = playY - 56;
  if (platform.isXhs) {
    const gap = 8;
    const bw = 104;
    const total = bw * 3 + gap * 2;
    const sx = (WORLD_W - total) * 0.5;
    btnNote = { x: sx, y: actionY, w: bw, h: 40 };
    btnPk = { x: sx + bw + gap, y: actionY, w: bw, h: 40 };
    btnSave = { x: sx + (bw + gap) * 2, y: actionY, w: bw, h: 40 };
  } else {
    btnSave = { x: (WORLD_W - 144) * 0.5, y: actionY, w: 144, h: 40 };
    btnNote = { x: 0, y: 0, w: 0, h: 0 };
    btnPk = { x: 0, y: 0, w: 0, h: 0 };
  }
}

function getPlayingSoundRect(vp: { safeTop: number; visibleTop: number }): HitRect {
  const hudTopY = Math.max(vp.visibleTop + 14, vp.safeTop + 8);
  return { x: 116, y: hudTopY + 3, w: 38, h: 36 };
}

function drawTopLeftControls(vp: { safeTop: number; visibleTop: number }): void {
  const theme = skinManager.getTheme();

  if (game.mode !== 'playing') {
    renderer.drawFeltButton(
      context,
      btnRole.x,
      btnRole.y,
      btnRole.w,
      btnRole.h,
      '角色',
      wardrobe.open && wardrobe.tab === 'character' ? theme.primaryBtnBg : theme.tagBg,
      wardrobe.open && wardrobe.tab === 'character' ? theme.primaryBtnShadow : theme.tagBorder,
      wardrobe.open && wardrobe.tab === 'character' ? theme.primaryBtnText : theme.tagText,
      FONT_FAMILY,
      14,
      pressedBtn === 'role'
    );
    renderer.drawFeltButton(
      context,
      btnBg.x,
      btnBg.y,
      btnBg.w,
      btnBg.h,
      '背景',
      wardrobe.open && wardrobe.tab === 'theme' ? theme.primaryBtnBg : theme.tagBg,
      wardrobe.open && wardrobe.tab === 'theme' ? theme.primaryBtnShadow : theme.tagBorder,
      wardrobe.open && wardrobe.tab === 'theme' ? theme.primaryBtnText : theme.tagText,
      FONT_FAMILY,
      14,
      pressedBtn === 'bg'
    );
    renderer.drawFeltButton(
      context,
      btnSound.x,
      btnSound.y,
      btnSound.w,
      btnSound.h,
      '',
      sound.isEnabled() ? theme.tagBg : 'rgba(205, 194, 178, 0.9)',
      theme.tagBorder,
      theme.tagText,
      FONT_FAMILY,
      12,
      pressedBtn === 'sound'
    );
    renderer.drawSpeakerIcon(
      context,
      btnSound.x + btnSound.w * 0.5,
      btnSound.y + btnSound.h * 0.5 + (pressedBtn === 'sound' ? 2 : 0),
      sound.isEnabled(),
      theme.tagText
    );
    if (platform.canRewardAuthor()) {
      renderer.drawRewardButton(
        context,
        btnReward.x,
        btnReward.y,
        btnReward.w,
        btnReward.h,
        '赞赏',
        FONT_FAMILY,
        pressedBtn === 'reward'
      );
    }
  } else {
    // 局内左上角紧挨星星卡片右侧放置静音开关，避开顶部胶囊
    const sr = getPlayingSoundRect(vp);
    renderer.drawFeltButton(
      context,
      sr.x,
      sr.y,
      sr.w,
      sr.h,
      '',
      sound.isEnabled() ? theme.tagBg : 'rgba(205, 194, 178, 0.9)',
      theme.tagBorder,
      theme.tagText,
      FONT_FAMILY,
      12,
      pressedBtn === 'sound'
    );
    renderer.drawSpeakerIcon(
      context,
      sr.x + sr.w * 0.5,
      sr.y + sr.h * 0.5,
      sound.isEnabled(),
      theme.tagText
    );
  }

  // 小红书「全民排行」金色醒目入口 + 原生「好友榜」（仅可用时展示）
  if (game.mode !== 'playing' && !wardrobe.open && !rankBoard.open) {
    if (platform.canShowRankBoard()) {
      renderer.drawRankCtaButton(
        context,
        btnRank.x,
        btnRank.y,
        btnRank.w,
        btnRank.h,
        '全民排行',
        game.time,
        FONT_FAMILY,
        pressedBtn === 'rank'
      );
    }
    if (platform.canShowFriendRank()) {
      renderer.drawFriendRankButton(
        context,
        btnFriendRank.x,
        btnFriendRank.y,
        btnFriendRank.w,
        btnFriendRank.h,
        '好友榜',
        FONT_FAMILY,
        pressedBtn === 'friendRank'
      );
    }
  }
}

function drawOverlay(): void {
  const theme = skinManager.getTheme();
  const charSkin = skinManager.getCharacter();
  const vp = getViewport();
  computeUiRects(vp);

  context.setTransform(vp.scale, 0, 0, vp.scale, vp.offsetX, vp.offsetY);

  // 左上角双入口 + 静音 +（小红书）全民排行
  drawTopLeftControls(vp);

  if (game.mode === 'playing') {
    return;
  }

  if (rankBoard.open) {
    const wb = getWardrobeBounds(vp);
    rankBoard.render(context, renderer, wb.x, wb.y, wb.w, wb.h, FONT_FAMILY);
    return;
  }

  if (wardrobe.open) {
    wardrobe.render(context, renderer, getWardrobeBounds(vp), game.time);
    return;
  }

  const isReady = game.mode === 'ready';
  const hudTopY = Math.max(vp.visibleTop + 14, vp.safeTop + 8);
  const availH = Math.max(460, vp.safeBottom - hudTopY);
  const isLightPaper =
    theme.decorStyle === 'doodle' || (theme.decorStyle === 'ink' && game.altitudeStageIndex < 3);

  context.textAlign = 'center';
  context.textBaseline = 'middle';

  if (isReady) {
    // 开放舞台风格：无弹窗底框！标题动态适配安全区高度，避免与刘海/按钮重叠
    const titleY = hudTopY + Math.min(84, Math.max(58, availH * 0.115));
    context.font = `900 54px ${FONT_FAMILY}`;
    context.lineJoin = 'round';
    context.lineWidth = 10;
    context.strokeStyle = 'rgba(255, 250, 240, 0.94)';
    context.strokeText('跳出大气层', WORLD_W * 0.5, titleY);
    context.fillStyle = theme.tagText;
    context.fillText('跳出大气层', WORLD_W * 0.5, titleY);

    context.font = `700 15px ${FONT_FAMILY}`;
    const subText = pkChallenge
      ? `好友 PK 目标：${formatScore(pkChallenge.targetScore)} 分`
      : `${charSkin.name} × ${theme.name}` + (game.bestScore > 0 ? `  ·  最高 ${formatScore(game.bestScore)}` : '');
    if (isLightPaper) {
      context.fillStyle = pkChallenge ? theme.primaryBtnBg : 'rgba(64, 54, 42, 0.85)';
      context.fillText(subText, WORLD_W * 0.5, titleY + 46);
    } else {
      context.lineWidth = 4;
      context.strokeStyle = 'rgba(42, 28, 16, 0.35)';
      context.strokeText(subText, WORLD_W * 0.5, titleY + 46);
      context.fillStyle = pkChallenge ? '#ffe57a' : '#fffaf0';
      context.fillText(subText, WORLD_W * 0.5, titleY + 46);
    }
  } else {
    // 轻量结算信息条（无全屏大弹窗遮挡）
    const resY = hudTopY + 72;
    context.font = `800 18px ${FONT_FAMILY}`;
    const headline = game.isNewBest ? '刷新最高纪录！' : '哎呀，掉出工坊啦';
    if (!isLightPaper) {
      context.lineWidth = 4;
      context.strokeStyle = 'rgba(42, 28, 16, 0.36)';
      context.strokeText(headline, WORLD_W * 0.5, resY);
      context.fillStyle = '#ffe57a';
    } else {
      context.fillStyle = theme.primaryBtnBg;
    }
    context.fillText(headline, WORLD_W * 0.5, resY);

    context.font = `900 58px ${FONT_FAMILY}`;
    context.lineWidth = 9;
    context.strokeStyle = 'rgba(255, 250, 240, 0.94)';
    context.strokeText(formatScore(game.score), WORLD_W * 0.5, resY + 54);
    context.fillStyle = theme.tagText;
    context.fillText(formatScore(game.score), WORLD_W * 0.5, resY + 54);

    const stageName = renderer.sampleAltitude(theme, game.maxHeight).stageName;
    const statLine = `最高 ${formatScore(game.bestScore)}  ·  星星 ${game.starsRun}  ·  ${stageName}`;
    context.font = `700 14px ${FONT_FAMILY}`;
    if (isLightPaper) {
      context.fillStyle = 'rgba(58, 50, 40, 0.86)';
      context.fillText(statLine, WORLD_W * 0.5, resY + 102);
    } else {
      context.lineWidth = 4;
      context.strokeStyle = 'rgba(42, 28, 16, 0.35)';
      context.strokeText(statLine, WORLD_W * 0.5, resY + 102);
      context.fillStyle = '#fff9ef';
      context.fillText(statLine, WORLD_W * 0.5, resY + 102);
    }

    // 平台差异化快捷操作条
    if (platform.isXhs) {
      renderer.drawFeltButton(
        context,
        btnNote.x,
        btnNote.y,
        btnNote.w,
        btnNote.h,
        '发战绩笔记',
        theme.secondaryBtnBg,
        theme.tagBorder,
        theme.secondaryBtnText,
        FONT_FAMILY,
        13,
        pressedBtn === 'note'
      );
      renderer.drawFeltButton(
        context,
        btnPk.x,
        btnPk.y,
        btnPk.w,
        btnPk.h,
        '评论区 PK',
        theme.secondaryBtnBg,
        theme.tagBorder,
        theme.secondaryBtnText,
        FONT_FAMILY,
        13,
        pressedBtn === 'pk'
      );
      renderer.drawFeltButton(
        context,
        btnSave.x,
        btnSave.y,
        btnSave.w,
        btnSave.h,
        '存相册',
        theme.secondaryBtnBg,
        theme.tagBorder,
        theme.secondaryBtnText,
        FONT_FAMILY,
        13,
        pressedBtn === 'save'
      );
    } else {
      renderer.drawFeltButton(
        context,
        btnSave.x,
        btnSave.y,
        btnSave.w,
        btnSave.h,
        '保存战绩卡',
        theme.secondaryBtnBg,
        theme.tagBorder,
        theme.secondaryBtnText,
        FONT_FAMILY,
        13,
        pressedBtn === 'save'
      );
    }
  }

  // 下方唯一主行动按钮：「开始冒险」/「再来一局」
  renderer.drawFeltButton(
    context,
    btnPlay.x,
    btnPlay.y,
    btnPlay.w,
    btnPlay.h,
    isReady ? '开始冒险' : '再来一局',
    theme.primaryBtnBg,
    theme.primaryBtnShadow,
    theme.primaryBtnText,
    FONT_FAMILY,
    24,
    pressedBtn === 'play'
  );

  // 底部提示 / 轻反馈文字（避开 iPhone Home 指示条）
  const hintY = Math.min(vp.safeBottom - 18, btnPlay.y + btnPlay.h + 28);
  const footText =
    statusTipTimer > 0 && statusTip ? statusTip : '拖动或方向键左右移动 · 轻点或空格发射毛线球';
  context.font = `700 13px ${FONT_FAMILY}`;
  if (isLightPaper) {
    context.fillStyle = statusTipTimer > 0 ? theme.primaryBtnBg : 'rgba(58, 50, 40, 0.85)';
    context.fillText(footText, WORLD_W * 0.5, hintY);
  } else {
    context.strokeStyle = 'rgba(42, 28, 16, 0.42)';
    context.lineWidth = 3;
    context.strokeText(footText, WORLD_W * 0.5, hintY);
    context.fillStyle = statusTipTimer > 0 ? '#ffe57a' : 'rgba(255, 249, 238, 0.94)';
    context.fillText(footText, WORLD_W * 0.5, hintY);
  }
}

function getActiveSoundRect(): HitRect {
  return game.mode === 'playing' ? getPlayingSoundRect(getViewport()) : btnSound;
}

function hitButtons(wx: number, wy: number): ButtonId {
  if (pointInRect(wx, wy, getActiveSoundRect())) return 'sound';
  if (game.mode !== 'playing') {
    if (pointInRect(wx, wy, btnRole)) return 'role';
    if (pointInRect(wx, wy, btnBg)) return 'bg';
    if (platform.canRewardAuthor() && pointInRect(wx, wy, btnReward)) return 'reward';
    if (!wardrobe.open && !rankBoard.open) {
      if (platform.canShowRankBoard() && pointInRect(wx, wy, btnRank)) return 'rank';
      if (platform.canShowFriendRank() && pointInRect(wx, wy, btnFriendRank)) return 'friendRank';
      if (pointInRect(wx, wy, btnPlay)) return 'play';
      if (game.mode === 'over') {
        if (pointInRect(wx, wy, btnSave)) return 'save';
        if (platform.isXhs && pointInRect(wx, wy, btnNote)) return 'note';
        if (platform.isXhs && pointInRect(wx, wy, btnPk)) return 'pk';
      }
    }
  }
  return '';
}

function ensurePoster(): string {
  if (!cachedPosterUrl) {
    const stageName = renderer.sampleAltitude(skinManager.getTheme(), game.maxHeight).stageName;
    cachedPosterUrl = generateResultPoster(renderer, {
      score: game.score,
      bestScore: game.bestScore,
      starsRun: game.starsRun,
      stageName,
      isNewBest: game.isNewBest,
      fontFamily: FONT_FAMILY,
    });
  }
  return cachedPosterUrl;
}

function handleButtonAction(btn: ButtonId): void {
  if (btn === 'sound') {
    sound.toggle();
    platform.vibrate('light');
    return;
  }
  if (btn === 'role') {
    sound.play('click');
    platform.vibrate('light');
    rankBoard.hide();
    if (wardrobe.open && wardrobe.tab === 'character') wardrobe.toggle(false);
    else wardrobe.toggle(true, 'character');
    return;
  }
  if (btn === 'bg') {
    sound.play('click');
    platform.vibrate('light');
    rankBoard.hide();
    if (wardrobe.open && wardrobe.tab === 'theme') wardrobe.toggle(false);
    else wardrobe.toggle(true, 'theme');
    return;
  }
  if (btn === 'rank') {
    sound.play('click');
    wardrobe.toggle(false);
    rankBoard.show(game.bestScore, (msg) => showStatusTip(msg));
    return;
  }
  if (btn === 'reward') {
    sound.play('click');
    platform.vibrate('light');
    void platform.rewardAuthor().then((msg) => {
      if (msg) showStatusTip(msg);
    });
    return;
  }
  if (btn === 'friendRank') {
    sound.play('click');
    platform.vibrate('light');
    void platform.openXhsFriendRank().then((msg) => {
      if (msg) showStatusTip(msg);
    });
    return;
  }
  if (btn === 'note') {
    const url = ensurePoster();
    const charName = skinManager.getCharacter().name;
    void platform
      .postXhsNote({
        title: `跳出大气层跳了${game.score}分`,
        content: `用「${charName}」在《跳出大气层》拿到了 ${game.score} 分，快来挑战我吧！`,
        fallbackDataUrl: url,
      })
      .then((msg) => showStatusTip(msg));
    return;
  }
  if (btn === 'pk') {
    const url = ensurePoster();
    const stageName = renderer.sampleAltitude(skinManager.getTheme(), game.maxHeight).stageName;
    void platform
      .postXhsCommentPk({
        content: `我用「${skinManager.getCharacter().name}」跳了 ${game.score} 分，敢来 PK 吗？`,
        snapshot: {
          targetScore: game.score,
          characterId: skinManager.getCharacter().id,
          themeId: skinManager.getTheme().id,
          stageName,
        },
        fallbackDataUrl: url,
      })
      .then((msg) => showStatusTip(msg));
    return;
  }
  if (btn === 'play') {
    sound.unlock();
    if (game.mode === 'ready' || game.canRestart() || game.mode === 'over') {
      wardrobe.toggle(false);
      rankBoard.hide();
      cachedPosterUrl = '';
      platform.setCloseRetention(true);
      game.startGame();
    }
  }
}

function syncMoveAxis(): void {
  game.moveAxis = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
}

// 严格遵守小红书 JS-MEDIA-001：saveImageToPhotosAlbum 必须直接内联在 click 监听回调同步顶层！
canvas.addEventListener('click', (e) => {
  if (game.mode !== 'over' || wardrobe.open || rankBoard.open) return;
  const w = clientToWorld(e.clientX, e.clientY);
  computeUiRects(getViewport());
  if (pointInRect(w.x, w.y, btnSave)) {
    const url = ensurePoster();
    if (platform.isXhs) {
      const mt = (
        window as unknown as {
          xhs?: { miniTool?: { saveImageToPhotosAlbum?: (o: { filePath: string }) => Promise<unknown> } };
        }
      ).xhs?.miniTool;
      if (mt && typeof mt.saveImageToPhotosAlbum === 'function') {
        mt.saveImageToPhotosAlbum({ filePath: platform.getPreparedPosterPath() || url })
          .then(() => showStatusTip('战绩海报已保存至相册！'))
          .catch(() => showStatusTip('相册权限未开启，请重试'));
      } else {
        showStatusTip('当前环境暂不支持一键存相册');
      }
    } else {
      platform.downloadPosterWeb(url, `felt-jump-${game.score}.png`, (msg) => showStatusTip(msg));
    }
  }
});

canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  const w = clientToWorld(e.clientX, e.clientY);
  const vp = getViewport();
  computeUiRects(vp);

  // 左上角控制按钮始终最高优先级
  const topHit = hitButtons(w.x, w.y);
  if (topHit === 'role' || topHit === 'bg' || topHit === 'sound') {
    pointerId = e.pointerId;
    pointerBtn = topHit;
    pressedBtn = topHit;
    return;
  }

  if (rankBoard.open) {
    const wb = getWardrobeBounds(vp);
    rankBoard.onPointerDown(w.x, w.y, wb.x, wb.y, wb.w, wb.h);
    pointerId = e.pointerId;
    pointerBtn = '';
    return;
  }

  if (wardrobe.open) {
    wardrobe.onPointerDown(w.x, w.y, getWardrobeBounds(vp));
    pointerId = e.pointerId;
    pointerBtn = '';
    return;
  }

  pointerId = e.pointerId;
  pointerStartX = w.x;
  pointerStartY = w.y;
  pointerStartTime = performance.now();
  pointerStartPlayerX = game.player.x;
  pointerMoved = false;
  pointerBtn = topHit;
  pressedBtn = topHit;

  if (topHit === '' && game.mode === 'playing') {
    game.dragTargetX = pointerStartPlayerX;
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (pointerId === null || e.pointerId !== pointerId) return;
  const w = clientToWorld(e.clientX, e.clientY);
  const dx = w.x - pointerStartX;
  const dy = w.y - pointerStartY;
  if (Math.hypot(dx, dy) > 10) {
    pointerMoved = true;
  }
  if (pointerBtn === '' && game.mode === 'playing' && pointerMoved && !wardrobe.open && !rankBoard.open) {
    let nextX = pointerStartPlayerX + dx * 1.18;
    while (nextX < 0) nextX += WORLD_W;
    while (nextX > WORLD_W) nextX -= WORLD_W;
    game.dragTargetX = nextX;
  }
});

function finishPointer(e: PointerEvent): void {
  if (pointerId === null || e.pointerId !== pointerId) return;
  const w = clientToWorld(e.clientX, e.clientY);
  const vp = getViewport();
  const dur = performance.now() - pointerStartTime;

  if (pointerBtn === 'role' || pointerBtn === 'bg' || pointerBtn === 'sound') {
    if (hitButtons(w.x, w.y) === pointerBtn) handleButtonAction(pointerBtn);
    pointerId = null;
    pointerBtn = '';
    pressedBtn = '';
    return;
  }

  if (rankBoard.open) {
    const wb = getWardrobeBounds(vp);
    rankBoard.onPointerUp(w.x, w.y, wb.x, wb.y, wb.w, wb.h, () => {
      sound.play('click');
      platform.vibrate('light');
    });
    pointerId = null;
    pointerBtn = '';
    pressedBtn = '';
    return;
  }

  if (wardrobe.open) {
    wardrobe.onPointerUp(w.x, w.y, getWardrobeBounds(vp), {
      onTab: () => {
        sound.play('click');
        platform.vibrate('light');
      },
      onSelect: () => {
        game.spawnSkinSwitchBurst();
      },
      onClose: () => {
        sound.play('click');
        platform.vibrate('light');
      },
    });
    pointerId = null;
    pointerBtn = '';
    pressedBtn = '';
    return;
  }

  if (pointerBtn !== '') {
    if (pointerBtn !== 'save' && hitButtons(w.x, w.y) === pointerBtn) {
      handleButtonAction(pointerBtn);
    }
  } else if (game.mode === 'playing' && !pointerMoved && dur < 280) {
    game.shootYarnBall();
  }

  pointerId = null;
  pointerBtn = '';
  pressedBtn = '';
  game.dragTargetX = null;
}

canvas.addEventListener('pointerup', finishPointer);
canvas.addEventListener('pointercancel', finishPointer);

window.addEventListener('keydown', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
    keys.left = true;
    game.dragTargetX = null;
    syncMoveAxis();
  } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
    keys.right = true;
    game.dragTargetX = null;
    syncMoveAxis();
  } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    e.preventDefault();
    sound.unlock();
    if (game.mode === 'playing') game.shootYarnBall();
    else if (!wardrobe.open && !rankBoard.open && (game.mode === 'ready' || game.canRestart())) {
      handleButtonAction('play');
    }
  } else if (e.code === 'KeyC') {
    skinManager.cycleCharacter();
    game.spawnSkinSwitchBurst();
  } else if (e.code === 'KeyT') {
    skinManager.cycleTheme();
    game.spawnSkinSwitchBurst();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
    keys.left = false;
    syncMoveAxis();
  } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
    keys.right = false;
    syncMoveAxis();
  }
});

window.addEventListener('resize', updateStageLayout);
window.addEventListener('orientationchange', () => {
  window.setTimeout(updateStageLayout, 120);
});

document.addEventListener('visibilitychange', () => {
  paused = document.hidden;
  sound.setPaused(paused);
  if (!paused) {
    lastTime = performance.now();
    schedule();
  } else if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
});

function renderFrame(): void {
  const vp = getViewport();
  renderer.render(context, game, vp, game.mode === 'playing');
  drawOverlay();
}

function tick(now: number): void {
  rafId = null;
  if (paused) return;
  const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  if (statusTipTimer > 0) statusTipTimer = Math.max(0, statusTipTimer - dt);
  game.update(dt);
  renderFrame();
  schedule();
}

function schedule(): void {
  if (!paused && rafId === null) {
    rafId = requestAnimationFrame(tick);
  }
}

updateStageLayout();
game.resetWorld('ready');
renderFrame();
schedule();

// 异步预热全部角色与背景离线图片资源（首屏零阻塞）
assetLoader.preloadAll([
  ...skinManager.getCharacters().map((c) => c.spritePath || '').filter(Boolean),
  ...skinManager.getThemes().map((t) => t.bgImagePath || '').filter(Boolean),
]);

platform
  .preloadStorageKeys([BEST_SCORE_KEY, TOTAL_STARS_KEY, THEME_STORAGE_KEY, CHAR_STORAGE_KEY, 'felt_jump_sound'])
  .then(async () => {
    game.syncBestFromStorage();
    skinManager.syncFromStorage();
    sound.syncFromStorage();
    pkChallenge = await platform.readLaunchPkSnapshot();
    const xhsInsets = await platform.readXhsSafeInsets();
    if (xhsInsets) {
      xhsTopBarInset = xhsInsets.top;
      xhsSafeInsetTop = xhsInsets.hudTop;
      xhsSafeInsetBottom = xhsInsets.bottom;
      updateSafeInsets();
    }
  })
  .catch(() => {});
