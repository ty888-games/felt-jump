export type GameMode = 'ready' | 'playing' | 'over';
export type PlatformKind = 'stick' | 'button' | 'cloud';

export interface Platform {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: PlatformKind;
  colorIndex: number;
  /** 横向移动速度（button 类使用） */
  vx: number;
  /** 踩中后弹动下压动画 */
  bounceOffset: number;
  /** 是否具有弹簧线轴 */
  hasSpring: boolean;
  springAnim: number;
  /** 云朵踩碎标记 */
  broken: boolean;
  breakTimer: number;
}

export interface HookRing {
  id: number;
  x: number;
  y: number;
  radius: number;
  colorIndex: number;
  cooldown: number;
  pulse: number;
  used: boolean;
}

export interface Pickup {
  id: number;
  x: number;
  y: number;
  kind: 'star' | 'plane' | 'magnet';
  phase: number;
  collected: boolean;
}

export interface Enemy {
  id: number;
  x: number;
  y: number;
  vx: number;
  minX: number;
  maxX: number;
  phase: number;
  alive: boolean;
  fallVy: number;
  rot: number;
}

export interface YarnBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  rot: number;
  life: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'puff' | 'star' | 'thread';
  rot: number;
  vrot: number;
  gravity: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface BgCloud {
  x: number;
  y: number;
  scale: number;
  seed: number;
}

export interface BgPaperStar {
  x: number;
  y: number;
  size: number;
  rot: number;
  alt: boolean;
}

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  squashX: number;
  squashY: number;
  flipAngle: number;
  flipTimer: number;
  planeTimer: number;
  magnetTimer: number;
  hookTargetId: number | null;
  hookTimer: number;
  hookX: number;
  hookY: number;
  dizzy: boolean;
  scarfWave: number;
  shootAnim: number;
}

export interface HitRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GameHudCallbacks {
  onScore?: (score: number, best: number, isNewBest: boolean) => void;
  onSound?: (key: import('../audio/SoundEngine').SoundKey) => void;
  onVibrate?: (kind: 'light' | 'medium' | 'heavy') => void;
}
