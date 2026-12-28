import { skinManager } from '../../skins/registry';
import type { DouyinHostApp, DouyinScene, HitboxResult } from '../stageHost';

const TAP_SLOP = 22;
const TAP_TIME = 750;

function hit(px: number, py: number, r: HitboxResult): boolean {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

/**
 * 抖音小站 Feed 沉浸流场景
 * - 严格遵守容器规范：仅允许独立单击，禁用拖动/滑动/长按/双击
 * - 唯一主入口自绘按钮：「开启绒毛冒险」，触发 dy.enterDetail()
 * - 次级低权重按钮：「换装预览」，点击实时切换毛毡角色/布景
 */
export function createScene(): DouyinScene {
  let app: DouyinHostApp | null = null;
  let ctaRect: HitboxResult = { x: 160, y: 1020, w: 400, h: 108 };
  let skinRect: HitboxResult = { x: 240, y: 900, w: 240, h: 88 };
  let press: { id: number; sx: number; sy: number; t: number; target: 'cta' | 'skin' | 'hop' } | null = null;
  let skinCycleStep = 0;

  function computeLayout(): void {
    if (!app) return;
    const safe = app.safe;
    const bottomY = Math.min(safe.bottom - 44, app.H - 220);
    ctaRect = app.placeCenteredHitbox({
      width: 400,
      height: 108,
      hardMinWidth: 260,
      minHeight: 96,
      preferredY: bottomY - 108,
      bottomGap: 36,
      avoidGap: 16,
    });
    skinRect = app.placeCenteredHitbox({
      width: 240,
      height: 88,
      hardMinWidth: 168,
      minHeight: 88,
      preferredY: ctaRect.y - 108,
      avoidGap: 16,
    });
  }

  return {
    mount(hostApp) {
      app = hostApp;
      press = null;
      app.previewGame.autoPilot = true;
      computeLayout();
    },
    unmount() {
      app = null;
      press = null;
    },
    onLayout() {
      press = null;
      computeLayout();
    },
    cancelPress() {
      press = null;
    },
    update(dt) {
      if (!app) return false;
      const vp = app.renderer.computeViewport(app.canvas.width, app.canvas.height, app.font, 0);
      app.previewGame.setVisibleBounds(vp.visibleTop, vp.visibleBottom);
      app.previewGame.update(dt);
      return true;
    },
    onPointer(type, p, e) {
      if (!app) return;
      if (type === 'pointerdown') {
        app.sound.unlock();
        let target: 'cta' | 'skin' | 'hop' = 'hop';
        if (hit(p.x, p.y, ctaRect)) target = 'cta';
        else if (hit(p.x, p.y, skinRect)) target = 'skin';
        else if (!app.isPointInteractive(p)) return;
        press = { id: e.pointerId, sx: e.clientX, sy: e.clientY, t: e.timeStamp, target };
        return;
      }
      if (!press || e.pointerId !== press.id) return;
      const moved = Math.hypot(e.clientX - press.sx, e.clientY - press.sy) > TAP_SLOP;
      const validTap = type === 'pointerup' && !moved && e.timeStamp - press.t <= TAP_TIME;
      const target = press.target;

      if (type === 'pointerup' || type === 'pointercancel' || moved) {
        press = null;
      }
      if (!validTap) return;

      if (target === 'cta' && hit(p.x, p.y, ctaRect)) {
        app.sound.play('click');
        app.vibrate('light');
        return 'enter-detail';
      }
      if (target === 'skin' && hit(p.x, p.y, skinRect)) {
        skinCycleStep += 1;
        if (skinCycleStep % 2 === 1) skinManager.cycleCharacter();
        else skinManager.cycleTheme();
        app.previewGame.spawnSkinSwitchBurst();
        computeLayout();
        return;
      }
      if (target === 'hop') {
        app.previewGame.feedHopBurst();
      }
    },
    render(ctx) {
      if (!app) return;
      const theme = skinManager.getTheme();
      const charSkin = skinManager.getCharacter();
      const vp = app.renderer.computeViewport(app.canvas.width, app.canvas.height, app.font, 0);
      // 铺满全屏绘制实时自动弹跳的毛毡世界
      app.renderer.render(ctx, app.previewGame, vp, false);

      // 切换至 720x1560 设计坐标绘制标题与安全区按钮
      app.applyDesignTransform(ctx);
      const band = app.centeredBand(app.safe.top + 36, app.safe.top + 250);
      const tagW = Math.min(480, Math.max(300, band.width));
      const tagX = (band.left + band.right - tagW) * 0.5;
      const tagY = band.top;
      app.renderer.drawStitchedTag(ctx, tagX, tagY, tagW, 174, theme, true);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = theme.tagText;
      ctx.font = `900 72px ${app.font}`;
      ctx.fillText('跳出大气层', tagX + tagW * 0.5, tagY + 72);
      ctx.fillStyle = theme.tagSubText;
      ctx.font = `700 28px ${app.font}`;
      ctx.fillText('点一下让小萌兽冲上云端', tagX + tagW * 0.5, tagY + 132);

      // 次级按钮：换装预览（视觉权重明显低于底部主入口按钮）
      app.renderer.drawFeltButton(
        ctx,
        skinRect.x,
        skinRect.y,
        skinRect.w,
        skinRect.h,
        `换装·${charSkin.name}`,
        theme.secondaryBtnBg,
        theme.tagBorder,
        theme.secondaryBtnText,
        app.font,
        28,
        press?.target === 'skin'
      );

      // 唯一主入口按钮：开启绒毛冒险
      app.renderer.drawFeltButton(
        ctx,
        ctaRect.x,
        ctaRect.y,
        ctaRect.w,
        ctaRect.h,
        '开启冲天冒险',
        theme.primaryBtnBg,
        theme.primaryBtnShadow,
        theme.primaryBtnText,
        app.font,
        40,
        press?.target === 'cta'
      );
    },
  };
}
