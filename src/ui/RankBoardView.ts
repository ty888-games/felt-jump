import { formatScore, pointInRect, roundRectPath } from '../game/math';
import type { HitRect } from '../game/types';
import { platform, type RankPeriod, type RankSnapshot } from '../platform/PlatformAdapter';
import { assetLoader } from '../render/AssetLoader';
import { FeltRenderer } from '../render/FeltRenderer';
import { skinManager } from '../skins/registry';

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const AVATAR_BG = ['#ffe9c8', '#d9f2ff', '#ffe0eb', '#dff5e0', '#eae2ff', '#fff3c4', '#d8f4f0', '#ffdfd1'];

/**
 * 小红书官方排行榜视图（纯 Canvas 2D）
 * - 方案 A：离线原创萌宠圆形头像（按昵称稳定哈希）+ 前三名金/银/铜皇冠徽章
 * - 方案 B：底部支持一键拉起小红书 9.61+ 原生「好友榜」（平台半层展示真实互关好友头像）
 */
export class RankBoardView {
  open = false;
  period: RankPeriod = 'day';
  loading = false;
  snap: RankSnapshot | null = null;
  private tabRects: Array<{ period: RankPeriod; rect: HitRect }> = [];
  private retryRect: HitRect = { x: 0, y: 0, w: 0, h: 0 };
  private closeRect: HitRect = { x: 0, y: 0, w: 0, h: 0 };
  private friendRect: HitRect = { x: 0, y: 0, w: 0, h: 0 };
  private pressedId = '';
  private pendingBestScore = 0;
  private onFriendTip: ((msg: string) => void) | null = null;

  show(bestScore = 0, onFriendTip?: (msg: string) => void): void {
    this.open = true;
    this.pressedId = '';
    this.pendingBestScore = bestScore;
    this.onFriendTip = onFriendTip || null;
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
    const cardW = Math.min(w - 20, 382);
    const cardH = Math.min(h - 24, 576);
    const cardX = x + (w - cardW) * 0.5;
    const cardY = y + (h - cardH) * 0.5;
    const tabY = cardY + 56;
    const tabGap = 10;
    const tabW = (cardW - 36 - tabGap * 2) / 3;
    const periods: RankPeriod[] = ['day', 'week', 'all'];
    this.tabRects = periods.map((p, i) => ({
      period: p,
      rect: { x: cardX + 18 + i * (tabW + tabGap), y: tabY, w: tabW, h: 38 },
    }));

    const hasFriend = platform.canShowFriendRank();
    const btnY = cardY + cardH - 60;
    if (hasFriend) {
      const gap = 10;
      const fw = 128;
      const cw = 152;
      const sx = cardX + (cardW - (fw + cw + gap)) * 0.5;
      this.friendRect = { x: sx, y: btnY, w: fw, h: 44 };
      this.closeRect = { x: sx + fw + gap, y: btnY, w: cw, h: 44 };
    } else {
      this.friendRect = { x: 0, y: 0, w: 0, h: 0 };
      this.closeRect = { x: cardX + (cardW - 180) * 0.5, y: btnY, w: 180, h: 44 };
    }

    const listTop = tabY + 52;
    const listBottom = btnY - 56;
    this.retryRect = {
      x: cardX + (cardW - 176) * 0.5,
      y: (listTop + listBottom) * 0.5 + 8,
      w: 176,
      h: 44,
    };
    return { cardX, cardY, cardW, cardH, tabY, listTop, listBottom, hasFriend };
  }

  onPointerDown(px: number, py: number, x: number, y: number, w: number, h: number): boolean {
    if (!this.open) return false;
    const lay = this.computeLayout(x, y, w, h);
    const hitTab = this.tabRects.find((t) => pointInRect(px, py, t.rect));
    if (hitTab) this.pressedId = `tab:${hitTab.period}`;
    else if (this.snap?.status === 'unauthorized' && pointInRect(px, py, this.retryRect)) this.pressedId = 'retry';
    else if (lay.hasFriend && pointInRect(px, py, this.friendRect)) this.pressedId = 'friend';
    else if (pointInRect(px, py, this.closeRect)) this.pressedId = 'close';
    else this.pressedId = '';
    return true;
  }

