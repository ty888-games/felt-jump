import { formatScore, roundRectPath } from '../game/math';
import { assetLoader } from '../render/AssetLoader';
import { FeltRenderer } from '../render/FeltRenderer';
import { skinManager } from '../skins/registry';

export interface PosterPayload {
  score: number;
  bestScore: number;
  starsRun: number;
  stageName: string;
  isNewBest: boolean;
  fontFamily: string;
}

/**
 * 结算战绩海报生成器（600×800，3:4 比例适配小红书笔记与封面）
 * 仅在结算时按需生成一次并缓存 PNG Data URL，不在游戏循环内调用。
 */
export function generateResultPoster(renderer: FeltRenderer, info: PosterPayload): string {
  const W = 600;
  const H = 800;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return '';

  const theme = skinManager.getTheme();
  const charSkin = skinManager.getCharacter();

  // 背景图或渐变
  const bgImg = assetLoader.getImage(theme.bgImagePath);
  if (bgImg) {
    ctx.drawImage(bgImg, 0, 0, W, H);
    ctx.fillStyle = 'rgba(255, 250, 240, 0.12)';
    ctx.fillRect(0, 0, W, H);
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, theme.bgTop);
    g.addColorStop(1, theme.bgBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    if (theme.decorStyle === 'doodle') {
      ctx.strokeStyle = theme.ribLight;
      ctx.lineWidth = 1.5;
      for (let x = 0; x < W; x += 40) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      }
      for (let y = 0; y < H; y += 40) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
    } else {
      ctx.fillStyle = theme.ribLight;
      for (let x = 0; x < W; x += 12) ctx.fillRect(x, 0, 3, H);
    }
  }

  // 主体手账卡片
  renderer.drawStitchedTag(ctx, 48, 56, W - 96, H - 112, theme, true);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = theme.tagText;
  ctx.font = `900 54px ${info.fontFamily}`;
  ctx.fillText('跳出大气层', W * 0.5, 136);

  ctx.fillStyle = theme.tagSubText;
  ctx.font = `700 22px ${info.fontFamily}`;
  ctx.fillText(info.isNewBest ? '刷新最高纪录！' : `本局抵达 · ${info.stageName || '晴空层'}`, W * 0.5, 192);

  // 角色高清立绘 + 脚下踏板
  ctx.fillStyle = theme.stickColors[0];
  roundRectPath(ctx, W * 0.5 - 92, 392, 184, 30, 15);
  ctx.fill();
  renderer.drawCharacterPreview(ctx, charSkin, W * 0.5, 336, 2.35, 0.3);

  // 分数大字
  ctx.fillStyle = theme.primaryBtnBg;
  ctx.font = `900 84px ${info.fontFamily}`;
  ctx.fillText(formatScore(info.score), W * 0.5, 514);

  // 统计胶囊
  ctx.fillStyle = 'rgba(255, 250, 236, 0.9)';
  roundRectPath(ctx, 118, 580, W - 236, 62, 18);
  ctx.fill();
  ctx.strokeStyle = theme.tagBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = theme.tagText;
  ctx.font = `700 24px ${info.fontFamily}`;
  ctx.fillText(`最高 ${formatScore(info.bestScore)}   ·   星星 ${info.starsRun}`, W * 0.5, 612);

  ctx.fillStyle = theme.tagSubText;
  ctx.font = `600 18px ${info.fontFamily}`;
  ctx.fillText(`${charSkin.name} × ${theme.name}  ·  来挑战我的高度吧！`, W * 0.5, 692);

  return c.toDataURL('image/png');
}
