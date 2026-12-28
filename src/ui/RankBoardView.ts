import { formatScore, pointInRect, roundRectPath } from '../game/math';
import type { HitRect } from '../game/types';
import { platform, type RankPeriod, type RankSnapshot } from '../platform/PlatformAdapter';
import { FeltRenderer } from '../render/FeltRenderer';
import { skinManager } from '../skins/registry';

/**
 * 小红书官方排行榜视图（纯 Canvas 2D，仅在小红书且已开通排行榜权限时显示入口）
 */
export class RankBoardView {
  open = false;
  period: RankPeriod = 'day';
  loading = false;
  snap: RankSnapshot | null = null;
  private tabRects: Array<{ period: RankPeriod; rect: HitRect }> = [];
  private retryRect: HitRect = { x: 0, y: 0, w: 0, h: 0 };
  private closeRect: HitRect = { x: 0, y: 0, w: 0, h: 0 };
  private pressedId = '';
  private pendingBestScore = 0;

  show(bestScore = 0): void {
    this.open = true;
    this.pressedId = '';
    this.pendingBestScore = bestScore;
    const needForce = !this.snap || this.snap.status !== 'ok';
    void this.load(this.period, needForce);
  }

  hide(): void {
    this.open = false;
    this.pressedId = '';
  }

  async load(period: RankPeriod, force = false): Promise<void> {
    this.period = period;
    this.loading = true;
    try {
      this.snap = await platform.fetchXhsRank(period, force, this.pendingBestScore);
    } finally {
      this.loading = false;
    }
  }

  private computeLayout(x: number, y: number, w: number, h: number) {
    const cardW = Math.min(w - 28, 360);
    const cardH = Math.min(h - 32, 540);
    const cardX = x + (w - cardW) * 0.5;
    const cardY = y + (h - cardH) * 0.5;
    const tabY = cardY + 54;
    const tabGap = 8;
    const tabW = (cardW - 32 - tabGap * 2) / 3;
    const periods: RankPeriod[] = ['day', 'week', 'all'];
    this.tabRects = periods.map((p, i) => ({
      period: p,
      rect: { x: cardX + 16 + i * (tabW + tabGap), y: tabY, w: tabW, h: 36 },
    }));
    this.closeRect = { x: cardX + (cardW - 180) * 0.5, y: cardY + cardH - 58, w: 180, h: 44 };
    const listTop = tabY + 50;
    const listBottom = this.closeRect.y - 54;
    this.retryRect = {
      x: cardX + (cardW - 176) * 0.5,
      y: (listTop + listBottom) * 0.5 + 8,
      w: 176,
      h: 44,
    };
    return { cardX, cardY, cardW, cardH, tabY };
  }

  onPointerDown(px: number, py: number, x: number, y: number, w: number, h: number): boolean {
    if (!this.open) return false;
    this.computeLayout(x, y, w, h);
    const hitTab = this.tabRects.find((t) => pointInRect(px, py, t.rect));
    if (hitTab) this.pressedId = `tab:${hitTab.period}`;
    else if (this.snap?.status === 'unauthorized' && pointInRect(px, py, this.retryRect)) this.pressedId = 'retry';
    else if (pointInRect(px, py, this.closeRect)) this.pressedId = 'close';
    else this.pressedId = '';
    return true;
  }

  onPointerUp(px: number, py: number, x: number, y: number, w: number, h: number, onClick?: () => void): boolean {
    if (!this.open) return false;
    this.computeLayout(x, y, w, h);
    const p = this.pressedId;
    this.pressedId = '';
    if (p === 'close' && pointInRect(px, py, this.closeRect)) {
      this.hide();
      onClick?.();
      return true;
    }
    if (p === 'retry' && this.snap?.status === 'unauthorized' && pointInRect(px, py, this.retryRect)) {
      onClick?.();
      void this.load(this.period, true);
      return true;
    }
    if (p.startsWith('tab:')) {
      const next = p.slice(4) as RankPeriod;
      const hit = this.tabRects.find((t) => t.period === next && pointInRect(px, py, t.rect));
      if (hit) {
        onClick?.();
        void this.load(next, this.snap?.status !== 'ok');
      }
    }
    return true;
  }