  onPointerUp(px: number, py: number, x: number, y: number, w: number, h: number, onClick?: () => void): boolean {
    if (!this.open) return false;
    const lay = this.computeLayout(x, y, w, h);
    const p = this.pressedId;
    this.pressedId = '';
    if (p === 'close' && pointInRect(px, py, this.closeRect)) {
      this.hide();
      onClick?.();
      return true;
    }
    if (p === 'friend' && lay.hasFriend && pointInRect(px, py, this.friendRect)) {
      onClick?.();
      void platform.openXhsFriendRank().then((msg) => {
        if (msg) this.onFriendTip?.(msg);
      });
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

  private drawCrown(ctx: CanvasRenderingContext2D, cx: number, cy: number, rank: number): void {
    const fill = rank === 1 ? '#ffd84d' : rank === 2 ? '#e3ebf5' : '#eab07b';
    const stroke = rank === 1 ? '#b06d00' : rank === 2 ? '#6f8199' : '#8f5222';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-10, 6);
    ctx.lineTo(-11, -5);
    ctx.lineTo(-4.5, 0);
    ctx.lineTo(0, -8);
    ctx.lineTo(4.5, 0);
    ctx.lineTo(11, -5);
    ctx.lineTo(10, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = stroke;
    ctx.font = '900 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(rank), 0, 2.2);
    ctx.restore();
  }

  private drawPetAvatar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    nickname: string,
    rank: number,
    fontFamily: string
  ): void {
    const chars = skinManager.getCharacters().filter((c) => Boolean(c.spritePath));
    const h = hashStr(nickname || `player_${rank}`);
    const bg = AVATAR_BG[h % AVATAR_BG.length];
    const border = rank === 1 ? '#e2a100' : rank === 2 ? '#8ba0bc' : rank === 3 ? '#c07a42' : 'rgba(130, 102, 74, 0.35)';

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.clip();

    const ch = chars.length > 0 ? chars[h % chars.length] : null;
    const img = ch?.spritePath ? assetLoader.getImage(ch.spritePath) : null;
    if (img) {
      const s = r * 1.92;
      ctx.drawImage(img, cx - s * 0.5, cy - s * 0.46, s, s);
    } else {
      ctx.fillStyle = '#5a3a1e';
      ctx.font = `900 ${Math.round(r * 0.9)}px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((nickname || '薯').slice(0, 1), cx, cy + 1);
    }
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = border;
    ctx.lineWidth = rank <= 3 ? 2.2 : 1.4;
    ctx.stroke();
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
    ctx.fillText('全民排行', lay.cardX + lay.cardW * 0.5, lay.cardY + 30);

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

    const { listTop, listBottom } = lay;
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
      const rows = this.snap.list.slice(0, 7);
      const rowH = Math.min(48, (listBottom - listTop) / 7);
      rows.forEach((item, idx) => {
        const ry = listTop + idx * rowH;
        const rh = rowH - 6;
        ctx.fillStyle =
          idx === 0
            ? 'rgba(255, 232, 146, 0.85)'
            : idx === 1
            ? 'rgba(232, 240, 250, 0.85)'
            : idx === 2
            ? 'rgba(248, 222, 198, 0.82)'
            : 'rgba(255, 252, 244, 0.65)';
        ctx.strokeStyle =
          idx === 0
            ? 'rgba(218, 158, 12, 0.55)'
            : idx === 1
            ? 'rgba(130, 154, 184, 0.45)'
            : idx === 2
            ? 'rgba(192, 122, 66, 0.45)'
            : 'rgba(180, 156, 126, 0.25)';
        ctx.lineWidth = 1.2;
        roundRectPath(ctx, lay.cardX + 16, ry + 2, lay.cardW - 32, rh, 12);
        ctx.fill();
        ctx.stroke();

        const cy = ry + 2 + rh * 0.5;
        if (item.rank <= 3) {
          this.drawCrown(ctx, lay.cardX + 36, cy, item.rank);
        } else {
          ctx.textAlign = 'center';
          ctx.fillStyle = theme.tagSubText;
          ctx.font = `800 13px ${fontFamily}`;
          ctx.fillText(`#${item.rank}`, lay.cardX + 36, cy + 0.5);
        }

        const avR = Math.min(16, rh * 0.38);
        this.drawPetAvatar(ctx, lay.cardX + 70, cy, avR, item.nickname, item.rank, fontFamily);

        ctx.textAlign = 'left';
        ctx.fillStyle = theme.tagText;
        ctx.font = `800 14px ${fontFamily}`;
        ctx.fillText(item.nickname.slice(0, 8), lay.cardX + 96, cy + 0.5);

        ctx.textAlign = 'right';
        ctx.fillStyle = item.rank === 1 ? '#b86200' : theme.tagText;
        ctx.font = `900 15px ${fontFamily}`;
        ctx.fillText(formatScore(item.score), lay.cardX + lay.cardW - 28, cy + 0.5);
      });
      ctx.textAlign = 'center';
    }

    // 本人排名条
    const myY = this.closeRect.y - 46;
    ctx.fillStyle = 'rgba(255, 250, 236, 0.94)';
    ctx.strokeStyle = 'rgba(201, 150, 53, 0.45)';
    ctx.lineWidth = 1.2;
    roundRectPath(ctx, lay.cardX + 16, myY, lay.cardW - 32, 36, 12);
    ctx.fill();
    ctx.stroke();
    let myText = '我的排名：暂无成绩';
    if (this.snap?.myStatus === 'EXACT' && this.snap.myRank !== null) {
      myText = `我的排名：第 ${this.snap.myRank} 名 · ${formatScore(this.snap.myScore ?? 0)}`;
    } else if (this.snap?.myStatus === 'OVER_LIMIT') {
      myText = '我的排名：500+';
    }
    ctx.fillStyle = theme.tagText;
    ctx.font = `800 13px ${fontFamily}`;
    ctx.fillText(myText, lay.cardX + lay.cardW * 0.5, myY + 19);

    if (lay.hasFriend) {
      renderer.drawFriendRankButton(
        ctx,
        this.friendRect.x,
        this.friendRect.y,
        this.friendRect.w,
        this.friendRect.h,
        '好友榜',
        fontFamily,
        this.pressedId === 'friend'
      );
    }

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
