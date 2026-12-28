var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
import { p as pointInRect, r as roundRectPath, f as formatScore, W as WORLD_W } from "../chunks/GameEngine-D2Cn28dR.js";
import { s as skinManager } from "../chunks/registry-Dz51O9CC.js";
class WardrobeView {
  constructor() {
    __publicField(this, "open", false);
    __publicField(this, "tab", "character");
    __publicField(this, "tabCharRect", { x: 0, y: 0, w: 0, h: 0 });
    __publicField(this, "tabThemeRect", { x: 0, y: 0, w: 0, h: 0 });
    __publicField(this, "backRect", { x: 0, y: 0, w: 0, h: 0 });
    __publicField(this, "itemRects", []);
    __publicField(this, "pressedId", "");
  }
  toggle(next, initialTab) {
    this.open = next;
    if (initialTab) this.tab = initialTab;
    this.pressedId = "";
  }
  computeLayout(b) {
    const s = b.uiScale;
    const padX = 12 * s;
    const cardW = Math.min(b.w - padX * 2, 392 * s);
    const cardH = Math.min(b.h - 14 * s, 608 * s);
    const cardX = b.x + (b.w - cardW) * 0.5;
    const cardY = b.y + (b.h - cardH) * 0.5;
    const headerH = 48 * s;
    const tabGap = 10 * s;
    const tabW = (cardW - 28 * s - tabGap) * 0.5;
    const tabH = 38 * s;
    const tabY = cardY + headerH;
    this.tabCharRect = { x: cardX + 14 * s, y: tabY, w: tabW, h: tabH };
    this.tabThemeRect = { x: cardX + 14 * s + tabW + tabGap, y: tabY, w: tabW, h: tabH };
    const backH = 46 * s;
    const backW = Math.min(220 * s, cardW - 56 * s);
    this.backRect = {
      x: cardX + (cardW - backW) * 0.5,
      y: cardY + cardH - backH - 14 * s,
      w: backW,
      h: backH
    };
    const gridTop = tabY + tabH + 12 * s;
    const gridBottom = this.backRect.y - 12 * s;
    const gridH = Math.max(200 * s, gridBottom - gridTop);
    const isChar = this.tab === "character";
    const cols = isChar ? 4 : 2;
    const rows = isChar ? 4 : 3;
    const gap = (isChar ? 6 : 10) * s;
    const cellW = (cardW - 28 * s - gap * (cols - 1)) / cols;
    const cellH = (gridH - gap * (rows - 1)) / rows;
    const items = isChar ? skinManager.getCharacters() : skinManager.getThemes();
    this.itemRects = [];
    for (let i = 0; i < Math.min(items.length, cols * rows); i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      this.itemRects.push({
        id: items[i].id,
        rect: {
          x: cardX + 14 * s + col * (cellW + gap),
          y: gridTop + row * (cellH + gap),
          w: cellW,
          h: cellH
        }
      });
    }
    return { cardX, cardY, cardW, cardH };
  }
  onPointerDown(px, py, bounds) {
    if (!this.open) return false;
    this.computeLayout(bounds);
    if (pointInRect(px, py, this.tabCharRect)) this.pressedId = "tab-char";
    else if (pointInRect(px, py, this.tabThemeRect)) this.pressedId = "tab-theme";
    else if (pointInRect(px, py, this.backRect)) this.pressedId = "back";
    else {
      const hit2 = this.itemRects.find((it) => pointInRect(px, py, it.rect));
      this.pressedId = hit2 ? `item:${hit2.id}` : "";
    }
    return true;
  }
  onPointerUp(px, py, bounds, callbacks) {
    if (!this.open) return false;
    this.computeLayout(bounds);
    const pressed = this.pressedId;
    this.pressedId = "";
    if (pressed === "tab-char" && pointInRect(px, py, this.tabCharRect)) {
      this.tab = "character";
      callbacks.onTab?.();
      return true;
    }
    if (pressed === "tab-theme" && pointInRect(px, py, this.tabThemeRect)) {
      this.tab = "theme";
      callbacks.onTab?.();
      return true;
    }
    if (pressed === "back" && pointInRect(px, py, this.backRect)) {
      this.open = false;
      callbacks.onClose?.();
      return true;
    }
    if (pressed.startsWith("item:")) {
      const id = pressed.slice(5);
      const hit2 = this.itemRects.find((it) => it.id === id && pointInRect(px, py, it.rect));
      if (hit2) {
        if (this.tab === "character") skinManager.setCharacter(hit2.id);
        else skinManager.setTheme(hit2.id);
        callbacks.onSelect?.();
      }
    }
    return true;
  }
  render(ctx, renderer, bounds, time) {
    if (!this.open) return;
    const s = bounds.uiScale;
    const theme = skinManager.getTheme();
    const curChar = skinManager.getCharacter();
    const lay = this.computeLayout(bounds);
    renderer.drawStitchedTag(ctx, lay.cardX, lay.cardY, lay.cardW, lay.cardH, theme, true);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = theme.tagText;
    ctx.font = `900 ${Math.round(20 * s)}px ${bounds.fontFamily}`;
    ctx.fillText(
      this.tab === "character" ? "挑选角色" : "挑选背景",
      lay.cardX + lay.cardW * 0.5,
      lay.cardY + 26 * s
    );
    const charActive = this.tab === "character";
    renderer.drawFeltButton(
      ctx,
      this.tabCharRect.x,
      this.tabCharRect.y,
      this.tabCharRect.w,
      this.tabCharRect.h,
      `角色 (${skinManager.getCharacters().length})`,
      charActive ? theme.primaryBtnBg : theme.secondaryBtnBg,
      charActive ? theme.primaryBtnShadow : theme.tagBorder,
      charActive ? theme.primaryBtnText : theme.secondaryBtnText,
      bounds.fontFamily,
      Math.round(13.5 * s),
      this.pressedId === "tab-char"
    );
    renderer.drawFeltButton(
      ctx,
      this.tabThemeRect.x,
      this.tabThemeRect.y,
      this.tabThemeRect.w,
      this.tabThemeRect.h,
      `背景 (${skinManager.getThemes().length})`,
      !charActive ? theme.primaryBtnBg : theme.secondaryBtnBg,
      !charActive ? theme.primaryBtnShadow : theme.tagBorder,
      !charActive ? theme.primaryBtnText : theme.secondaryBtnText,
      bounds.fontFamily,
      Math.round(13.5 * s),
      this.pressedId === "tab-theme"
    );
    const chars = skinManager.getCharacters();
    const themes = skinManager.getThemes();
    for (let i = 0; i < this.itemRects.length; i++) {
      const { id, rect } = this.itemRects[i];
      const isSelected = this.tab === "character" ? id === curChar.id : id === theme.id;
      const isPressed = this.pressedId === `item:${id}`;
      const dy = isPressed ? 2 * s : 0;
      ctx.fillStyle = isSelected ? "rgba(255, 250, 236, 0.98)" : "rgba(255, 252, 245, 0.72)";
      roundRectPath(ctx, rect.x, rect.y + dy, rect.w, rect.h, 11 * s);
      ctx.fill();
      ctx.strokeStyle = isSelected ? theme.primaryBtnBg : theme.tagBorder;
      ctx.lineWidth = (isSelected ? 2.6 : 1.3) * s;
      roundRectPath(ctx, rect.x, rect.y + dy, rect.w, rect.h, 11 * s);
      ctx.stroke();
      if (this.tab === "character") {
        const ch = chars.find((c) => c.id === id);
        if (ch) {
          const previewScale = Math.min(rect.h / 116, rect.w / 96) * 0.9;
          renderer.drawCharacterPreview(
            ctx,
            ch,
            rect.x + rect.w * 0.5,
            rect.y + dy + rect.h * 0.42,
            previewScale,
            time + i * 0.55
          );
          ctx.fillStyle = theme.tagText;
          ctx.font = `800 ${Math.round(10.5 * s)}px ${bounds.fontFamily}`;
          ctx.textAlign = "center";
          ctx.fillText(ch.name, rect.x + rect.w * 0.5, rect.y + dy + rect.h - 13 * s);
        }
      } else {
        const th = themes.find((t) => t.id === id);
        if (th) {
          const swPad = 10 * s;
          const swW = rect.w - swPad * 2;
          const swH = Math.max(36 * s, rect.h - 42 * s);
          renderer.drawThemePreviewSwatch(ctx, th, rect.x + swPad, rect.y + dy + 8 * s, swW, swH);
          ctx.fillStyle = theme.tagText;
          ctx.font = `800 ${Math.round(13 * s)}px ${bounds.fontFamily}`;
          ctx.textAlign = "center";
          ctx.fillText(th.name, rect.x + rect.w * 0.5, rect.y + dy + rect.h - 22 * s);
          ctx.fillStyle = theme.tagSubText;
          ctx.font = `600 ${Math.round(10.5 * s)}px ${bounds.fontFamily}`;
          ctx.fillText(th.subtitle, rect.x + rect.w * 0.5, rect.y + dy + rect.h - 9 * s);
        }
      }
      if (isSelected) {
        const badgeR = (this.tab === "character" ? 7.5 : 9) * s;
        const bx = rect.x + rect.w - badgeR - 4 * s;
        const by = rect.y + dy + badgeR + 4 * s;
        ctx.fillStyle = theme.primaryBtnBg;
        ctx.beginPath();
        ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.9 * s;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(bx - badgeR * 0.44, by);
        ctx.lineTo(bx - badgeR * 0.1, by + badgeR * 0.34);
        ctx.lineTo(bx + badgeR * 0.48, by - badgeR * 0.34);
        ctx.stroke();
      }
    }
    renderer.drawFeltButton(
      ctx,
      this.backRect.x,
      this.backRect.y,
      this.backRect.w,
      this.backRect.h,
      "选好了，返回",
      theme.primaryBtnBg,
      theme.primaryBtnShadow,
      theme.primaryBtnText,
      bounds.fontFamily,
      Math.round(16 * s),
      this.pressedId === "back"
    );
  }
}
function hit(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}
function createScene() {
  let app = null;
  const wardrobe = new WardrobeView();
  let btnPlay = { x: 140, y: 1180, w: 440, h: 112 };
  let btnRole = { x: 64, y: 210, w: 132, h: 88 };
  let btnBg = { x: 212, y: 210, w: 132, h: 88 };
  let dragId = null;
  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let startPlayerX = WORLD_W * 0.5;
  let moved = false;
  let pressedBtn = "";
  function getWardrobeBounds() {
    if (!app) {
      return { x: 40, y: 220, w: 640, h: 1080, fontFamily: "sans-serif", uiScale: 1.48 };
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
      uiScale: 1.48
    };
  }
  function computeLayout() {
    if (!app) return;
    const topY = Math.max(app.safe.top + 18, 200);
    const leftX = Math.max(app.safe.left + 20, 56);
    btnRole = { x: leftX, y: topY, w: 130, h: 88 };
    btnBg = { x: leftX + 144, y: topY, w: 130, h: 88 };
    const bottomCenter = Math.min(app.safe.bottom - 92, app.H - 180);
    btnPlay = app.placeCenteredHitbox({
      width: 432,
      height: 112,
      hardMinWidth: 280,
      minHeight: 96,
      preferredY: bottomCenter,
      bottomGap: 28,
      avoidGap: 16
    });
  }
  function syncBounds() {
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
      pressedBtn = "";
      wardrobe.toggle(false);
      app.playGame.autoPilot = false;
      syncBounds();
      if (app.playGame.mode === "ready") {
        app.playGame.resetWorld("ready");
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
      pressedBtn = "";
    },
    onLayout() {
      dragId = null;
      pressedBtn = "";
      syncBounds();
      computeLayout();
    },
    cancelPress() {
      dragId = null;
      pressedBtn = "";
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
      if (g.mode !== "playing" && type === "pointerdown") {
        app.sound.unlock();
        if (hit(p.x, p.y, btnRole)) {
          pressedBtn = "role";
          return;
        }
        if (hit(p.x, p.y, btnBg)) {
          pressedBtn = "bg";
          return;
        }
      }
      if (type === "pointerup" && (pressedBtn === "role" || pressedBtn === "bg")) {
        const target = pressedBtn;
        pressedBtn = "";
        if (target === "role" && hit(p.x, p.y, btnRole)) {
          app.sound.play("click");
          app.vibrate("light");
          if (wardrobe.open && wardrobe.tab === "character") wardrobe.toggle(false);
          else wardrobe.toggle(true, "character");
        } else if (target === "bg" && hit(p.x, p.y, btnBg)) {
          app.sound.play("click");
          app.vibrate("light");
          if (wardrobe.open && wardrobe.tab === "theme") wardrobe.toggle(false);
          else wardrobe.toggle(true, "theme");
        }
        return;
      }
      if (wardrobe.open) {
        if (type === "pointerdown") {
          app.sound.unlock();
          wardrobe.onPointerDown(p.x, p.y, getWardrobeBounds());
        } else if (type === "pointerup") {
          wardrobe.onPointerUp(p.x, p.y, getWardrobeBounds(), {
            onTab: () => {
              app?.sound.play("click");
              app?.vibrate("light");
            },
            onSelect: () => {
              g.spawnSkinSwitchBurst();
            },
            onClose: () => {
              app?.sound.play("click");
              app?.vibrate("light");
            }
          });
        }
        return;
      }
      if (type === "pointerdown") {
        app.sound.unlock();
        if (g.mode !== "playing") {
          if (hit(p.x, p.y, btnPlay)) pressedBtn = "play";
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
      if (type === "pointerup" && pressedBtn === "play") {
        pressedBtn = "";
        if (hit(p.x, p.y, btnPlay)) g.startGame();
        return;
      }
      if (type === "pointercancel") {
        pressedBtn = "";
        dragId = null;
        g.dragTargetX = null;
        return;
      }
      if (e.pointerId !== dragId) return;
      const dx = p.x - startX;
      const dy = p.y - startY;
      if (type === "pointermove") {
        if (Math.hypot(dx, dy) > 16) moved = true;
        if (moved && g.mode === "playing") {
          const deltaWorld = dx / app.W * WORLD_W * 1.25;
          let nextX = startPlayerX + deltaWorld;
          while (nextX < 0) nextX += WORLD_W;
          while (nextX > WORLD_W) nextX -= WORLD_W;
          g.dragTargetX = nextX;
        }
      } else if (type === "pointerup") {
        if (g.mode === "playing" && !moved && e.timeStamp - startTime <= 300) {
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
      app.renderer.render(ctx, g, vp, g.mode === "playing");
      if (g.mode === "playing") return;
      app.applyDesignTransform(ctx);
      app.renderer.drawFeltButton(
        ctx,
        btnRole.x,
        btnRole.y,
        btnRole.w,
        btnRole.h,
        "角色",
        wardrobe.open && wardrobe.tab === "character" ? theme.primaryBtnBg : theme.tagBg,
        wardrobe.open && wardrobe.tab === "character" ? theme.primaryBtnShadow : theme.tagBorder,
        wardrobe.open && wardrobe.tab === "character" ? theme.primaryBtnText : theme.tagText,
        app.font,
        30,
        pressedBtn === "role"
      );
      app.renderer.drawFeltButton(
        ctx,
        btnBg.x,
        btnBg.y,
        btnBg.w,
        btnBg.h,
        "背景",
        wardrobe.open && wardrobe.tab === "theme" ? theme.primaryBtnBg : theme.tagBg,
        wardrobe.open && wardrobe.tab === "theme" ? theme.primaryBtnShadow : theme.tagBorder,
        wardrobe.open && wardrobe.tab === "theme" ? theme.primaryBtnText : theme.tagText,
        app.font,
        30,
        pressedBtn === "bg"
      );
      if (wardrobe.open) {
        wardrobe.render(ctx, app.renderer, getWardrobeBounds(), g.time);
        return;
      }
      const isReady = g.mode === "ready";
      const isLightPaper = theme.decorStyle === "doodle" || theme.decorStyle === "ink" && g.altitudeStageIndex < 3;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (isReady) {
        const titleY = btnRole.y + btnRole.h + 150;
        ctx.font = `900 90px ${app.font}`;
        ctx.lineJoin = "round";
        ctx.lineWidth = 16;
        ctx.strokeStyle = "rgba(255, 250, 240, 0.94)";
        ctx.strokeText("跳出大气层", app.W * 0.5, titleY);
        ctx.fillStyle = theme.tagText;
        ctx.fillText("跳出大气层", app.W * 0.5, titleY);
        ctx.font = `700 28px ${app.font}`;
        const subText = `${charSkin.name} × ${theme.name}` + (app.store.best > 0 ? ` · 最高 ${formatScore(app.store.best)}` : "");
        if (isLightPaper) {
          ctx.fillStyle = "rgba(62, 52, 42, 0.85)";
          ctx.fillText(subText, app.W * 0.5, titleY + 76);
        } else {
          ctx.lineWidth = 6;
          ctx.strokeStyle = "rgba(42, 28, 16, 0.36)";
          ctx.strokeText(subText, app.W * 0.5, titleY + 76);
          ctx.fillStyle = "#fff9ef";
          ctx.fillText(subText, app.W * 0.5, titleY + 76);
        }
      } else {
        const resY = btnRole.y + btnRole.h + 130;
        ctx.font = `800 32px ${app.font}`;
        ctx.fillStyle = isLightPaper ? theme.primaryBtnBg : "#ffe57a";
        ctx.fillText(g.isNewBest ? "刷新最高纪录！" : "哎呀，掉出工坊啦", app.W * 0.5, resY);
        ctx.font = `900 96px ${app.font}`;
        ctx.lineWidth = 14;
        ctx.strokeStyle = "rgba(255, 250, 240, 0.94)";
        ctx.strokeText(formatScore(g.score), app.W * 0.5, resY + 90);
        ctx.fillStyle = theme.tagText;
        ctx.fillText(formatScore(g.score), app.W * 0.5, resY + 90);
        ctx.font = `700 26px ${app.font}`;
        ctx.fillStyle = isLightPaper ? "rgba(58, 50, 40, 0.86)" : "#fff9ef";
        ctx.fillText(`最高 ${formatScore(app.store.best)} · 星星 ${g.starsRun}`, app.W * 0.5, resY + 162);
      }
      app.renderer.drawFeltButton(
        ctx,
        btnPlay.x,
        btnPlay.y,
        btnPlay.w,
        btnPlay.h,
        isReady ? "开始攀登" : "再来一局",
        theme.primaryBtnBg,
        theme.primaryBtnShadow,
        theme.primaryBtnText,
        app.font,
        42,
        pressedBtn === "play"
      );
    }
  };
}
export {
  createScene
};
