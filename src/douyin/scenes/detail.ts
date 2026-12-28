import { WORLD_W } from '../../game/GameEngine';
import { formatScore } from '../../game/math';
import { skinManager } from '../../skins/registry';
import { WardrobeView } from '../../ui/WardrobeView';
import type { DouyinHostApp, DouyinScene, HitboxResult } from '../stageHost';

function hit(px: number, py: number, r: HitboxResult): boolean {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

/**
 * 抖音小站详情页场景：开放舞台无弹窗布局 + 左上角「角色」「背景」独立入口 + 底部「开始攀登」
 * - 严格使用 dy 能力（云存档 / 分级震动 / 音频中断恢复），不引入任何小红书 API
 */
export function createScene(): DouyinScene {
  let app: DouyinHostApp | null = null;
  const wardrobe = new WardrobeView();
  let btnPlay: HitboxResult = { x: 140, y: 1180, w: 440, h: 112 };
  let btnRole: HitboxResult = { x: 64, y: 210, w: 132, h: 88 };
  let btnBg: HitboxResult = { x: 212, y: 210, w: 132, h: 88 };
  let dragId: number | null = null;
  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let startPlayerX = WORLD_W * 0.5;
  let moved = false;
  let pressedBtn: '' | 'play' | 'role' | 'bg' = '';

  function getWardrobeBounds() {
    if (!app) {
      return { x: 40, y: 220, w: 640, h: 1080, fontFamily: 'sans-serif', uiScale: 1.48 };
    }
    const top = Math.max(app.safe.top + 106, 220);
    const bottom = Math.min(app.safe.bottom - 18, app.H - 64);
    const band = app.centeredBand(top, bottom);
    const w = Math.min(648, Math.max(420, band.width));
    return {
      x: (band.left + band.right - w) * 0.5,
      y: top,
      w,
      h: Math.max(660, bottom - top),
      fontFamily: app.font,
      uiScale: 1.48,
    };
  }

  function computeLayout(): void {
    if (!app) return;
    const topY = Math.max(app.safe.top + 18, 200);
    const leftX = Math.max(app.safe.left + 20, 56);
    btnRole = { x: leftX, y: topY, w: 130, h: 88 };
    btnBg = { x: leftX + 144, y: topY, w: 130, h: 88 };

    // 主按钮放到下方安全区内（placeCenteredHitbox 的 preferredY 为垂直中心）
    const bottomCenter = Math.min(app.safe.bottom - 92, app.H - 180);
    btnPlay = app.placeCenteredHitbox({
      width: 432,
      height: 112,
      hardMinWidth: 280,
      minHeight: 96,
      preferredY: bottomCenter,
      bottomGap: 28,
      avoidGap: 16,
    });
  }

  function syncBounds(): void {
    if (!app) return;
    const safeTopPx = Math.max(0, app.safe.top * (app.canvas.height / app.H));
    const safeBottomPx = Math.max(0, (app.H - app.safe.bottom) * (app.canvas.height / app.H));
    const vp = app.renderer.computeViewport(app.canvas.width, app.canvas.height, app.font, safeTopPx, safeBottomPx);
    app.playGame.setVisibleBounds(vp.visibleTop, vp.visibleBottom);
  }

  return {
    mount(hostApp) {
      app = hostApp;
      dragId = null;
      pressedBtn = '';
      wardrobe.toggle(false);
      app.playGame.autoPilot = false;
      syncBounds();
      if (app.playGame.mode === 'ready') {
        app.playGame.resetWorld('ready');
      }
      app.playGame.mergeExternalBest(app.store.best);
      computeLayout();
    },
    unmount() {
      if (app) {
        app.playGame.dragTargetX = null;
        app.playGame.moveAxis = 0;
      }
      app = null;
      dragId = null;
      pressedBtn = '';
    },
    onLayout() {
      dragId = null;
      pressedBtn = '';
      syncBounds();
      computeLayout();
    },
    cancelPress() {
      dragId = null;
      pressedBtn = '';
      if (app) app.playGame.dragTargetX = null;
    },
    update(dt) {
      if (!app) return false;
      syncBounds();
      app.playGame.update(dt);
      return true;
    },
    onPointer(type, p, e) {
      if (!app) return;
      const g = app.playGame;

      // 左上角双入口始终优先响应
      if (g.mode !== 'playing' && type === 'pointerdown') {
        app.sound.unlock();
        if (hit(p.x, p.y, btnRole)) {
          pressedBtn = 'role';
          return;
        }
        if (hit(p.x, p.y, btnBg)) {
          pressedBtn = 'bg';
          return;
        }
      }

      if (type === 'pointerup' && (pressedBtn === 'role' || pressedBtn === 'bg')) {
        const target = pressedBtn;
        pressedBtn = '';
        if (target === 'role' && hit(p.x, p.y, btnRole)) {
          app.sound.play('click');
          app.vibrate('light');
          if (wardrobe.open && wardrobe.tab === 'character') wardrobe.toggle(false);
          else wardrobe.toggle(true, 'character');
        } else if (target === 'bg' && hit(p.x, p.y, btnBg)) {
          app.sound.play('click');
          app.vibrate('light');
          if (wardrobe.open && wardrobe.tab === 'theme') wardrobe.toggle(false);
          else wardrobe.toggle(true, 'theme');
        }
        return;
      }

      if (wardrobe.open) {
        if (type === 'pointerdown') {
          app.sound.unlock();
          wardrobe.onPointerDown(p.x, p.y, getWardrobeBounds());
        } else if (type === 'pointerup') {
          wardrobe.onPointerUp(p.x, p.y, getWardrobeBounds(), {
            onTab: () => {
              app?.sound.play('click');
              app?.vibrate('light');
            },
            onSelect: () => {
              g.spawnSkinSwitchBurst();
            },
            onClose: () => {
              app?.sound.play('click');
              app?.vibrate('light');
            },
          });
        }
        return;
      }

      if (type === 'pointerdown') {
        app.sound.unlock();
        if (g.mode !== 'playing') {
          if (hit(p.x, p.y, btnPlay)) pressedBtn = 'play';
          return;
        }
        if (!app.isPointInteractive(p)) return;
        dragId = e.pointerId;
        startX = p.x;
        startY = p.y;
        startTime = e.timeStamp;
        startPlayerX = g.player.x;
        moved = false;
        g.dragTargetX = startPlayerX;
        return;
      }

      if (type === 'pointerup' && pressedBtn === 'play') {
        pressedBtn = '';
        if (hit(p.x, p.y, btnPlay)) g.startGame();
        return;
      }

      if (type === 'pointercancel') {
        pressedBtn = '';
        dragId = null;
        g.dragTargetX = null;
        return;
      }

      if (e.pointerId !== dragId) return;
      const dx = p.x - startX;
      const dy = p.y - startY;
      if (type === 'pointermove') {
        if (Math.hypot(dx, dy) > 16) moved = true;
        if (moved && g.mode === 'playing') {
          const deltaWorld = (dx / app.W) * WORLD_W * 1.25;
          let nextX = startPlayerX + deltaWorld;
          while (nextX < 0) nextX += WORLD_W;
          while (nextX > WORLD_W) nextX -= WORLD_W;
          g.dragTargetX = nextX;
        }
      } else if (type === 'pointerup') {
        if (g.mode === 'playing' && !moved && e.timeStamp - startTime <= 300) {
          g.shootYarnBall();
        }
        dragId = null;
        g.dragTargetX = null;
      }
    },
    render(ctx) {
      if (!app) return;
      const g = app.playGame;
      const theme = skinManager.getTheme();
      const charSkin = skinManager.getCharacter();
      const safeTopPx = Math.max(0, app.safe.top * (app.canvas.height / app.H));
      const safeBottomPx = Math.max(0, (app.H - app.safe.bottom) * (app.canvas.height / app.H));
      const vp = app.renderer.computeViewport(app.canvas.width, app.canvas.height, app.font, safeTopPx, safeBottomPx);
      app.renderer.render(ctx, g, vp, g.mode === 'playing');

      if (g.mode === 'playing') return;

      app.applyDesignTransform(ctx);

      // 左上角两个独立入口：「角色」「背景」
      app.renderer.drawFeltButton(
        ctx,
        btnRole.x,
        btnRole.y,
        btnRole.w,
        btnRole.h,
        '角色',
        wardrobe.open && wardrobe.tab === 'character' ? theme.primaryBtnBg : theme.tagBg,
        wardrobe.open && wardrobe.tab === 'character' ? theme.primaryBtnShadow : theme.tagBorder,
        wardrobe.open && wardrobe.tab === 'character' ? theme.primaryBtnText : theme.tagText,
        app.font,
        30,
        pressedBtn === 'role'
      );
      app.renderer.drawFeltButton(
        ctx,
        btnBg.x,
        btnBg.y,
        btnBg.w,
        btnBg.h,
        '背景',
        wardrobe.open && wardrobe.tab === 'theme' ? theme.primaryBtnBg : theme.tagBg,
        wardrobe.open && wardrobe.tab === 'theme' ? theme.primaryBtnShadow : theme.tagBorder,
        wardrobe.open && wardrobe.tab === 'theme' ? theme.primaryBtnText : theme.tagText,
        app.font,
        30,
        pressedBtn === 'bg'
      );

      if (wardrobe.open) {
        wardrobe.render(ctx, app.renderer, getWardrobeBounds(), g.time);
        return;
      }

      const isReady = g.mode === 'ready';
      const isLightPaper =
        theme.decorStyle === 'doodle' || (theme.decorStyle === 'ink' && g.altitudeStageIndex < 3);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (isReady) {
        // 无弹窗：大标题轻盈悬浮在上方天空
        const titleY = btnRole.y + btnRole.h + 150;
        ctx.font = `900 90px ${app.font}`;
        ctx.lineJoin = 'round';
        ctx.lineWidth = 16;
        ctx.strokeStyle = 'rgba(255, 250, 240, 0.94)';
        ctx.strokeText('跳出大气层', app.W * 0.5, titleY);
        ctx.fillStyle = theme.tagText;
        ctx.fillText('跳出大气层', app.W * 0.5, titleY);

        ctx.font = `700 28px ${app.font}`;
        const subText =
          `${charSkin.name} × ${theme.name}` + (app.store.best > 0 ? ` · 最高 ${formatScore(app.store.best)}` : '');
        if (isLightPaper) {
          ctx.fillStyle = 'rgba(62, 52, 42, 0.85)';
          ctx.fillText(subText, app.W * 0.5, titleY + 76);
        } else {
          ctx.lineWidth = 6;
          ctx.strokeStyle = 'rgba(42, 28, 16, 0.36)';
          ctx.strokeText(subText, app.W * 0.5, titleY + 76);
          ctx.fillStyle = '#fff9ef';
          ctx.fillText(subText, app.W * 0.5, titleY + 76);
        }
      } else {
        const resY = btnRole.y + btnRole.h + 130;
        ctx.font = `800 32px ${app.font}`;
        ctx.fillStyle = isLightPaper ? theme.primaryBtnBg : '#ffe57a';
        ctx.fillText(g.isNewBest ? '刷新最高纪录！' : '哎呀，掉出工坊啦', app.W * 0.5, resY);

        ctx.font = `900 96px ${app.font}`;
        ctx.lineWidth = 14;
        ctx.strokeStyle = 'rgba(255, 250, 240, 0.94)';
        ctx.strokeText(formatScore(g.score), app.W * 0.5, resY + 90);
        ctx.fillStyle = theme.tagText;
        ctx.fillText(formatScore(g.score), app.W * 0.5, resY + 90);

        ctx.font = `700 26px ${app.font}`;
        ctx.fillStyle = isLightPaper ? 'rgba(58, 50, 40, 0.86)' : '#fff9ef';
        ctx.fillText(`最高 ${formatScore(app.store.best)} · 星星 ${g.starsRun}`, app.W * 0.5, resY + 162);
      }

      // 下方唯一主按钮
      app.renderer.drawFeltButton(
        ctx,
        btnPlay.x,
        btnPlay.y,
        btnPlay.w,
        btnPlay.h,
        isReady ? '开始攀登' : '再来一局',
        theme.primaryBtnBg,
        theme.primaryBtnShadow,
        theme.primaryBtnText,
        app.font,
        42,
        pressedBtn === 'play'
      );
    },
  };
}
