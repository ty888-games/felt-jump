/**
 * 统一多平台适配层（Web H5 / 小红书小工具 / 抖音小站）
 * - 小红书（xhs）：接入官方 Storage / writeTempFile / saveImageToPhotosAlbum（同步顶层）/
 *   postNote / interactionOpenApi（评论区 PK + miniToolSnapshotInfo）/
 *   setCloseRetentionEnabled（9.53.3+）/ submitScore & getRankList & getMyRank（9.51+）
 * - 抖音（douyin）：接入官方 dy.loadArchive / dy.saveArchive（全量快照防抖）、
 *   dy.vibrateShort / dy.vibrateLong 分级触感；绝不绕开 dy 访问 tt
 * - 核心业务代码禁止直接调用 localStorage、sessionStorage、navigator.vibrate、fetch 或平台私有 API
 */

export type PlatformId = 'web' | 'xhs' | 'douyin';
export type RankPeriod = 'day' | 'week' | 'all';

export interface RankEntry {
  rank: number;
  score: number;
  nickname: string;
}

export interface RankSnapshot {
  status: 'ok' | 'unready' | 'unauthorized' | 'error';
  list: RankEntry[];
  myStatus: 'EXACT' | 'OVER_LIMIT' | 'NO_SCORE' | 'NOT_PARTICIPATING' | 'UNKNOWN';
  myRank: number | null;
  myScore: number | null;
  message?: string;
}

export interface PkChallengeSnapshot {
  targetScore: number;
  characterId?: string;
  themeId?: string;
  stageName?: string;
}

interface XhsMiniToolApi {
  setStorage?: (opts: { key: string; data: string; encrypt?: boolean }) => Promise<{ errMsg?: string }>;
  getStorage?: (opts: { key: string; encrypt?: boolean }) => Promise<{ data?: string | null; errMsg?: string }>;
  writeTempFile?: (opts: { data: string }) => Promise<{ filePath: string; errMsg?: string }>;
  saveImageToPhotosAlbum?: (opts: { filePath: string }) => Promise<{ errMsg?: string }>;
  postNote?: (opts: {
    title?: string;
    content?: string;
    pageType?: 'photo_publish' | 'video_publish' | 'slides_edit';
    mediaInfo: { image_resources: Array<{ url: string }> };
  }) => Promise<{ errMsg?: string }>;
  interactionOpenApi?: (opts: {
    payload: {
      action: 'post_comment';
      content?: string;
      media_bean?: Array<{ media_type: 'image'; cover_image_url: string }>;
      miniToolSnapshotInfo?: string;
    };
    saveToAlbum?: boolean;
  }) => Promise<{ routed?: boolean; savedToAlbum?: boolean; albumFailReason?: string }>;
  setCloseRetentionEnabled?: (opts: { enabled: boolean }) => Promise<{ errMsg?: string }>;
  rewardAuthor?: () => Promise<{ errMsg?: string }>;
  submitScore?: (opts: { board?: number; score: number }) => Promise<{ score: number }>;
  getRankList?: (opts: {
    board?: number;
    period?: RankPeriod;
  }) => Promise<{ data: Array<{ rank: number; score: number; nickname?: string | null }> }>;
  getMyRank?: (opts: {
    board?: number;
    period?: RankPeriod;
  }) => Promise<{ status: string; rank: number | null; score: number | null }>;
  setImRankData?: (opts: {
    dataType: 0;
    value: string;
    display?: string;
  }) => Promise<{ errMsg?: string }>;
  getImRankList?: (opts: {
    dataType: 0;
    rankType: 'week' | 'month' | 'all';
    relationType?: 'friend';
    rankTitle?: string;
    suffix?: string;
  }) => Promise<{ errMsg?: string }>;
  getLaunchOptions?: () => Promise<{
    miniToolEnv?: { buildVersion?: number };
    miniToolSnapshotInfo?: string;
  }>;
  getWindowInfo?: () => Promise<Record<string, unknown>>;
}

