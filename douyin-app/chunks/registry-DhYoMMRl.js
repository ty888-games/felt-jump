var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
const BUILD_PLATFORM = "douyin";
function getDyGlobal() {
  const w = window;
  return w.dy ?? null;
}
class PlatformAdapter {
  constructor() {
    __publicField(this, "id", BUILD_PLATFORM);
    __publicField(this, "memoryStore", /* @__PURE__ */ new Map());
    __publicField(this, "storageReady", false);
    __publicField(this, "dyArchiveLoaded", false);
    __publicField(this, "dyArchiveTimer", null);
    __publicField(this, "lastVibrateAt", 0);
    // 小红书海报临时文件路径（预写后供 JS-MEDIA-001 同步 click 顶层直接读取）
    __publicField(this, "preparedPosterPath", null);
    __publicField(this, "preparedPosterDataUrl", null);
    // 小红书榜单状态与 45s 缓存（防 2009 限频）
    __publicField(this, "xhsRankDisabled", false);
    __publicField(this, "rankCache", /* @__PURE__ */ new Map());
    __publicField(this, "xhsClientVersion", 0);
  }
  get isWeb() {
    return BUILD_PLATFORM === "web";
  }
  get isXhs() {
    return BUILD_PLATFORM === "xhs";
  }
  get isDouyin() {
    return BUILD_PLATFORM === "douyin";
  }
  /** 是否应该展示「榜单」入口（仅小红书且未被判定未授权） */
  canShowRankBoard() {
    return false;
  }
  /** 读取小红书客户端版本号（忽略 buildVersion 末三位编译号） */
  async getXhsClientVersion() {
    return 0;
  }
  /** 从小红书评论区 PK 卡片唤起时读取附加的挑战目标快照 */
  async readLaunchPkSnapshot() {
    return null;
  }
  /** 启动时异步预热存储（Web / 小红书 9.46+ Storage / 抖音云存档） */
  async preloadStorageKeys(keys) {
    if (this.storageReady) return;
    this.storageReady = true;
    {
      const dyApi = getDyGlobal();
      if (!dyApi || typeof dyApi.loadArchive !== "function") return;
      try {
        const res = await dyApi.loadArchive();
        if (res && res.ok) {
          this.dyArchiveLoaded = true;
          if (res.exist && typeof res.archive === "string") {
            const parsed = JSON.parse(res.archive);
            if (parsed && typeof parsed === "object") {
              for (const k of Object.keys(parsed)) {
                const v = parsed[k];
                if (typeof v === "string") this.memoryStore.set(k, v);
              }
            }
          }
        }
      } catch {
      }
      return;
    }
  }
  storageGet(key) {
    if (this.memoryStore.has(key)) {
      return this.memoryStore.get(key) ?? null;
    }
    return null;
  }
  storageSet(key, value) {
    this.memoryStore.set(key, value);
    {
      if (!this.dyArchiveLoaded || this.dyArchiveTimer !== null) return;
      this.dyArchiveTimer = window.setTimeout(() => {
        this.dyArchiveTimer = null;
        const dyApi = getDyGlobal();
        if (!dyApi || typeof dyApi.saveArchive !== "function") return;
        const snap = {};
        this.memoryStore.forEach((v, k) => {
          snap[k] = v;
        });
        dyApi.saveArchive(JSON.stringify(snap)).catch(() => {
        });
      }, 3e3);
      return;
    }
  }
  vibrate(kind = "light") {
    const now = performance.now();
    if (now - this.lastVibrateAt < 65) return;
    this.lastVibrateAt = now;
    {
      const dyApi = getDyGlobal();
      if (!dyApi) return;
      if (kind === "heavy" && typeof dyApi.vibrateLong === "function") {
        try {
          dyApi.vibrateLong({});
        } catch {
        }
        return;
      }
      if (typeof dyApi.vibrateShort === "function") {
        try {
          dyApi.vibrateShort({ type: kind });
        } catch {
        }
      }
      return;
    }
  }
  /** 小红书 9.53.3+ 对局防误关挽留弹窗开关 */
  setCloseRetention(enabled) {
    return;
  }
  /** 结算时预先异步写入临时海报文件（供 JS-MEDIA-001 同步保存相册与发笔记/评论复用） */
  preparePosterTempFile(dataUrl) {
    this.preparedPosterPath = null;
    this.preparedPosterDataUrl = dataUrl;
    return;
  }
  /**
   * 同步顶层保存海报（严格遵守小红书 JS-MEDIA-001：必须在 click 监听回调同步顶层直接调用！）
   */
  savePosterSync(fallbackDataUrl, filename, onStatus) {
    onStatus("请在当前端截图保存战绩");
  }
  /** 小红书一键发战绩笔记（postNote） */
  async postXhsNote(opts) {
    return "仅小红书端支持一键发笔记";
  }
  /** 小红书 9.49+ 一键评论区晒分 PK（携带 miniToolSnapshotInfo） */
  async postXhsCommentPk(opts) {
    return "仅小红书端支持评论区 PK";
  }
  /** 小红书 9.51+ 提交排行榜成绩（限制 ±1,000,000，防 1004） */
  async submitXhsScore(score) {
    return;
  }
  /** 小红书 9.51+ 读取排行榜与个人排名（内置 45s 缓存防 2009 限频） */
  async fetchXhsRank(period, force = false) {
    {
      return { status: "unauthorized", list: [], myStatus: "UNKNOWN", myRank: null, myScore: null, message: "暂未开通榜单" };
    }
  }
}
const platform = new PlatformAdapter();
const THEME_STORAGE_KEY = "felt_jump_theme";
const CHAR_STORAGE_KEY = "felt_jump_character";
const BUILTIN_THEMES = [
  {
    id: "sky-clouds",
    name: "晴空云海",
    subtitle: "实景蓝天白云",
    decorStyle: "felt",
    bgImagePath: "assets/bgs/sky-clouds.jpg",
    bgOverlayAlpha: 0.14,
    bgTop: "#6ea8dc",
    bgBottom: "#a7d2ec",
    altitudeStages: [
      { height: 0, name: "晴空层", bgTop: "#6ea8dc", bgBottom: "#a7d2ec", nightAlpha: 0 },
      { height: 1500, name: "云海层", bgTop: "#5694cf", bgBottom: "#93c5e6", nightAlpha: 0.14 },
      { height: 3500, name: "霞光层", bgTop: "#6f6ea8", bgBottom: "#e39e97", nightAlpha: 0.46 },
      { height: 6500, name: "星穹层", bgTop: "#162040", bgBottom: "#354878", nightAlpha: 0.85 }
    ],
    ribLight: "rgba(255, 255, 255, 0.08)",
    ribDark: "rgba(42, 74, 96, 0.04)",
    shadowColor: "rgba(28, 48, 72, 0.28)",
    cloudFill: "#f7f1e3",
    cloudEdge: "#dfd2bb",
    stitchColor: "#b7a387",
    paperStarFill: "#fff3c4",
    paperStarAlt: "#ffd54f",
    rulerBg: "#dfb986",
    rulerEdge: "#ad8250",
    rulerTick: "#755029",
    rulerText: "#623f1d",
    stickColors: ["#8ed49c", "#f5aba7", "#fae078", "#a3cdf0"],
    stickHighlight: "rgba(255, 255, 255, 0.46)",
    buttonColors: ["#f19076", "#b196db", "#6ec4b5", "#f0be58"],
    cloudPlatFill: "#fbf6ec",
    cloudPlatEdge: "#dfd1ba",
    tagBg: "#f6efe0",
    tagBorder: "#c9b492",
    tagStitch: "#8b704e",
    tagText: "#35271a",
    tagSubText: "#6e543a",
    pinColor: "#8d969d",
    primaryBtnBg: "#e26f50",
    primaryBtnShadow: "#a9482e",
    primaryBtnText: "#fffaf0",
    secondaryBtnBg: "#f8f2e4",
    secondaryBtnText: "#4c3823",
    dashThreadColor: "rgba(255, 250, 238, 0.5)",
    accentColor: "#f3b446",
    starColor: "#ffd447",
    starEdge: "#c2881a",
    hookColor: "#f2826e",
    hookString: "#fff4e2"
  },
  {
    id: "classic-doodle",
    name: "经典格子本",
    subtitle: "原版手绘方格纸",
    decorStyle: "doodle",
    bgTop: "#fbf6e9",
    bgBottom: "#f2ead4",
    altitudeStages: [
      { height: 0, name: "方格本", bgTop: "#fbf6e9", bgBottom: "#f2ead4", nightAlpha: 0 },
      { height: 1500, name: "晴空页", bgTop: "#e7f2f8", bgBottom: "#d2e6f2", nightAlpha: 0.1 },
      { height: 3500, name: "黄昏稿纸", bgTop: "#dcd2ec", bgBottom: "#f2d9cb", nightAlpha: 0.48 },
      { height: 6500, name: "星夜蓝图", bgTop: "#1e3554", bgBottom: "#2d4e76", nightAlpha: 1 }
    ],
    ribLight: "rgba(148, 178, 198, 0.34)",
    ribDark: "rgba(218, 122, 118, 0.48)",
    shadowColor: "rgba(60, 56, 44, 0.14)",
    cloudFill: "#ffffff",
    cloudEdge: "#5b5649",
    stitchColor: "#8d8777",
    paperStarFill: "#f3d267",
    paperStarAlt: "#8cc962",
    rulerBg: "#f6eedc",
    rulerEdge: "#d9726c",
    rulerTick: "#9fb8c9",
    rulerText: "#6f6656",
    stickColors: ["#81c742", "#81c742", "#8dd14f", "#76be3b"],
    stickHighlight: "rgba(255, 255, 255, 0.32)",
    buttonColors: ["#57b9e6", "#4daedc", "#65c4ee", "#48a4d2"],
    cloudPlatFill: "#c9884a",
    cloudPlatEdge: "#5c3c20",
    tagBg: "#fffdf6",
    tagBorder: "#575246",
    tagStitch: "#948d7e",
    tagText: "#2c2924",
    tagSubText: "#655f53",
    pinColor: "#d9726c",
    primaryBtnBg: "#7bc13e",
    primaryBtnShadow: "#4f8522",
    primaryBtnText: "#ffffff",
    secondaryBtnBg: "#fffbf0",
    secondaryBtnText: "#3a352c",
    dashThreadColor: "rgba(92, 86, 74, 0.38)",
    accentColor: "#6fbf3b",
    starColor: "#f5ce42",
    starEdge: "#5c4b1b",
    hookColor: "#f0864a",
    hookString: "#4b453b"
  },
  {
    id: "pastel-sunset",
    name: "晚霞柔云",
    subtitle: "实景粉橘黄昏",
    decorStyle: "felt",
    bgImagePath: "assets/bgs/pastel-sunset.jpg",
    bgOverlayAlpha: 0.14,
    bgTop: "#f1c099",
    bgBottom: "#df9476",
    altitudeStages: [
      { height: 0, name: "暮云层", bgTop: "#f1b99a", bgBottom: "#df8f7a", nightAlpha: 0 },
      { height: 1500, name: "绯霞层", bgTop: "#d67f84", bgBottom: "#efb392", nightAlpha: 0.18 },
      { height: 3500, name: "紫霞层", bgTop: "#5e4675", bgBottom: "#c97886", nightAlpha: 0.56 },
      { height: 6500, name: "琥珀星夜", bgTop: "#1d1736", bgBottom: "#4e3154", nightAlpha: 0.9 }
    ],
    ribLight: "rgba(255, 248, 230, 0.08)",
    ribDark: "rgba(130, 62, 38, 0.04)",
    shadowColor: "rgba(72, 34, 28, 0.28)",
    cloudFill: "#fff3e2",
    cloudEdge: "#e9ccb0",
    stitchColor: "#c39778",
    paperStarFill: "#ffe7be",
    paperStarAlt: "#ffd15a",
    rulerBg: "#e5bc90",
    rulerEdge: "#a97046",
    rulerTick: "#734224",
    rulerText: "#5c3119",
    stickColors: ["#fae09c", "#98d6bf", "#f5b5c0", "#cbb9e8"],
    stickHighlight: "rgba(255, 255, 255, 0.45)",
    buttonColors: ["#9f8ec9", "#6ab8ad", "#f28766", "#ebb952"],
    cloudPlatFill: "#fff7ec",
    cloudPlatEdge: "#e6ccb5",
    tagBg: "#f9efe0",
    tagBorder: "#cfab88",
    tagStitch: "#966647",
    tagText: "#492b1d",
    tagSubText: "#87573c",
    pinColor: "#b57b5b",
    primaryBtnBg: "#c95c48",
    primaryBtnShadow: "#933b2b",
    primaryBtnText: "#fff8ef",
    secondaryBtnBg: "#fff3e2",
    secondaryBtnText: "#6a3e28",
    dashThreadColor: "rgba(255, 244, 224, 0.5)",
    accentColor: "#f3b446",
    starColor: "#ffe06b",
    starEdge: "#cc9121",
    hookColor: "#8d7ec2",
    hookString: "#fff2de"
  },
  {
    id: "spring-meadow",
    name: "春日绿野",
    subtitle: "实景青草晴风",
    decorStyle: "felt",
    bgImagePath: "assets/bgs/spring-meadow.jpg",
    bgOverlayAlpha: 0.16,
    bgTop: "#b7dec2",
    bgBottom: "#78b082",
    altitudeStages: [
      { height: 0, name: "青草层", bgTop: "#a9d6b3", bgBottom: "#78b082", nightAlpha: 0 },
      { height: 1500, name: "晴翠层", bgTop: "#88c9c2", bgBottom: "#bdddb8", nightAlpha: 0.14 },
      { height: 3500, name: "樱暮层", bgTop: "#9c82a8", bgBottom: "#ebb9c4", nightAlpha: 0.48 },
      { height: 6500, name: "萤火夜林", bgTop: "#16332f", bgBottom: "#285249", nightAlpha: 0.9 }
    ],
    ribLight: "rgba(255, 255, 245, 0.08)",
    ribDark: "rgba(42, 82, 58, 0.04)",
    shadowColor: "rgba(26, 48, 34, 0.28)",
    cloudFill: "#faf8ef",
    cloudEdge: "#d9dfc9",
    stitchColor: "#9fb08b",
    paperStarFill: "#fff0be",
    paperStarAlt: "#f4a9b8",
    rulerBg: "#d9c396",
    rulerEdge: "#9e8452",
    rulerTick: "#68522d",
    rulerText: "#554222",
    stickColors: ["#fae09c", "#f5b8c2", "#b9dfeb", "#e8dca8"],
    stickHighlight: "rgba(255, 255, 255, 0.46)",
    buttonColors: ["#f08d7b", "#e5b864", "#7db6d9", "#b996ce"],
    cloudPlatFill: "#fcf9f2",
    cloudPlatEdge: "#dce2cc",
    tagBg: "#f4f0e1",
    tagBorder: "#b8c09c",
    tagStitch: "#73825c",
    tagText: "#2f3d28",
    tagSubText: "#5d7052",
    pinColor: "#7ea27a",
    primaryBtnBg: "#e07258",
    primaryBtnShadow: "#a24a34",
    primaryBtnText: "#fffaf2",
    secondaryBtnBg: "#faf6ea",
    secondaryBtnText: "#3f5236",
    dashThreadColor: "rgba(255, 252, 236, 0.5)",
    accentColor: "#e9ab46",
    starColor: "#f7d55a",
    starEdge: "#c59524",
    hookColor: "#ee97a6",
    hookString: "#fff8ec"
  },
  {
    id: "starry-milkyway",
    name: "银河星空",
    subtitle: "实景深空星河",
    decorStyle: "felt",
    bgImagePath: "assets/bgs/starry-milkyway.jpg",
    bgOverlayAlpha: 0.14,
    bgTop: "#162447",
    bgBottom: "#101833",
    altitudeStages: [
      { height: 0, name: "星夜层", bgTop: "#162447", bgBottom: "#101833", nightAlpha: 0.28 },
      { height: 1500, name: "靛蓝层", bgTop: "#1b2852", bgBottom: "#2d3f75", nightAlpha: 0.55 },
      { height: 3500, name: "极光层", bgTop: "#143d52", bgBottom: "#3e2d6e", nightAlpha: 0.8 },
      { height: 6500, name: "璀璨银河", bgTop: "#080c1e", bgBottom: "#211945", nightAlpha: 1 }
    ],
    ribLight: "rgba(180, 205, 255, 0.04)",
    ribDark: "rgba(10, 14, 30, 0.06)",
    shadowColor: "rgba(4, 8, 22, 0.44)",
    cloudFill: "#e7e3f2",
    cloudEdge: "#b8b2cf",
    stitchColor: "#8f89b0",
    paperStarFill: "#f4e095",
    paperStarAlt: "#8de0d6",
    rulerBg: "#b89469",
    rulerEdge: "#7d5f3e",
    rulerTick: "#4a3520",
    rulerText: "#3e2b18",
    stickColors: ["#85d0bf", "#f0a6b8", "#f2da86", "#9cbbf0"],
    stickHighlight: "rgba(255, 255, 255, 0.36)",
    buttonColors: ["#f29e80", "#70c4d4", "#b99ce8", "#f0cc6c"],
    cloudPlatFill: "#eeeaf7",
    cloudPlatEdge: "#c5bdd9",
    tagBg: "#ece4d3",
    tagBorder: "#b2a287",
    tagStitch: "#6e5c45",
    tagText: "#2c231c",
    tagSubText: "#6d5c48",
    pinColor: "#c9a66b",
    primaryBtnBg: "#e8824e",
    primaryBtnShadow: "#aa5428",
    primaryBtnText: "#fff9f0",
    secondaryBtnBg: "#f4ece0",
    secondaryBtnText: "#49392b",
    dashThreadColor: "rgba(244, 232, 198, 0.36)",
    accentColor: "#f5ce62",
    starColor: "#f9d866",
    starEdge: "#c99322",
    hookColor: "#7fd0c7",
    hookString: "#f6edd9"
  },
  {
    id: "ink-shanshui",
    name: "古画水墨",
    subtitle: "公版元代云山图",
    decorStyle: "ink",
    bgImagePath: "assets/bgs/ink-shanshui.jpg",
    bgOverlayAlpha: 0.22,
    bgTop: "#efe5cf",
    bgBottom: "#d8ceb6",
    altitudeStages: [
      { height: 0, name: "晨雾宣纸", bgTop: "#efe5cf", bgBottom: "#d8ceb6", nightAlpha: 0 },
      { height: 1500, name: "青绿云岭", bgTop: "#c2dbd4", bgBottom: "#e2dbc6", nightAlpha: 0.14 },
      { height: 3500, name: "丹霞落日", bgTop: "#cf9e8c", bgBottom: "#ebd5be", nightAlpha: 0.44 },
      { height: 6500, name: "凌霄墨夜", bgTop: "#1c2b33", bgBottom: "#3e5459", nightAlpha: 0.88 }
    ],
    ribLight: "rgba(255, 250, 238, 0.08)",
    ribDark: "rgba(92, 108, 98, 0.04)",
    shadowColor: "rgba(34, 48, 44, 0.24)",
    cloudFill: "#f7f2e5",
    cloudEdge: "#b8c4bc",
    stitchColor: "#6f8d84",
    paperStarFill: "#e8c468",
    paperStarAlt: "#c95a49",
    rulerBg: "#d8cfb8",
    rulerEdge: "#7d8a7e",
    rulerTick: "#46544e",
    rulerText: "#3a4641",
    stickColors: ["#6f9f82", "#7da88d", "#628e79", "#8ab096"],
    stickHighlight: "rgba(255, 252, 240, 0.35)",
    buttonColors: ["#5f948e", "#76a39a", "#8c9c70", "#b86858"],
    cloudPlatFill: "#f4efe2",
    cloudPlatEdge: "#959c94",
    tagBg: "#f6efe0",
    tagBorder: "#b2a68f",
    tagStitch: "#c24d3f",
    tagText: "#2c302b",
    tagSubText: "#62685e",
    pinColor: "#c24d3f",
    primaryBtnBg: "#c24d3f",
    primaryBtnShadow: "#8c3127",
    primaryBtnText: "#fff9ef",
    secondaryBtnBg: "#f4ecdb",
    secondaryBtnText: "#363b35",
    dashThreadColor: "rgba(72, 92, 84, 0.35)",
    accentColor: "#d9b14c",
    starColor: "#ebcb62",
    starEdge: "#9c7822",
    hookColor: "#c24d3f",
    hookString: "#3c4540"
  }
];
const BUILTIN_CHARACTERS = [
  {
    id: "pikachu",
    name: "皮卡丘",
    subtitle: "宝可梦 · 十万伏特",
    earStyle: "pikachu",
    spritePath: "assets/chars/pikachu.png",
    spriteScale: 1.06,
    bodyFill: "#f7d547",
    bodyDark: "#d9ad1c",
    bellyFill: "#fbe47d",
    muzzleFill: "#f7d547",
    earInner: "#2a241c",
    scarfA: "#c94a36",
    scarfB: "#f7d547",
    stitchColor: "#b58d12",
    eyeColor: "#1d1914",
    blushColor: "#e94d3c",
    yarnColors: ["#f7d547", "#f0a630", "#e94d3c", "#88d8f0"],
    puffColor: "#fffbe0",
    outlineColor: "#8d6e10"
  },
  {
    id: "mario",
    name: "马里奥",
    subtitle: "经典跳跃水管工",
    earStyle: "mario",
    spritePath: "assets/chars/mario.png",
    spriteScale: 1.08,
    bodyFill: "#3b6cc9",
    bodyDark: "#264b91",
    bellyFill: "#d9382e",
    muzzleFill: "#f4c69e",
    earInner: "#d9382e",
    scarfA: "#d9382e",
    scarfB: "#f7cf48",
    stitchColor: "#5c3c24",
    eyeColor: "#1d1a16",
    blushColor: "rgba(240, 134, 118, 0.35)",
    yarnColors: ["#d9382e", "#3b6cc9", "#f7cf48", "#7ac74f"],
    puffColor: "#fffaf0",
    outlineColor: "#4c2c1b"
  },
  {
    id: "patrick",
    name: "派大星",
    subtitle: "海绵宝宝好朋友",
    earStyle: "patrick",
    spritePath: "assets/chars/patrick.png",
    spriteScale: 1.1,
    bodyFill: "#f49ca4",
    bodyDark: "#d97882",
    bellyFill: "#f7b2b8",
    muzzleFill: "#f49ca4",
    earInner: "#e2858f",
    scarfA: "#7cd45b",
    scarfB: "#8e59b5",
    stitchColor: "#c96b75",
    eyeColor: "#1c181a",
    blushColor: "rgba(240, 108, 122, 0.45)",
    yarnColors: ["#f49ca4", "#7cd45b", "#8e59b5", "#f7d547"],
    puffColor: "#fff4f5",
    outlineColor: "#a8525b"
  },
  {
    id: "spongebob",
    name: "海绵宝宝",
    subtitle: "比奇堡快乐海绵",
    earStyle: "bear",
    spritePath: "assets/chars/spongebob.png",
    spriteScale: 1.08,
    bodyFill: "#fae04b",
    bodyDark: "#d8b624",
    bellyFill: "#fff8d4",
    muzzleFill: "#fae04b",
    earInner: "#d8b624",
    scarfA: "#e04238",
    scarfB: "#ffffff",
    stitchColor: "#9c6e2c",
    eyeColor: "#1e1c18",
    blushColor: "#f29288",
    yarnColors: ["#fae04b", "#e04238", "#5ec5e8", "#8cd14f"],
    puffColor: "#fffce0",
    outlineColor: "#8d6e10"
  },
  {
    id: "tom-jerry",
    name: "汤姆杰瑞",
    subtitle: "经典猫和老鼠搭档",
    earStyle: "tom",
    spritePath: "assets/chars/tom-jerry.png",
    spriteScale: 1.16,
    bodyFill: "#7a8da6",
    bodyDark: "#5b6d85",
    bellyFill: "#f2f4f7",
    muzzleFill: "#f4f6f8",
    earInner: "#e6b2ba",
    scarfA: "#b57b4a",
    scarfB: "#f4f6f8",
    stitchColor: "#cbd5e2",
    eyeColor: "#232018",
    blushColor: "rgba(232, 138, 148, 0.36)",
    yarnColors: ["#7a8da6", "#b57b4a", "#f2cf56", "#e6b2ba"],
    puffColor: "#f6f9fc",
    outlineColor: "#3f4e61"
  },
  {
    id: "squirtle",
    name: "杰尼龟",
    subtitle: "宝可梦 · 水枪小队",
    earStyle: "squirtle",
    spritePath: "assets/chars/squirtle.png",
    spriteScale: 1.06,
    bodyFill: "#6ac0da",
    bodyDark: "#479bb5",
    bellyFill: "#f3dfb4",
    muzzleFill: "#6ac0da",
    earInner: "#9b6238",
    scarfA: "#9b6238",
    scarfB: "#f3dfb4",
    stitchColor: "#d0eef6",
    eyeColor: "#1b1d20",
    blushColor: "rgba(238, 136, 132, 0.38)",
    yarnColors: ["#6ac0da", "#9b6238", "#f3dfb4", "#86d6f0"],
    puffColor: "#effbff",
    outlineColor: "#2f6d82"
  },
  {
    id: "eevee",
    name: "伊布",
    subtitle: "宝可梦 · 蓬松大尾",
    earStyle: "fox",
    spritePath: "assets/chars/eevee.png",
    spriteScale: 1.08,
    bodyFill: "#c98e54",
    bodyDark: "#9e6836",
    bellyFill: "#f7ebd4",
    muzzleFill: "#f7ebd4",
    earInner: "#56392c",
    scarfA: "#c98e54",
    scarfB: "#f7ebd4",
    stitchColor: "#ead5b8",
    eyeColor: "#231914",
    blushColor: "rgba(244, 136, 118, 0.42)",
    yarnColors: ["#c98e54", "#f7ebd4", "#f5cb5c", "#88c4b0"],
    puffColor: "#fffaf0",
    outlineColor: "#784c22"
  },
  {
    id: "psyduck",
    name: "可达鸭",
    subtitle: "宝可梦 · 呆萌抱头",
    earStyle: "bear",
    spritePath: "assets/chars/psyduck.png",
    spriteScale: 1.06,
    bodyFill: "#f5cc4c",
    bodyDark: "#d6a622",
    bellyFill: "#f9e39e",
    muzzleFill: "#f5ebd1",
    earInner: "#d6a622",
    scarfA: "#f5cc4c",
    scarfB: "#f5ebd1",
    stitchColor: "#b58d12",
    eyeColor: "#1d1914",
    blushColor: "rgba(240, 136, 118, 0.3)",
    yarnColors: ["#f5cc4c", "#74b8d8", "#e88b5a", "#fff6dc"],
    puffColor: "#fffbe6",
    outlineColor: "#8d6e10"
  },
  {
    id: "jigglypuff",
    name: "胖丁",
    subtitle: "宝可梦 · 催眠歌神",
    earStyle: "bear",
    spritePath: "assets/chars/jigglypuff.png",
    spriteScale: 1.04,
    bodyFill: "#f7bfd0",
    bodyDark: "#db93a8",
    bellyFill: "#fde4ec",
    muzzleFill: "#fde4ec",
    earInner: "#db93a8",
    scarfA: "#f7bfd0",
    scarfB: "#6cc8bd",
    stitchColor: "#db93a8",
    eyeColor: "#29828c",
    blushColor: "#f28fa8",
    yarnColors: ["#f7bfd0", "#6cc8bd", "#f5d25c", "#c6a2e0"],
    puffColor: "#fff5f8",
    outlineColor: "#b86882"
  },
  {
    id: "kirby",
    name: "星之卡比",
    subtitle: "粉色元气小食神",
    earStyle: "bear",
    spritePath: "assets/chars/kirby.png",
    spriteScale: 1,
    bodyFill: "#f7a6be",
    bodyDark: "#d97694",
    bellyFill: "#f7a6be",
    muzzleFill: "#f7a6be",
    earInner: "#d43652",
    scarfA: "#d43652",
    scarfB: "#f7a6be",
    stitchColor: "#d97694",
    eyeColor: "#1d1c2e",
    blushColor: "#eb5c84",
    yarnColors: ["#f7a6be", "#f7d547", "#d43652", "#70c4f0"],
    puffColor: "#fff5f8",
    outlineColor: "#8f304c"
  },
  {
    id: "doraemon",
    name: "哆啦A梦",
    subtitle: "竹蜻蜓蓝胖子",
    earStyle: "bear",
    spritePath: "assets/chars/doraemon.png",
    spriteScale: 1.08,
    bodyFill: "#2f9be0",
    bodyDark: "#1c74ad",
    bellyFill: "#ffffff",
    muzzleFill: "#ffffff",
    earInner: "#e03e34",
    scarfA: "#e03e34",
    scarfB: "#f7d046",
    stitchColor: "#86c8f2",
    eyeColor: "#1d1b18",
    blushColor: "#f28882",
    yarnColors: ["#2f9be0", "#e03e34", "#f7d046", "#ffffff"],
    puffColor: "#f2faff",
    outlineColor: "#165884"
  },
  {
    id: "classic-doodler",
    name: "经典涂鸦怪",
    subtitle: "致敬原版吹管怪",
    earStyle: "doodler",
    bodyFill: "#9ad64b",
    bodyDark: "#6ca82d",
    bellyFill: "#9ad64b",
    muzzleFill: "#8ac440",
    earInner: "#619925",
    scarfA: "#3f7c26",
    scarfB: "#66ad3a",
    stitchColor: "#2c2924",
    eyeColor: "#1f1d18",
    blushColor: "rgba(244, 156, 122, 0.25)",
    yarnColors: ["#70b83a", "#55b5e2", "#f5cb42", "#e8784e"],
    puffColor: "#fffdf2",
    outlineColor: "#2c2924"
  }
];
class SkinManager {
  constructor() {
    __publicField(this, "themes", [...BUILTIN_THEMES]);
    __publicField(this, "characters", [...BUILTIN_CHARACTERS]);
    __publicField(this, "themeId", BUILTIN_THEMES[0].id);
    __publicField(this, "charId", BUILTIN_CHARACTERS[0].id);
    __publicField(this, "listeners", /* @__PURE__ */ new Set());
  }
  syncFromStorage() {
    const savedTheme = platform.storageGet(THEME_STORAGE_KEY);
    if (savedTheme && this.themes.some((t) => t.id === savedTheme)) {
      this.themeId = savedTheme;
    }
    const savedChar = platform.storageGet(CHAR_STORAGE_KEY);
    if (savedChar && this.characters.some((c) => c.id === savedChar)) {
      this.charId = savedChar;
    }
    this.emit();
  }
  getThemes() {
    return this.themes;
  }
  getCharacters() {
    return this.characters;
  }
  getTheme() {
    return this.themes.find((t) => t.id === this.themeId) ?? this.themes[0];
  }
  getCharacter() {
    return this.characters.find((c) => c.id === this.charId) ?? this.characters[0];
  }
  registerTheme(skin) {
    const idx = this.themes.findIndex((t) => t.id === skin.id);
    if (idx >= 0) this.themes[idx] = skin;
    else this.themes.push(skin);
    this.emit();
  }
  registerCharacter(skin) {
    const idx = this.characters.findIndex((c) => c.id === skin.id);
    if (idx >= 0) this.characters[idx] = skin;
    else this.characters.push(skin);
    this.emit();
  }
  setTheme(id) {
    if (!this.themes.some((t) => t.id === id)) return false;
    this.themeId = id;
    platform.storageSet(THEME_STORAGE_KEY, id);
    this.emit();
    return true;
  }
  setCharacter(id) {
    if (!this.characters.some((c) => c.id === id)) return false;
    this.charId = id;
    platform.storageSet(CHAR_STORAGE_KEY, id);
    this.emit();
    return true;
  }
  cycleTheme() {
    const idx = this.themes.findIndex((t) => t.id === this.themeId);
    const next = this.themes[(idx + 1) % this.themes.length];
    this.setTheme(next.id);
    return next;
  }
  cycleCharacter() {
    const idx = this.characters.findIndex((c) => c.id === this.charId);
    const next = this.characters[(idx + 1) % this.characters.length];
    this.setCharacter(next.id);
    return next;
  }
  subscribe(fn) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  emit() {
    this.listeners.forEach((fn) => fn());
  }
}
const skinManager = new SkinManager();
export {
  CHAR_STORAGE_KEY as C,
  THEME_STORAGE_KEY as T,
  platform as p,
  skinManager as s
};
