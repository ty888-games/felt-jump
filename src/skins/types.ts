/**
 * 动态换肤类型定义
 * 支持手工毛毡（felt）、经典涂鸦格子本（doodle）与新国风水墨（ink）多风格实时切换
 */

export type DecorStyle = 'felt' | 'doodle' | 'ink';
export type EarStyle =
  | 'bear'
  | 'fox'
  | 'penguin'
  | 'bunny'
  | 'frog'
  | 'doodler'
  | 'pikachu'
  | 'patrick'
  | 'mario'
  | 'jerry'
  | 'tom'
  | 'squirtle';

export interface AltitudeStage {
  /** 触发高度阈值（世界高度单位） */
  height: number;
  /** 层级名称（突破时轻提示） */
  name: string;
  /** 天空顶部色 (#rrggbb) */
  bgTop: string;
  /** 天空底部色 (#rrggbb) */
  bgBottom: string;
  /** 高空星点与弯月/星球显现透明度 0..1 */
  nightAlpha: number;
}

export interface ThemeSkin {
  id: string;
  name: string;
  subtitle: string;
  decorStyle: DecorStyle;
  /** 可选离线高清背景图相对路径（如 assets/bgs/sky-clouds.jpg） */
  bgImagePath?: string;
  /** 背景图上的柔和统一滤镜透明度（0..1，提升前景踏板可读性） */
  bgOverlayAlpha?: number;
  /** 默认起飞层天空渐变 */
  bgTop: string;
  bgBottom: string;
  /** 随高度平滑演进的 4 阶段色调 */
  altitudeStages: AltitudeStage[];
  /** 背景纹理明暗线色（felt 瓦楞纸 / doodle 方格线 / ink 宣纸纤维） */
  ribLight: string;
  ribDark: string;
  /** 柔和投影颜色 */
  shadowColor: string;
  /** 云朵 / 装饰 */
  cloudFill: string;
  cloudEdge: string;
  stitchColor: string;
  /** 背景散落小纸星 / 墨点 / 涂鸦星 */
  paperStarFill: string;
  paperStarAlt: string;
  /** 左侧木尺 / 装订线 / 水墨标尺 */
  rulerBg: string;
  rulerEdge: string;
  rulerTick: string;
  rulerText: string;
  /** 三类平台配色 */
  stickColors: string[];
  stickHighlight: string;
  buttonColors: string[];
  cloudPlatFill: string;
  cloudPlatEdge: string;
  /** HUD 缝线布标 */
  tagBg: string;
  tagBorder: string;
  tagStitch: string;
  tagText: string;
  tagSubText: string;
  pinColor: string;
  /** 主/次按钮配色 */
  primaryBtnBg: string;
  primaryBtnShadow: string;
  primaryBtnText: string;
  secondaryBtnBg: string;
  secondaryBtnText: string;
  /** 装饰线迹 */
  dashThreadColor: string;
  accentColor: string;
  starColor: string;
  starEdge: string;
  hookColor: string;
  hookString: string;
}

export interface CharacterSkin {
  id: string;
  name: string;
  subtitle: string;
  earStyle: EarStyle;
  /** 可选离线透明 PNG 立绘相对路径（如 assets/chars/pikachu.png） */
  spritePath?: string;
  /** 立绘缩放微调系数（默认 1.0） */
  spriteScale?: number;
  bodyFill: string;
  bodyDark: string;
  bellyFill: string;
  muzzleFill: string;
  earInner: string;
  scarfA: string;
  scarfB: string;
  stitchColor: string;
  eyeColor: string;
  blushColor: string;
  yarnColors: string[];
  puffColor: string;
  outlineColor: string;
}
