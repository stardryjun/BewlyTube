import { useStorageLocal } from '~/composables/useStorageLocal'
import type { AppPage } from '~/enums/appEnums'
import { DOCK_ITEM_DEFS } from '~/logic/dock'

import { migrateSettings } from './settingsMigration'

/**
 * 主题色预设：除默认 YouTube 红外，取莫奈画作里的柔和色（睡莲、日出、麦垛、塞纳河、
 * 鸢尾、紫藤、伦敦雾）——低彩度、带灰调，亮度控制在白字仍可读的中间档（见 docs/02 §1.4）。
 */
export const THEME_COLOR_PRESETS: { name: string, value: string }[] = [
  { name: 'YouTube Red', value: '#dc2828' },
  { name: 'Water Lily', value: '#c97b8e' },
  { name: 'Sunrise', value: '#d98a5f' },
  { name: 'Haystack', value: '#c49a52' },
  { name: 'Lily Pad', value: '#7a9e7e' },
  { name: 'Pond', value: '#5e9a9a' },
  { name: 'Seine', value: '#6b8fb8' },
  { name: 'Iris', value: '#8a7fb8' },
  { name: 'Wisteria', value: '#a487b0' },
  { name: 'London Fog', value: '#7d8fa0' },
]

export interface DockItemConfig {
  page: AppPage
  visible: boolean
  openInNewTab: boolean
  /** Use YouTube's own page for this entry instead of the BewlyTube one */
  useOriginalYouTubePage: boolean
}

export interface Settings {
  // General
  language: string
  /**
   * 搜索结果（以及顶栏 / 账号面板里的外部链接）打开方式。第五百二十五轮由 `searchBarLinkOpenMode` 改名：
   * 旧键只管外部链接、搜索从未读取，默认改为新标签页时换个键名，让已有存储一并换成新默认（旧键在 settingsMigration 里清掉）。
   * 404 页搜索始终在当前页打开。
   */
  searchResultsOpenMode: 'currentTab' | 'newTab'
  turnOnSearchHistory: boolean
  /** Most recent queries, newest first (docs/01 FR-C3) */
  searchHistory: string[]

  // Desktop & Dock
  topBarIconBadges: 'number' | 'dot' | 'none'
  autoHideTopBar: boolean
  autoHideDock: boolean
  halfHideDock: boolean
  /**
   * Dock 的 pin 按钮是两态开关，「取消钉住」要恢复成哪一种隐藏方式 ——
   * 记住设置页里最后选的那一种，否则点了两下就会把用户的半隐藏悄悄变成自动隐藏。
   */
  dockHidePreference: 'auto' | 'half'
  dockPosition: 'left' | 'right' | 'bottom'
  dockItemsConfig: DockItemConfig[]
  /**
   * 收起 Dock 上的导航项，只留最上面的展开箭头和「明暗 / 设置」。
   *
   * 第五十七轮仓库所有者定的折中：既不砍掉导航（那会在播放页上没路回首页），
   * 也不让 Dock 一直占满整条边。**不放进 `dockItemsConfig`** ——
   * 那个数组是「每一项要不要显示」，这里是一次性的整体收放，语义不同。
   */
  dockItemsCollapsed: boolean
  /** 全局辉光总开关：关闭后所有选中态/悬停的主题色光晕一并关掉 */
  disableGlow: boolean
  disableLightDarkModeSwitcherOnDock: boolean
  enableUndoRefreshButton: boolean
  /** Dock 外侧「刷新」与「回到顶部」分成两个按钮（第五百二十五轮；默认合一，在顶部是刷新、否则回到顶部） */
  backToTopAndRefreshButtonsAreSeparated: boolean

  // Appearance
  theme: 'light' | 'dark' | 'auto'
  /** How round the whole UI is: pill/circular controls down to crisp rectangles */
  cornerStyle: 'round' | 'rounded' | 'square'
  themeColor: string
  /** 设置界面「全局毛玻璃效果」（第三百三十一轮由 useLiquidGlass 改名，读取时自动迁移） */
  useFrostedGlass: boolean
  /** 设置界面「减弱毛玻璃效果」（第四百八十三轮）：毛玻璃换成底色 55%、模糊 4px 的一档 */
  reduceFrostedGlass: boolean
  disableShadow: boolean
  /** 搜索浮层的大 Logo 用 YouTube 标志（白字白光、从图标里划出）；默认 false = BewlyTube 标志（第五百零七轮） */
  searchHeroYouTube: boolean
  /** 搜索浮层遮罩：模糊背后页面 / 压暗（或提亮）背后页面 / 显示大 Logo（第五百二十五轮） */
  searchOverlayBlur: boolean
  searchOverlayDim: boolean
  searchOverlayShowLogo: boolean
  /** 背景（第五百二十九轮，docs/02 §6 第 44 条）：顶栏主题色渐变、页面主题色渐变 */
  themeGradientTopBar: boolean
  themeGradientBackground: boolean
  /** 壁纸来源：不用 / 图片链接 / 本地上传（图片本身存在单独的存储键 `wallpaperLocalImage`，不在设置里） */
  wallpaperMode: 'none' | 'url' | 'local'
  wallpaperUrl: string
  /** 壁纸遮罩不透明度 0～100（用页面底色压在壁纸上） */
  wallpaperMaskOpacity: number
  /** 壁纸模糊 0～40px */
  wallpaperBlur: number
  /** 自定义字体（第五百三十五～五百三十六轮）：默认 / 推荐预设（本地优先，无则 CDN 拉取）/ 自定义本机字体 */
  customizeFont: 'default' | 'preset' | 'custom'
  /** 推荐字体预设 id */
  fontPreset: 'lxgw-wenkai' | 'geist' | 'geist-pixel' | 'newsreader'
  /** 自定义字体名（支持逗号分隔的字体栈） */
  fontFamily: string
  /** 字体粗细（default 表示跟随页面原有字重） */
  fontWeight: 'default' | '300' | '400' | '500' | '600' | '700'
  /** 字号缩放百分比 85～120（100 表示不缩放） */
  fontSizeScale: number
  /** 自定义 CSS（第五百二十五轮）：同时注入页面与外壳影子根 */
  customizeCSS: boolean
  customizeCSSContent: string

