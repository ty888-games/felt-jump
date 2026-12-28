import { s as skinManager } from "../chunks/registry-v9PelDrq.js";
const TAP_SLOP = 22;
const TAP_TIME = 750;
function hit(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}
function createScene() {
  let app = null;
  let ctaRect = { x: 160, y: 1020, w: 400, h: 108 };
  let skinRect = { x: 240, y: 900, w: 240, h: 88 };
  let press = null;
  let skinCycleStep = 0;
  function computeLayout() {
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
      avoidGap: 16
    });
    skinRect = app.placeCenteredHitbox({
      width: 240,
      height: 88,
      hardMinWidth: 168,
      minHeight: 88,
      preferredY: ctaRect.y - 108,
      avoidGap: 16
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
      if (type === "pointerdown") {
        app.sound.unlock();
        let target2 = "hop";
        if (hit(p.x, p.y, ctaRect)) target2 = "cta";
        else if (hit(p.x, p.y, skinRect)) target2 = "skin";
        else if (!app.isPointInteractive(p)) return;
        press = { id: e.pointerId, sx: e.clientX, sy: e.clientY, t: e.timeStamp, target: target2 };
        return;
      }
      if (!press || e.pointerId !== press.id) return;
      const moved = Math.hypot(e.clientX - press.sx, e.clientY - press.sy) > TAP_SLOP;
      const validTap = type === "pointerup" && !moved && e.timeStamp - press.t <= TAP_TIME;
      const target = press.target;
      if (type === "pointerup" || type === "pointercancel" || moved) {
        press = null;
      }
      if (!validTap) return;
      if (target === "cta" && hit(p.x, p.y, ctaRect)) {
        app.sound.play("click");
        app.vibrate("light");
        return "enter-detail";
      }
      if (target === "skin" && hit(p.x, p.y, skinRect)) {
        skinCycleStep += 1;
        if (skinCycleStep % 2 === 1) skinManager.cycleCharacter();
        else skinManager.cycleTheme();
        app.previewGame.spawnSkinSwitchBurst();
        computeLayout();
        return;
      }
      if (target === "hop") {
        app.previewGame.feedHopBurst();
      }
    },
    render(ctx) {
      if (!app) return;
      const theme = skinManager.getTheme();
      const charSkin = skinManager.getCharacter();
      const vp = app.renderer.computeViewport(app.canvas.width, app.canvas.height, app.font, 0);
      app.renderer.render(ctx, app.previewGame, vp, false);
      app.applyDesignTransform(ctx);
      const band = app.centeredBand(app.safe.top + 36, app.safe.top + 250);
      const tagW = Math.min(480, Math.max(300, band.width));
      const tagX = (band.left + band.right - tagW) * 0.5;
      const tagY = band.top;
      app.renderer.drawStitchedTag(ctx, tagX, tagY, tagW, 174, theme, true);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = theme.tagText;
      ctx.font = `900 72px ${app.font}`;
      ctx.fillText("跳出大气层", tagX + tagW * 0.5, tagY + 72);
      ctx.fillStyle = theme.tagSubText;
      ctx.font = `700 28px ${app.font}`;
      ctx.fillText("点一下让小萌兽冲上云端", tagX + tagW * 0.5, tagY + 132);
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
        press?.target === "skin"
      );
      app.renderer.drawFeltButton(
        ctx,
        ctaRect.x,
        ctaRect.y,
        ctaRect.w,
        ctaRect.h,
        "开启冲天冒险",
        theme.primaryBtnBg,
        theme.primaryBtnShadow,
        theme.primaryBtnText,
        app.font,
        40,
        press?.target === "cta"
      );
    }
  };
}
export {
  createScene
};
