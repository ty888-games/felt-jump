# 《绒毛奇遇 / Felt Workshop》多平台开发规范

本项目基于同一套 `src/` 核心源码同步构建三端产物：

1. **Web H5**：`npm run build` -> `dist/`
2. **小红书小工具（离线 H5 ZIP）**：`npm run pack:xhs` -> `dist-xhs/` 与 `felt-jump-xhs.zip`
3. **抖音小站（双场景互动内容包）**：`npm run pack:douyin` -> `douyin-app/` 与 `felt-jump-douyin.zip`

## 核心约束
- 平台能力一律通过 `src/platform/PlatformAdapter.ts` 调用，业务代码严禁直接调用 `localStorage`、`sessionStorage`、`navigator.vibrate`、`fetch`、`XMLHttpRequest` 或外部 CDN。
- 禁止调用 `ctx.roundRect`，统一使用 `src/game/math.ts` 的 `roundRectPath`（兼容 Android 8.1 Chrome 61）。
- 禁止在运行时使用 Web Audio 振荡器合成音效；统一播放 `scripts/generate-audio.mjs` 预烘焙的 44.1 kHz 单声道离线 MP3。抖音端自动 alias 至固定 2 槽位对象池的 `src/audio/DouyinSoundEngine.ts`。
- 禁止每帧新建离屏 Canvas，瓦楞纸背景纹理与毛毡噪点纹理仅在初始化/切换主题皮肤时构建一次并缓存；禁止使用 15 种移动端不支持的高级混合模式（仅使用标准 `source-over`）。
- 抖音端严禁读取 `event.canvasX/Y`，统一使用 `douyin-app/pointer-coordinates.js` 的 `pointerToCanvasUV`；Feed 场景（`scenes/feed.ts`）仅支持独立单击。

## 动态换肤扩展指引
- 主题皮肤定义在 `src/skins/types.ts` 的 `ThemeSkin`，角色皮肤定义在 `CharacterSkin`。
- 在 `src/skins/registry.ts` 中调用 `skinManager.registerTheme(skin)` 或 `skinManager.registerCharacter(skin)` 即可无缝接入新画风（如《青云登仙》水墨主题、《星渊霓虹》赛博主题）。
- 切换皮肤后通过 `skinManager.subscribe(fn)` 自动通知渲染器重建缓存纹理并持久化到平台存储。

## CLI 安全边界
- 未经用户明确指令，不得执行抖音小站 `login` / `upload` / `publish` 或小红书 `redapp login` / `upload` / `submit` 等远端写操作。