interface XhsGlobal {
  miniTool?: XhsMiniToolApi;
  launchOptions?: {
    miniToolEnv?: { buildVersion?: number };
    miniToolSnapshotInfo?: string;
  };
}

interface DyGlobal {
  loadArchive?: () => Promise<{ ok: boolean; exist?: boolean; archive?: string }>;
  saveArchive?: (data: string) => Promise<{ ok: boolean }>;
  vibrateShort?: (opts?: { type?: 'heavy' | 'medium' | 'light' }) => void;
  vibrateLong?: (opts?: Record<string, unknown>) => void;
}

const BUILD_PLATFORM: PlatformId =
  import.meta.env.VITE_PLATFORM === 'xhs'
    ? 'xhs'
    : import.meta.env.VITE_PLATFORM === 'douyin'
    ? 'douyin'
    : 'web';

function getXhs(): XhsGlobal | null {
  const w = window as unknown as { xhs?: XhsGlobal };
  return w.xhs ?? null;
}

function getXhsMiniTool(): XhsMiniToolApi | null {
  const xhs = getXhs();
  return xhs && xhs.miniTool ? xhs.miniTool : null;
}

function getDyGlobal(): DyGlobal | null {
  const w = window as unknown as { dy?: DyGlobal };
  return w.dy ?? null;
}

function parseClientVersion(buildVersion: number): number {
  return Math.floor((Number(buildVersion) || 0) / 1000);
}

const RANK_CACHE_TTL_MS = 45_000;

class PlatformAdapter {
  readonly id: PlatformId = BUILD_PLATFORM;
  private memoryStore = new Map<string, string>();
  private storageReady = false;
  private dyArchiveLoaded = false;
  private dyArchiveTimer: number | null = null;
  private lastVibrateAt = 0;

  // 小红书海报临时文件路径（预写后供 JS-MEDIA-001 同步 click 顶层直接读取）
  private preparedPosterPath: string | null = null;
  private preparedPosterDataUrl: string | null = null;

  // 小红书榜单状态与 45s 缓存（防 2009 限频）；仅在未授权时静默后台上报，绝不隐藏排行榜入口
  private xhsRankAuthDeclined = false;
  private rankCache = new Map<RankPeriod, { at: number; snap: RankSnapshot }>();
  private xhsClientVersion = 0;
  private friendRankOpening = false;
  private lastFriendRankScore = 0;
  private rewardPending = false;

  get isWeb(): boolean {
    return BUILD_PLATFORM === 'web';
  }
  get isXhs(): boolean {
    return BUILD_PLATFORM === 'xhs';
  }
  get isDouyin(): boolean {
    return BUILD_PLATFORM === 'douyin';
  }

  /** 是否应该展示「全民排行」入口（仅小红书且客户端版本支持；未授权时绝不隐藏，下次点击可重新拉起授权） */
  canShowRankBoard(): boolean {
    if (BUILD_PLATFORM !== 'xhs') return false;
    const mt = getXhsMiniTool();
    if (!mt || typeof mt.getRankList !== 'function') return false;
    if (this.xhsClientVersion > 0 && this.xhsClientVersion < 9510) return false;
    return true;
  }

  /** 是否支持小红书 9.61+ 原生「好友榜」（平台半层展示互关好友真实头像与成绩） */
  canShowFriendRank(): boolean {
    if (BUILD_PLATFORM !== 'xhs') return false;
    const mt = getXhsMiniTool();
    if (!mt || typeof mt.getImRankList !== 'function') return false;
    if (this.xhsClientVersion > 0 && this.xhsClientVersion < 9610) return false;
    return true;
  }

