import { platform } from '../platform/PlatformAdapter';

export type SoundKey =
  | 'jump'
  | 'spring'
  | 'cloud'
  | 'hook'
  | 'plane'
  | 'star'
  | 'shoot'
  | 'bonk'
  | 'click'
  | 'over';

interface PooledTrack {
  play(restart?: boolean): void;
  pause(): void;
}

interface DyAudioCtx {
  src: string;
  loop: boolean;
  volume: number;
  seek?: (pos: number) => void;
  play: () => void;
  pause: () => void;
}

interface DyAudioGlobal {
  createInnerAudioContext?: () => DyAudioCtx;
  onAudioInterruptionBegin?: (fn: () => void) => void;
  onAudioInterruptionEnd?: (fn: () => void) => void;
}

const SOUND_PATHS: Record<SoundKey, string> = {
  jump: 'assets/audio/jump.mp3',
  spring: 'assets/audio/spring.mp3',
  cloud: 'assets/audio/cloud.mp3',
  hook: 'assets/audio/hook.mp3',
  plane: 'assets/audio/plane.mp3',
  star: 'assets/audio/star.mp3',
  shoot: 'assets/audio/shoot.mp3',
  bonk: 'assets/audio/bonk.mp3',
  click: 'assets/audio/click.mp3',
  over: 'assets/audio/over.mp3',
};

const STORAGE_KEY = 'felt_jump_sound';

function getDy(): DyAudioGlobal | null {
  const w = window as unknown as { dy?: DyAudioGlobal };
  return w.dy ?? null;
}

function createSlot(src: string, volume: number): PooledTrack {
  const dyApi = getDy();
  if (dyApi && typeof dyApi.createInnerAudioContext === 'function') {
    try {
      const ctx = dyApi.createInnerAudioContext();
      ctx.src = src;
      ctx.loop = false;
      ctx.volume = volume;
      return {
        play(restart = true) {
          try {
            if (restart && typeof ctx.seek === 'function') ctx.seek(0);
            ctx.play();
          } catch {
            // 忽略
          }
        },
        pause() {
          try {
            ctx.pause();
          } catch {
            // 忽略
          }
        },
      };
    } catch {
      // 回退 HTML Audio
    }
  }
  if (typeof Audio === 'function') {
    try {
      const el = new Audio(src);
      el.loop = false;
      el.volume = volume;
      el.preload = 'auto';
      return {
        play(restart = true) {
          try {
            if (restart) el.pause();
            const p = el.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch {
            // 忽略
          }
        },
        pause() {
          try {
            el.pause();
          } catch {
            // 忽略
          }
        },
      };
    } catch {
      // 忽略
    }
  }
  return { play() {}, pause() {} };
}

/**
 * 抖音小站离线 MP3 固定 2 槽位对象池播放器（杜绝 perf.audio-unpooled-new 与 common.runtime-audio）
 */
export class SoundEngine {
  private enabled = true;
  private paused = false;
  private initialized = false;
  private interruptionBound = false;
  private pools: Partial<Record<SoundKey, PooledTrack[]>> = {};
  private poolIdx: Partial<Record<SoundKey, number>> = {};

  constructor() {
    this.syncFromStorage();
  }

  syncFromStorage(): void {
    const val = platform.storageGet(STORAGE_KEY);
    if (val === '0') this.enabled = false;
    else if (val === '1') this.enabled = true;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    platform.storageSet(STORAGE_KEY, this.enabled ? '1' : '0');
    if (this.enabled) {
      this.unlock();
      this.play('click');
    }
    return this.enabled;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  unlock(): void {
    this.ensureInit();
  }

  private ensureInit(): void {
    if (this.initialized) return;
    this.initialized = true;
    (Object.keys(SOUND_PATHS) as SoundKey[]).forEach((key) => {
      const vol = key === 'click' ? 0.55 : key === 'jump' ? 0.58 : key === 'over' ? 0.72 : 0.78;
      this.pools[key] = [
        createSlot(SOUND_PATHS[key], vol),
        createSlot(SOUND_PATHS[key], vol),
      ];
      this.poolIdx[key] = 0;
    });
    if (!this.interruptionBound) {
      const dyApi = getDy();
      if (dyApi && typeof dyApi.onAudioInterruptionBegin === 'function') {
        this.interruptionBound = true;
        dyApi.onAudioInterruptionBegin(() => {
          this.paused = true;
        });
      }
      if (dyApi && typeof dyApi.onAudioInterruptionEnd === 'function') {
        dyApi.onAudioInterruptionEnd(() => {
          this.paused = false;
        });
      }
    }
  }

  play(key: SoundKey): void {
    if (!this.enabled || this.paused) return;
    this.ensureInit();
    const list = this.pools[key];
    if (!list || list.length === 0) return;
    const idx = (this.poolIdx[key] ?? 0) % list.length;
    this.poolIdx[key] = idx + 1;
    list[idx].play(true);
  }
}
