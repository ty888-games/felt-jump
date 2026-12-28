/**
 * 轻量离线图片资源加载器（Web H5 / 小红书小工具 / 抖音小站通用）
 * - 严格使用相对路径加载包内 PNG/JPG（零外部 CDN、零 fetch/XHR、零 .webp）
 * - 加载完成前平滑返回 null，由渲染器回退至渐变底色/占位，绝不白屏或报错
 */

const BASE_PREFIX = import.meta.env.VITE_PLATFORM === 'douyin' ? '' : './';

class AssetLoader {
  private cache = new Map<string, HTMLImageElement>();
  private loading = new Set<string>();
  private listeners = new Set<() => void>();

  private resolveUrl(relPath: string): string {
    const clean = relPath.replace(/^\.\//, '');
    return `${BASE_PREFIX}${clean}`;
  }

  /** 按相对路径读取已就绪图片（未就绪会自动触发异步加载并返回 null） */
  getImage(relPath: string | undefined): HTMLImageElement | null {
    if (!relPath) return null;
    const cached = this.cache.get(relPath);
    if (cached) {
      return cached.complete && cached.naturalWidth > 0 ? cached : null;
    }
    this.requestLoad(relPath);
    return null;
  }

  requestLoad(relPath: string): void {
    if (!relPath || this.cache.has(relPath) || this.loading.has(relPath)) return;
    if (typeof Image !== 'function') return;
    this.loading.add(relPath);
    const img = new Image();
    img.onload = () => {
      this.loading.delete(relPath);
      this.cache.set(relPath, img);
      this.emit();
    };
    img.onerror = () => {
      this.loading.delete(relPath);
      this.cache.set(relPath, img);
    };
    img.src = this.resolveUrl(relPath);
  }

  preloadAll(paths: string[]): void {
    for (let i = 0; i < paths.length; i++) {
      this.requestLoad(paths[i]);
    }
  }

  onLoad(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }
}

export const assetLoader = new AssetLoader();