  /** 读取小红书客户端版本号（忽略 buildVersion 末三位编译号） */
  async getXhsClientVersion(): Promise<number> {
    if (BUILD_PLATFORM !== 'xhs') return 0;
    if (this.xhsClientVersion > 0) return this.xhsClientVersion;
    const syncVer = parseClientVersion(Number(getXhs()?.launchOptions?.miniToolEnv?.buildVersion) || 0);
    if (syncVer > 0) {
      this.xhsClientVersion = syncVer;
      return syncVer;
    }
    const mt = getXhsMiniTool();
    if (!mt || typeof mt.getLaunchOptions !== 'function') return 0;
    try {
      const opts = await mt.getLaunchOptions();
      const ver = parseClientVersion(Number(opts?.miniToolEnv?.buildVersion) || 0);
      this.xhsClientVersion = ver;
      return ver;
    } catch {
      return 0;
    }
  }

  /** 探测小红书容器窗口安全区与宿主顶部胶囊位置（CSS px），不支持时返回 null */
  async readXhsSafeInsets(): Promise<{ top: number; hudTop: number; bottom: number } | null> {
    if (BUILD_PLATFORM !== 'xhs') return null;
    const mt = getXhsMiniTool();
    if (!mt || typeof mt.getWindowInfo !== 'function') return null;
    try {
      const info = await mt.getWindowInfo();
      if (!info || typeof info !== 'object') return null;
      const safeArea = info.safeArea as { top?: number; bottom?: number } | undefined;
      const winH = Number(info.windowHeight || info.screenHeight || 0);
      const statusBarH = Number(info.statusBarHeight || 0);
      const menuBtn = (info.menuButton || info.capsule || info.capsuleRect) as
        | { top?: number; bottom?: number }
        | undefined;
      const navH = Number(info.navigationBarHeight || 0);

      let statusTop = 0;
      if (safeArea && Number.isFinite(Number(safeArea.top))) statusTop = Math.max(statusTop, Number(safeArea.top));
      if (Number.isFinite(statusBarH) && statusBarH > 0) statusTop = Math.max(statusTop, statusBarH);

      const capsuleTop =
        menuBtn && Number.isFinite(Number(menuBtn.top)) && Number(menuBtn.top) > 0
          ? Number(menuBtn.top)
          : statusTop + 4;

      let capsuleBottom = 0;
      if (menuBtn && Number.isFinite(Number(menuBtn.bottom)) && Number(menuBtn.bottom) > 0) {
        capsuleBottom = Number(menuBtn.bottom);
      } else {
        capsuleBottom = Math.max(statusTop + 40, navH > 0 ? statusTop + navH : 0);
      }

      let bottom = 0;
      if (winH > 0 && safeArea && Number.isFinite(Number(safeArea.bottom))) {
        bottom = Math.max(0, winH - Number(safeArea.bottom));
      }
      return { top: capsuleTop, hudTop: capsuleBottom + 8, bottom };
    } catch {
      return null;
    }
  }

