import { SoundEngine } from '../audio/SoundEngine';
import { GameEngine } from '../game/GameEngine';
import { platform } from '../platform/PlatformAdapter';
import { FeltRenderer } from '../render/FeltRenderer';

export interface BandRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  cx: number;
}

export interface HitboxResult {
  x: number;
  y: number;
  w: number;
  h: number;
  collided?: boolean;
  reason?: string;
}

export interface DouyinHostApp {
  W: number;
  H: number;
  canvas: HTMLCanvasElement;
  font: string;
  box: { left: number; top: number; right: number; bottom: number } | null;
  safe: { left: number; top: number; right: number; bottom: number };
  store: {
    best: number;
    recordBest: (score: number) => void;
  };
  sound: SoundEngine;
  renderer: FeltRenderer;
  previewGame: GameEngine;
  playGame: GameEngine;
  centeredBand: (yTop: number, yBottom: number) => BandRect;
  placeCenteredHitbox: (spec: {
    width: number;
    height: number;
    hardMinWidth?: number;
    minHeight?: number;
    preferredY: number;
    bottomGap?: number;
    avoidGap?: number;
    lockSize?: boolean;
  }) => HitboxResult;
  isPointInteractive: (point: { x: number; y: number }, options?: Record<string, unknown>) => boolean;
  applyDesignTransform: (ctx: CanvasRenderingContext2D) => void;
  invalidate: () => void;
  vibrate: (kind?: 'light' | 'medium' | 'heavy') => void;
}

export interface DouyinScene {
  mount: (app: DouyinHostApp) => void;
  unmount: () => void;
  onLayout?: () => void;
  cancelPress?: () => void;
  update: (dt: number) => boolean | void;
  onPointer: (
    type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
    point: { x: number; y: number },
    e: PointerEvent
  ) => void | 'enter-detail';
  render: (ctx: CanvasRenderingContext2D) => void;
}

export function createVibrateHelper() {
  return (kind: 'light' | 'medium' | 'heavy' = 'light') => {
    platform.vibrate(kind);
  };
}
