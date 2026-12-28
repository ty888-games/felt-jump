import { pointInRect, roundRectPath } from '../game/math';
import type { HitRect } from '../game/types';
import { FeltRenderer } from '../render/FeltRenderer';
import { skinManager } from '../skins/registry';

export type WardrobeTab = 'character' | 'theme';

export interface WardrobeLayoutBounds {
  x: number;
  y: number;
  w: number;
  h: number;
  fontFamily: string;
  /** 缩放系数：Web 端 1，抖音 720×1560 端约 1.52 */
  uiScale: number;
}

/**
 * 独立「角色与背景」装扮工坊（纯 Canvas 2D 绘制，Web / XHS / 抖音三端共享复用）
 * - 角色 Tab（12 款）：3 列 × 4 行一屏直观预览
 * - 背景 Tab（6 套）：2 列 × 3 行大缩略图预览
 */
export class WardrobeView {
  open = false;
  tab: WardrobeTab = 'character';
  private tabCharRect: HitRect = { x: 0, y: 0, w: 0, h: 0 };
  private tabThemeRect: HitRect = { x: 0, y: 0, w: 0, h: 0 };
  private backRect: HitRect = { x: 0, y: 0, w: 0, h: 0 };
  private itemRects: Array<{ id: string; rect: HitRect }> = [];
  private pressedId = '';

  toggle(next: boolean, initialTab?: WardrobeTab): void {
    this.open = next;
    if (initialTab) this.tab = initialTab;
    this.pressedId = '';
  }

  private computeLayout(b: WardrobeLayoutBounds): {
    cardX: number;
    cardY: number;
    cardW: number;
    cardH: number;
  } {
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
      h: backH,
    };

    const gridTop = tabY + tabH + 12 * s;
    const gridBottom = this.backRect.y - 12 * s;
    const gridH = Math.max(200 * s, gridBottom - gridTop);