  /** 从小红书评论区 PK 卡片唤起时读取附加的挑战目标快照 */
  async readLaunchPkSnapshot(): Promise<PkChallengeSnapshot | null> {
    if (BUILD_PLATFORM !== 'xhs') return null;
    let raw = getXhs()?.launchOptions?.miniToolSnapshotInfo;
    if (!raw) {
      const mt = getXhsMiniTool();
      if (mt && typeof mt.getLaunchOptions === 'function') {
        try {
          const opts = await mt.getLaunchOptions();
          raw = opts?.miniToolSnapshotInfo;
        } catch {
          return null;
        }
      }
    }
    if (!raw || typeof raw !== 'string') return null;
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const targetScore = Number(parsed.targetScore);
      if (Number.isFinite(targetScore) && targetScore > 0) {
        return {
          targetScore: Math.floor(targetScore),
          characterId: typeof parsed.characterId === 'string' ? parsed.characterId : undefined,
          themeId: typeof parsed.themeId === 'string' ? parsed.themeId : undefined,
          stageName: typeof parsed.stageName === 'string' ? parsed.stageName : undefined,
        };
      }
    } catch {
      // 忽略无效快照
    }
    return null;
  }

  /** 启动时异步预热存储（Web / 小红书 9.46+ Storage / 抖音云存档） */
  async preloadStorageKeys(keys: string[]): Promise<void> {
    if (this.storageReady) return;
    this.storageReady = true;

    if (BUILD_PLATFORM === 'xhs') {
      const ver = await this.getXhsClientVersion();
      const mt = getXhsMiniTool();
      if (!mt || typeof mt.getStorage !== 'function' || (ver > 0 && ver < 9460)) return;
      for (const k of keys) {
        try {
          const res = await mt.getStorage({ key: k });
          if (res && typeof res.data === 'string') {
            this.memoryStore.set(k, res.data);
          }
        } catch {
          // 忽略未存过或低版本错误
        }
      }
      return;
    }

    if (BUILD_PLATFORM === 'douyin') {
      const dyApi = getDyGlobal();
      if (!dyApi || typeof dyApi.loadArchive !== 'function') return;
      try {
        const res = await dyApi.loadArchive();
        if (res && res.ok) {
          this.dyArchiveLoaded = true;
          if (res.exist && typeof res.archive === 'string') {
            const parsed = JSON.parse(res.archive) as Record<string, unknown>;
            if (parsed && typeof parsed === 'object') {
              for (const k of Object.keys(parsed)) {
                const v = parsed[k];
                if (typeof v === 'string') this.memoryStore.set(k, v);
              }
            }
          }
        }
      } catch {
        // 读档失败暂留内存，避免覆盖远端已有云档
      }
      return;
    }

    if (BUILD_PLATFORM === 'web') {
      try {
        for (const k of keys) {
          const val = window.localStorage.getItem(k);
          if (val !== null) this.memoryStore.set(k, val);
        }
      } catch {
        // 隐私模式受限
      }
    }
  }

  storageGet(key: string): string | null {
    if (this.memoryStore.has(key)) {
      return this.memoryStore.get(key) ?? null;
    }
    if (BUILD_PLATFORM === 'web') {
      try {
        const val = window.localStorage.getItem(key);
        if (val !== null) this.memoryStore.set(kOr(key), val);
        return val;
      } catch {
        return null;
      }
    }
    return null;
  }

  storageSet(key: string, value: string): void {
    this.memoryStore.set(key, value);

    if (BUILD_PLATFORM === 'xhs') {
      const mt = getXhsMiniTool();
      if (mt && typeof mt.setStorage === 'function' && (this.xhsClientVersion === 0 || this.xhsClientVersion >= 9460)) {
        mt.setStorage({ key, data: value }).catch(() => {});
      }
      return;
    }

    if (BUILD_PLATFORM === 'douyin') {
      if (!this.dyArchiveLoaded || this.dyArchiveTimer !== null) return;
      this.dyArchiveTimer = window.setTimeout(() => {
        this.dyArchiveTimer = null;
        const dyApi = getDyGlobal();
        if (!dyApi || typeof dyApi.saveArchive !== 'function') return;
        const snap: Record<string, string> = {};
        this.memoryStore.forEach((v, k) => {
          snap[k] = v;
        });
        dyApi.saveArchive(JSON.stringify(snap)).catch(() => {});
      }, 3000);
      return;
    }

    if (BUILD_PLATFORM === 'web') {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // 忽略存储限制
      }
    }
  }

  vibrate(kind: 'light' | 'medium' | 'heavy' = 'light'): void {
    const now = performance.now();
    if (now - this.lastVibrateAt < 65) return;
    this.lastVibrateAt = now;

    if (BUILD_PLATFORM === 'douyin') {
      const dyApi = getDyGlobal();
      if (!dyApi) return;
      if (kind === 'heavy' && typeof dyApi.vibrateLong === 'function') {
        try {
          dyApi.vibrateLong({});
        } catch {
          // 忽略
        }
        return;
      }
      if (typeof dyApi.vibrateShort === 'function') {
        try {
          dyApi.vibrateShort({ type: kind });
        } catch {
          // 忽略
        }
      }
      return;
    }

    if (BUILD_PLATFORM === 'xhs') {
      // 小红书官方 API 未列出 vibrateShort，降级不报错
      return;
    }

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(kind === 'heavy' ? 35 : kind === 'medium' ? 20 : 12);
      }
    } catch {
      // 忽略
    }
  }

  /** 是否支持小红书 9.53.3+ 赞赏能力（rewardAuthor） */
  canRewardAuthor(): boolean {
    if (BUILD_PLATFORM !== 'xhs') return false;
    const mt = getXhsMiniTool();
    if (!mt || typeof mt.rewardAuthor !== 'function') return false;
    if (this.xhsClientVersion > 0 && this.xhsClientVersion < 9533) return false;
    return true;
  }

  /** 调起小红书官方赞赏面板（无业务参数，不据 rewardAuthor:ok 推断实际支付金额） */
  async rewardAuthor(): Promise<string> {
    if (BUILD_PLATFORM !== 'xhs') return '仅小红书端支持赞赏';
    const mt = getXhsMiniTool();
    if (!mt || typeof mt.rewardAuthor !== 'function') return '当前版本暂不支持赞赏';
    if (this.xhsClientVersion > 0 && this.xhsClientVersion < 9533) return '请升级小红书至 9.53.3+';
    if (this.rewardPending) return '';
    this.rewardPending = true;
    try {
      await mt.rewardAuthor();
      return '感谢你的赞赏支持！';
    } catch {
      return '当前暂未打开赞赏面板';
    } finally {
      window.setTimeout(() => {
        this.rewardPending = false;
      }, 1500);
    }
  }

  /** 小红书 9.53.3+ 对局防误关挽留弹窗开关 */
  setCloseRetention(enabled: boolean): void {
    if (BUILD_PLATFORM !== 'xhs') return;
    const mt = getXhsMiniTool();
    if (!mt || typeof mt.setCloseRetentionEnabled !== 'function') return;
    if (this.xhsClientVersion > 0 && this.xhsClientVersion < 9533) return;
    mt.setCloseRetentionEnabled({ enabled }).catch(() => {});
  }

  /** 结算时预先异步写入临时海报文件（供 JS-MEDIA-001 同步保存相册与发笔记/评论复用） */
  preparePosterTempFile(dataUrl: string): void {
    this.preparedPosterPath = null;
    this.preparedPosterDataUrl = dataUrl;
    if (BUILD_PLATFORM !== 'xhs') return;
    const mt = getXhsMiniTool();
    if (!mt || typeof mt.writeTempFile !== 'function') return;
    mt.writeTempFile({ data: dataUrl })
      .then((res) => {
        if (this.preparedPosterDataUrl === dataUrl && res && res.filePath) {
          this.preparedPosterPath = res.filePath;
        }
      })
      .catch(() => {});
  }

  /** 读取已预写好的临时海报路径（供 click 监听内直接调用 saveImageToPhotosAlbum，满足 JS-MEDIA-001 静态检查） */
  getPreparedPosterPath(): string | null {
    return this.preparedPosterPath;
  }

  /**
   * Web 端下载海报（小红书端的 saveImageToPhotosAlbum 已直接放在 click 监听回调顶层以通过静态审计）
   */
  downloadPosterWeb(fallbackDataUrl: string, filename: string, onStatus: (msg: string) => void): void {
    if (BUILD_PLATFORM === 'web') {
      try {
        const a = document.createElement('a');
        a.href = fallbackDataUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        onStatus('战绩卡 PNG 已开始下载');
      } catch {
        onStatus('请长按或右键保存战绩卡');
      }
      return;
    }

    onStatus('请在当前端截图保存战绩');
  }

  /** 小红书一键发战绩笔记（postNote） */
  async postXhsNote(opts: {
    title: string;
    content: string;
    fallbackDataUrl: string;
  }): Promise<string> {
    if (BUILD_PLATFORM !== 'xhs') return '仅小红书端支持一键发笔记';
    const mt = getXhsMiniTool();
    if (!mt || typeof mt.postNote !== 'function') return '当前版本暂不支持发笔记';
    const url = this.preparedPosterPath || opts.fallbackDataUrl;
    try {
      await mt.postNote({
        title: opts.title.slice(0, 20),
        content: opts.content.slice(0, 1000),
        pageType: 'photo_publish',
        mediaInfo: { image_resources: [{ url }] },
      });
      return '已打开笔记发布页！';
    } catch {
      return '未能打开笔记发布页';
    }
  }

  /** 小红书 9.49+ 一键评论区晒分 PK（携带 miniToolSnapshotInfo） */
  async postXhsCommentPk(opts: {
    content: string;
    snapshot: PkChallengeSnapshot;
    fallbackDataUrl: string;
  }): Promise<string> {
    if (BUILD_PLATFORM !== 'xhs') return '仅小红书端支持评论区 PK';
    const mt = getXhsMiniTool();
    if (!mt || typeof mt.interactionOpenApi !== 'function') return '当前版本暂不支持评论区 PK';
    if (this.xhsClientVersion > 0 && this.xhsClientVersion < 9490) return '请升级小红书体验评论 PK';

    let imgPath = this.preparedPosterPath;
    if (!imgPath && typeof mt.writeTempFile === 'function') {
      try {
        const temp = await mt.writeTempFile({ data: opts.fallbackDataUrl });
        if (temp && temp.filePath) {
          imgPath = temp.filePath;
          this.preparedPosterPath = temp.filePath;
        }
      } catch {
        // 允许仅发文字评论
      }
    }

    try {
      await mt.interactionOpenApi({
        payload: {
          action: 'post_comment',
          content: opts.content,
          media_bean: imgPath ? [{ media_type: 'image', cover_image_url: imgPath }] : undefined,
          miniToolSnapshotInfo: JSON.stringify(opts.snapshot).slice(0, 1800),
        },
        saveToAlbum: true,
      });
      return '已打开评论区 PK！';
    } catch {
      return '未能唤起评论区';
    }
  }

  /** 小红书 9.51+ 提交排行榜成绩（限制 ±1,000,000，防 1004）；未授权时默认静默跳过后台上报，不打扰玩家 */
  async submitXhsScore(score: number, force = false): Promise<void> {
    if (BUILD_PLATFORM !== 'xhs') return;
    if (!force && this.xhsRankAuthDeclined) return;
    const mt = getXhsMiniTool();
    if (!mt || typeof mt.submitScore !== 'function') return;
    if (this.xhsClientVersion > 0 && this.xhsClientVersion < 9510) return;
    const clamped = Math.max(-1_000_000, Math.min(1_000_000, Math.floor(score)));
    if (clamped <= 0) return;
    try {
      await mt.submitScore({ board: 1, score: clamped });
      this.xhsRankAuthDeclined = false;
      this.rankCache.clear();
    } catch (err) {
      const code = (err as { errCode?: number } | null)?.errCode;
      if (code === 1005) this.xhsRankAuthDeclined = true;
    }
  }

  /** 小红书 9.51+ 读取排行榜与个人排名（仅缓存 ok 态 45s 防 2009 限频；未授权每次点击都重新请求拉起授权） */
  async fetchXhsRank(period: RankPeriod, force = false, pendingBestScore = 0): Promise<RankSnapshot> {
    if (BUILD_PLATFORM !== 'xhs') {
      return { status: 'unauthorized', list: [], myStatus: 'UNKNOWN', myRank: null, myScore: null, message: '暂未开通榜单' };
    }
    const cached = this.rankCache.get(period);
    if (!force && cached && cached.snap.status === 'ok' && Date.now() - cached.at < RANK_CACHE_TTL_MS) {
      return cached.snap;
    }
    const mt = getXhsMiniTool();
    if (!mt || typeof mt.getRankList !== 'function') {
      return { status: 'unauthorized', list: [], myStatus: 'UNKNOWN', myRank: null, myScore: null, message: '当前环境不支持榜单' };
    }
    try {
      const boardRes = await mt.getRankList({ board: 1, period });
      this.xhsRankAuthDeclined = false;
      const list: RankEntry[] = (boardRes?.data ?? []).map((item) => ({
        rank: item.rank,
        score: item.score,
        nickname: item.nickname || '小红薯',
      }));
      let myStatus: RankSnapshot['myStatus'] = 'UNKNOWN';
      let myRank: number | null = null;
      let myScore: number | null = null;
      if (typeof mt.getMyRank === 'function') {
        const my = await mt.getMyRank({ board: 1, period });
        if (my) {
          myStatus = (my.status as RankSnapshot['myStatus']) || 'UNKNOWN';
          myRank = my.rank ?? null;
          myScore = my.score ?? null;
        }
      }
      // 授权通过后若本地有更高未上榜成绩，顺手补传一次
      if (pendingBestScore > 0 && (myScore === null || pendingBestScore > myScore)) {
        void this.submitXhsScore(pendingBestScore, true);
      }
      const snap: RankSnapshot = { status: 'ok', list, myStatus, myRank, myScore };
      this.rankCache.set(period, { at: Date.now(), snap });
      return snap;
    } catch (err) {
      const code = (err as { errCode?: number } | null)?.errCode;
      if (code === 1005) {
        this.xhsRankAuthDeclined = true;
        return { status: 'unauthorized', list: [], myStatus: 'UNKNOWN', myRank: null, myScore: null, message: '未开启排行榜授权' };
      }
      if (code === 2002) {
        return { status: 'unready', list: [], myStatus: 'UNKNOWN', myRank: null, myScore: null, message: '榜单正在准备中…' };
      }
      return { status: 'error', list: [], myStatus: 'UNKNOWN', myRank: null, myScore: null, message: '暂时无法读取榜单' };
    }
  }

  /** 小红书 9.61+ 上报好友榜成绩（写分不弹授权窗，仅刷新纪录时上报） */
  async submitXhsFriendRankScore(score: number): Promise<void> {
    if (BUILD_PLATFORM !== 'xhs') return;
    const mt = getXhsMiniTool();
    if (!mt || typeof mt.setImRankData !== 'function') return;
    if (this.xhsClientVersion > 0 && this.xhsClientVersion < 9610) return;
    const clamped = Math.max(-1_000_000, Math.min(1_000_000, Math.floor(score)));
    if (clamped <= 0 || clamped <= this.lastFriendRankScore) return;
    try {
      await mt.setImRankData({ dataType: 0, value: String(clamped) });
      this.lastFriendRankScore = clamped;
    } catch {
      // 写分失败静默忽略，不影响核心游玩
    }
  }

  /** 小红书 9.61+ 拉起平台原生好友榜半屏弹窗（自带互关好友真实头像） */
  async openXhsFriendRank(): Promise<string> {
    if (BUILD_PLATFORM !== 'xhs') return '仅小红书端支持好友榜';
    const mt = getXhsMiniTool();
    if (!mt || typeof mt.getImRankList !== 'function') return '当前版本暂不支持好友榜';
    if (this.xhsClientVersion > 0 && this.xhsClientVersion < 9610) return '请升级小红书至 9.61+ 查看好友榜';
    if (this.friendRankOpening) return '';
    this.friendRankOpening = true;
    try {
      await mt.getImRankList({
        dataType: 0,
        rankType: 'all',
        relationType: 'friend',
        rankTitle: '好友排行榜',
        suffix: '分',
      });
      return '';
    } catch {
      return '未能打开好友榜，请稍后再试';
    } finally {
      window.setTimeout(() => {
        this.friendRankOpening = false;
      }, 800);
    }
  }
}

function kOr(k: string): string {
  return k;
}

export const platform = new PlatformAdapter();