  // BewlyTube pages
  useOriginalYouTubePage: boolean
  /** 首页视频网格每行个数（第五百二十五轮）：auto = 按最小 290px 自适应 */
  homeGridColumns: 'auto' | '3' | '4' | '5' | '6'
  /**
   * 首页要不要**整页接管**（我们自己的信息流）。
   *
   * - `true` —— 整页接管：`ytd-app` 整个藏掉，推荐流由我们画（**要 InnerTube**）。
   * - `false`（**默认**）—— **不完全接管**：YouTube 自己的信息流留着，
   *   我们的顶栏 + Dock 浮上去（和播放页同一种形态，**一个 InnerTube 请求都不需要**）。
   *
   * ⚠️ 它和 `useOriginalYouTubePage` **不冲突**：那条是"整站都不接管"的开关，
   * 这条只管首页、而且两种都是接管（都有我们的界面）。
   *
   * 第一百二十四轮仓库所有人立项：「不完全接管可以获得不使用 innertube 的情况下
   * 最好的官方体验」，并指定默认关（＝首页默认就是新形态）。
   */
  takeoverHomePage: boolean
}

function getDefaultLanguage(): string {
  try {
    const uiLang = typeof navigator !== 'undefined' ? navigator.language : ''
    if (uiLang && (uiLang.toLowerCase().startsWith('zh') || uiLang.toLowerCase().startsWith('cmn')))
      return 'cmn-CN'
  }
  catch {}
  return 'en'
}

/** 默认设置；导入设置时也拿它校验字段与类型（logic/settingsBackup.ts） */
export const defaultSettings: Settings = {
  language: getDefaultLanguage(),
  searchResultsOpenMode: 'newTab',
  turnOnSearchHistory: true,
  searchHistory: [],

  topBarIconBadges: 'number',
  autoHideTopBar: false,
  autoHideDock: false,
  halfHideDock: false,
  dockHidePreference: 'auto',
  dockPosition: 'left',
  // 每一项的定义（图标、文案、默认显隐）在 `logic/dock.ts` —— 那里是唯一真源。
  // ⚠️ 别指望 `mergeDefaults` 能替老用户补上新加的项：它的语义是
  // `{ ...默认值, ...存储值 }`，存储里那个**数组会整个覆盖**默认数组。
  // 读取时一律走 `normalizeDockItemsConfig()` 补齐。
  dockItemsConfig: DOCK_ITEM_DEFS.map(def => ({
    page: def.page,
    visible: def.defaultVisible,
    openInNewTab: false,
    useOriginalYouTubePage: false,
  })),
  dockItemsCollapsed: false,
  disableGlow: false,
  disableLightDarkModeSwitcherOnDock: false,
  enableUndoRefreshButton: true,
  backToTopAndRefreshButtonsAreSeparated: false,

  theme: 'auto',
  cornerStyle: 'rounded',
  themeColor: '#dc2828',
  useFrostedGlass: true,
  reduceFrostedGlass: false,
  disableShadow: false,
  searchHeroYouTube: false,
  searchOverlayBlur: true,
  searchOverlayDim: true,
  searchOverlayShowLogo: true,
  themeGradientTopBar: false,
  themeGradientBackground: false,
  wallpaperMode: 'none',
  wallpaperUrl: '',
  wallpaperMaskOpacity: 60,
  wallpaperBlur: 0,
  customizeFont: 'default',
  fontPreset: 'lxgw-wenkai',
  fontFamily: '',
  fontWeight: 'default',
  fontSizeScale: 100,
  customizeCSS: false,
  customizeCSSContent: '',

  useOriginalYouTubePage: false,
  homeGridColumns: 'auto',
  takeoverHomePage: false,
}

export const settings = useStorageLocal('settings', defaultSettings, { mergeDefaults: true, migrate: migrateSettings })
