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

const SOUND_PATHS: Record<SoundKey, string> = {
  jump: './assets/audio/jump.mp3',
  spring: './assets/audio/spring.mp3',
  cloud: './assets/audio/cloud.mp3',
  hook: './assets/audio/hook.mp3',
  plane: './assets/audio/plane.mp3',
  star: './assets/audio/star.mp3',
  shoot: './assets/audio/shoot.mp3',
  bonk: './assets/audio/bonk.mp3',
  click: './assets/audio/click.mp3',
  over: './assets/audio/over.mp3',
};

const STORAGE_KEY = 'felt_jump_sound';

/**
 * Web / 小红书离线 MP3 池化播放器（零 Web Audio 振荡器 API，100% 兼容离线容器）
 */
export class SoundEngine {
  private enabled = true;
  private paused = false;
  private initialized = false;
  private pools: Partial<Record<SoundKey, HTMLAudioElement[]>> = {};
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
    if (this.initialized || typeof Audio !== 'function') return;
    this.initialized = true;
    (Object.keys(SOUND_PATHS) as SoundKey[]).forEach((key) => {
      const vol = key === 'click' ? 0.55 : key === 'jump' ? 0.58 : key === 'over' ? 0.72 : 0.78;
      const slots: HTMLAudioElement[] = [];
      for (let i = 0; i < 2; i++) {
        try {
          const el = new Audio(SOUND_PATHS[key]);
          el.preload = 'auto';
          el.volume = vol;
          slots.push(el);
        } catch {
          // 忽略创建失败
        }
      }
      this.pools[key] = slots;
      this.poolIdx[key] = 0;
    });
  }

  play(key: SoundKey): void {
    if (!this.enabled || this.paused) return;
    this.ensureInit();
    const list = this.pools[key];
    if (!list || list.length === 0) return;
    const idx = (this.poolIdx[key] ?? 0) % list.length;
    this.poolIdx[key] = idx + 1;
    const el = list[idx];
    try {
      el.currentTime = 0;
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // 忽略未解锁播放限制
    }
  }
}