  render(
    ctx: CanvasRenderingContext2D,
    renderer: FeltRenderer,
    x: number,
    y: number,
    w: number,
    h: number,
    fontFamily: string
  ): void {
    if (!this.open) return;
    const theme = skinManager.getTheme();
    const lay = this.computeLayout(x, y, w, h);
    renderer.drawStitchedTag(ctx, lay.cardX, lay.cardY, lay.cardW, lay.cardH, theme, true);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.tagText;
    ctx.font = `900 22px ${fontFamily}`;
    ctx.fillText('全民排行', lay.cardX + lay.cardW * 0.5, lay.cardY + 29);

    const labels: Record<RankPeriod, string> = { day: '日榜', week: '周榜', all: '总榜' };
    for (const tr of this.tabRects) {
      const active = this.period === tr.period;
      renderer.drawFeltButton(
        ctx,
        tr.rect.x,
        tr.rect.y,
        tr.rect.w,
        tr.rect.h,
        labels[tr.period],
        active ? theme.primaryBtnBg : theme.secondaryBtnBg,
        active ? theme.primaryBtnShadow : theme.tagBorder,
        active ? theme.primaryBtnText : theme.secondaryBtnText,
        fontFamily,
        13,
        this.pressedId === `tab:${tr.period}`
      );
    }

    const listTop = lay.tabY + 50;
    const listBottom = this.closeRect.y - 54;
    if (this.loading) {
      ctx.fillStyle = theme.tagSubText;
      ctx.font = `700 15px ${fontFamily}`;
      ctx.fillText('正在读取榜单…', lay.cardX + lay.cardW * 0.5, (listTop + listBottom) * 0.5);
    } else if (this.snap?.status === 'unauthorized') {
      const midY = (listTop + listBottom) * 0.5;
      ctx.fillStyle = theme.tagText;
      ctx.font = `800 15px ${fontFamily}`;
      ctx.fillText('需授权头像和昵称', lay.cardX + lay.cardW * 0.5, midY - 34);
      ctx.fillStyle = theme.tagSubText;
      ctx.font = `700 13px ${fontFamily}`;
      ctx.fillText('才能查看全民排行并上传成绩', lay.cardX + lay.cardW * 0.5, midY - 12);
      renderer.drawFeltButton(
        ctx,
        this.retryRect.x,
        this.retryRect.y,
        this.retryRect.w,
        this.retryRect.h,
        '授权并查看',
        '#ffc93c',
        '#c26d0f',
        '#5c2f00',
        fontFamily,
        15,
        this.pressedId === 'retry'
      );
    } else if (!this.snap || this.snap.status !== 'ok') {
      ctx.fillStyle = theme.tagSubText;
      ctx.font = `700 14px ${fontFamily}`;
      ctx.fillText(this.snap?.message || '暂无榜单数据', lay.cardX + lay.cardW * 0.5, (listTop + listBottom) * 0.5);
    } else if (this.snap.list.length === 0) {
      ctx.fillStyle = theme.tagSubText;
      ctx.font = `700 14px ${fontFamily}`;
      ctx.fillText('还没有人上榜，快去抢占第一名吧！', lay.cardX + lay.cardW * 0.5, (listTop + listBottom) * 0.5);
    } else {
      const rows = this.snap.list.slice(0, 8);
      const rowH = Math.min(38, (listBottom - listTop) / 8);
      rows.forEach((item, idx) => {
        const ry = listTop + idx * rowH;
        ctx.fillStyle = idx < 3 ? 'rgba(255, 244, 210, 0.78)' : 'rgba(255, 252, 244, 0.55)';
        roundRectPath(ctx, lay.cardX + 18, ry + 2, lay.cardW - 36, rowH - 5, 8);
        ctx.fill();
        ctx.textAlign = 'left';
        ctx.fillStyle = idx < 3 ? theme.primaryBtnBg : theme.tagSubText;
        ctx.font = `800 14px ${fontFamily}`;
        ctx.fillText(`#${item.rank}`, lay.cardX + 28, ry + rowH * 0.5);
        ctx.fillStyle = theme.tagText;
        ctx.font = `700 13px ${fontFamily}`;
        ctx.fillText(item.nickname.slice(0, 8), lay.cardX + 68, ry + rowH * 0.5);
        ctx.textAlign = 'right';
        ctx.font = `800 14px ${fontFamily}`;
        ctx.fillText(formatScore(item.score), lay.cardX + lay.cardW - 28, ry + rowH * 0.5);
      });
      ctx.textAlign = 'center';
    }

    // 本人排名条
    const myY = this.closeRect.y - 44;
    ctx.fillStyle = 'rgba(255, 250, 236, 0.9)';
    roundRectPath(ctx, lay.cardX + 18, myY, lay.cardW - 36, 34, 10);
    ctx.fill();
    let myText = '我的排名：暂无成绩';
    if (this.snap?.myStatus === 'EXACT' && this.snap.myRank !== null) {
      myText = `我的排名：第 ${this.snap.myRank} 名 · ${formatScore(this.snap.myScore ?? 0)}`;
    } else if (this.snap?.myStatus === 'OVER_LIMIT') {
      myText = '我的排名：500+';
    }
    ctx.fillStyle = theme.tagText;
    ctx.font = `700 13px ${fontFamily}`;
    ctx.fillText(myText, lay.cardX + lay.cardW * 0.5, myY + 18);

    renderer.drawFeltButton(
      ctx,
      this.closeRect.x,
      this.closeRect.y,
      this.closeRect.w,
      this.closeRect.h,
      '关闭榜单',
      theme.primaryBtnBg,
      theme.primaryBtnShadow,
      theme.primaryBtnText,
      fontFamily,
      15,
      this.pressedId === 'close'
    );
  }
}
