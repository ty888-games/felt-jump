/**
 * 通用几何与兼容绘图工具（禁止直接调用 ctx.roundRect，兼容 Android 8.1 WebView 61）
 */

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function parseHexByte(hex: string, idx: number): number {
  const s = hex.charAt(0) === '#' ? hex.slice(1) : hex;
  const val = parseInt(s.slice(idx, idx + 2), 16);
  return Number.isFinite(val) ? val : 0;
}

/** 轻量 #rrggbb 线性 RGB 插值（无正则开销，适合每帧高度背景渐变） */
export function lerpColor(hexA: string, hexB: string, rawT: number): string {
  const t = clamp(rawT, 0, 1);
  if (t <= 0) return hexA;
  if (t >= 1) return hexB;
  const r = Math.round(lerp(parseHexByte(hexA, 0), parseHexByte(hexB, 0), t));
  const g = Math.round(lerp(parseHexByte(hexA, 2), parseHexByte(hexB, 2), t));
  const b = Math.round(lerp(parseHexByte(hexA, 4), parseHexByte(hexB, 4), t));
  return `rgb(${r}, ${g}, ${b})`;
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function pointInRect(
  px: number,
  py: number,
  r: { x: number; y: number; w: number; h: number }
): boolean {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

export function formatScore(n: number, digits = 5): string {
  const s = String(Math.max(0, Math.floor(n)));
  return s.length >= digits ? s : '0'.repeat(digits - s.length) + s;
}