    const isChar = this.tab === 'character';
    const cols = isChar ? 3 : 2;
    const rows = isChar ? 4 : 3;
    const gap = (isChar ? 7 : 10) * s;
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
          h: cellH,
        },
      });
    }

    return { cardX, cardY, cardW, cardH };
  }

  onPointerDown(px: number, py: number, bounds: WardrobeLayoutBounds): boolean {
    if (!this.open) return false;
    this.computeLayout(bounds);
    if (pointInRect(px, py, this.tabCharRect)) this.pressedId = 'tab-char';
    else if (pointInRect(px, py, this.tabThemeRect)) this.pressedId = 'tab-theme';
    else if (pointInRect(px, py, this.backRect)) this.pressedId = 'back';
    else {
      const hit = this.itemRects.find((it) => pointInRect(px, py, it.rect));
      this.pressedId = hit ? `item:${hit.id}` : '';
    }
    return true;
  }

  onPointerUp(
    px: number,
    py: number,
    bounds: WardrobeLayoutBounds,
    callbacks: {
      onSelect?: () => void;
      onTab?: () => void;
      onClose?: () => void;
    }
  ): boolean {
    if (!this.open) return false;
    this.computeLayout(bounds);
    const pressed = this.pressedId;
    this.pressedId = '';

    if (pressed === 'tab-char' && pointInRect(px, py, this.tabCharRect)) {
      this.tab = 'character';
      callbacks.onTab?.();
      return true;
    }
    if (pressed === 'tab-theme' && pointInRect(px, py, this.tabThemeRect)) {
      this.tab = 'theme';
      callbacks.onTab?.();
      return true;
    }
    if (pressed === 'back' && pointInRect(px, py, this.backRect)) {
      this.open = false;
      callbacks.onClose?.();
      return true;
    }
    if (pressed.startsWith('item:')) {
      const id = pressed.slice(5);
      const hit = this.itemRects.find((it) => it.id === id && pointInRect(px, py, it.rect));
      if (hit) {
        if (this.tab === 'character') skinManager.setCharacter(hit.id);
        else skinManager.setTheme(hit.id);
        callbacks.onSelect?.();
      }
    }
    return true;
  }

  render(
    ctx: CanvasRenderingContext2D,
    renderer: FeltRenderer,
    bounds: WardrobeLayoutBounds,
    time: number
  ): void {
    if (!this.open) return;
    const s = bounds.uiScale;
    const theme = skinManager.getTheme();
    const curChar = skinManager.getCharacter();
    const lay = this.computeLayout(bounds);

    renderer.drawStitchedTag(ctx, lay.cardX, lay.cardY, lay.cardW, lay.cardH, theme, true);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.tagText;
    ctx.font = `900 ${Math.round(20 * s)}px ${bounds.fontFamily}`;
    ctx.fillText(
      this.tab === 'character' ? '挑选角色' : '挑选背景',
      lay.cardX + lay.cardW * 0.5,
      lay.cardY + 26 * s
    );

    const charActive = this.tab === 'character';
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
      this.pressedId === 'tab-char'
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
      this.pressedId === 'tab-theme'
    );

    const chars = skinManager.getCharacters();
    const themes = skinManager.getThemes();

    for (let i = 0; i < this.itemRects.length; i++) {
      const { id, rect } = this.itemRects[i];
      const isSelected = this.tab === 'character' ? id === curChar.id : id === theme.id;
      const isPressed = this.pressedId === `item:${id}`;
      const dy = isPressed ? 2 * s : 0;

      ctx.fillStyle = isSelected ? 'rgba(255, 250, 236, 0.98)' : 'rgba(255, 252, 245, 0.72)';
      roundRectPath(ctx, rect.x, rect.y + dy, rect.w, rect.h, 11 * s);
      ctx.fill();

      ctx.strokeStyle = isSelected ? theme.primaryBtnBg : theme.tagBorder;
      ctx.lineWidth = (isSelected ? 2.6 : 1.3) * s;
      roundRectPath(ctx, rect.x, rect.y + dy, rect.w, rect.h, 11 * s);
      ctx.stroke();

      if (this.tab === 'character') {
        const ch = chars.find((c) => c.id === id);
        if (ch) {
          const previewScale = Math.min(rect.h / 118, rect.w / 108) * 0.86;
          renderer.drawCharacterPreview(
            ctx,
            ch,
            rect.x + rect.w * 0.5,
            rect.y + dy + rect.h * 0.44,
            previewScale,
            time + i * 0.55
          );
          ctx.fillStyle = theme.tagText;
          ctx.font = `800 ${Math.round(11.5 * s)}px ${bounds.fontFamily}`;
          ctx.textAlign = 'center';
          ctx.fillText(ch.name, rect.x + rect.w * 0.5, rect.y + dy + rect.h - 14 * s);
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
          ctx.textAlign = 'center';
          ctx.fillText(th.name, rect.x + rect.w * 0.5, rect.y + dy + rect.h - 22 * s);
          ctx.fillStyle = theme.tagSubText;
          ctx.font = `600 ${Math.round(10.5 * s)}px ${bounds.fontFamily}`;
          ctx.fillText(th.subtitle, rect.x + rect.w * 0.5, rect.y + dy + rect.h - 9 * s);
        }
      }

      if (isSelected) {
        const badgeR = (this.tab === 'character' ? 7.5 : 9) * s;
        const bx = rect.x + rect.w - badgeR - 4 * s;
        const by = rect.y + dy + badgeR + 4 * s;
        ctx.fillStyle = theme.primaryBtnBg;
        ctx.beginPath();
        ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.9 * s;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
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
      '选好了，返回',
      theme.primaryBtnBg,
      theme.primaryBtnShadow,
      theme.primaryBtnText,
      bounds.fontFamily,
      Math.round(16 * s),
      this.pressedId === 'back'
    );
  }
}
