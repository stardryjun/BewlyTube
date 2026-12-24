import { AppPage } from '~/enums/appEnums'
import type { DockItemConfig } from '~/logic/storage'

/**
 * Dock 项的**唯一真源**（顺序即默认顺序）。
 *
 * 以前 Dock 是 `App.vue` 里一个写死的数组，而 `dockItemsConfig` 这个设置
 * **声明了却从来没接线** —— 仓库里一直挂着这么一条"看着能配、其实没用"的设置。
 * 第四十九轮仓库所有者拍板接上它，于是新增 Dock 项不用再改渲染代码。
 *
 * 每一项自己带图标和文案，`App.vue` 只管按配置过滤 + 排序。
 */
export interface DockItemDef {
  page: AppPage
  /** 线性图标（未选中） */
  icon: string
  /** 填充图标（选中）—— 和源仓库的「默认线性、激活填充」规则一致 */
  iconActivated: string
  labelKey: string
  /** 默认是否可见 */
  defaultVisible: boolean
  /**
   * 这一项**不是 Dock 上的一个槽位**，而是「更多」面板里的一条。
   *
   * 只有「下载内容」是这样：仓库所有者把它挂在「更多」底下，不让它自己占一格。
   * 所以它那条配置的 `visible` 管的是**「在『更多』面板里出不出现」**，
   * 不是「Dock 上有没有这一格」。
   */
  inMorePanel?: boolean
  /**
   * 悬停时图标的小动效（第三百七十五轮，docs/02 §6 第 34 条）。
   * 样式在 Dock.vue 的 `.dock__icon--<motion>`；`dots` 表示不用图标、改画三个可分别动的圆点；
   * `pause` 表示改用内联矢量（稍后观看，三角转成暂停，第三百九十九轮）
   */
  motion?: DockItemMotion
}

export type DockItemMotion = 'hop' | 'sway' | 'nudge' | 'raise' | 'ring' | 'pause' | 'dots'

export const DOCK_ITEM_DEFS: DockItemDef[] = [
  { page: AppPage.Home, icon: 'i-mingcute:home-5-line', iconActivated: 'i-mingcute:home-5-fill', labelKey: 'app.dock_home', motion: 'hop', defaultVisible: true },
  // 顶栏已有中央搜索框，第二百八十八轮按用户要求移除 Dock 搜索按钮
  // 第一个需要登录的页面（docs/10）：未登录时它自己渲染登录引导，Dock 项不隐藏 ——
  // 藏起来的话用户根本不知道有这个页面
  { page: AppPage.Subscriptions, icon: 'i-mingcute:group-2-line', iconActivated: 'i-mingcute:group-2-fill', labelKey: 'app.dock_subscriptions', motion: 'sway', defaultVisible: true },
  { page: AppPage.Playlists, icon: 'i-mingcute:playlist-line', iconActivated: 'i-mingcute:playlist-fill', labelKey: 'app.dock_playlists', motion: 'nudge', defaultVisible: true },
  // 「喜欢的视频」和「稍后观看」放在**和播放列表平级**的位置（仓库所有者第四十八轮：
  // 「把点赞过的视频和播放列表分开做，稍后再看也放到平等的层级」）
  { page: AppPage.Liked, icon: 'i-mingcute:thumb-up-2-line', iconActivated: 'i-mingcute:thumb-up-2-fill', labelKey: 'app.dock_liked', motion: 'raise', defaultVisible: true },
  // 第三百九十八轮：时钟图标归「历史记录」，「稍后观看」改用蓝本的 carplay 图标（与参考蓝本 mainStore 一致）
  { page: AppPage.History, icon: 'i-mingcute:time-line', iconActivated: 'i-mingcute:time-fill', labelKey: 'app.dock_history', motion: 'ring', defaultVisible: true },
  { page: AppPage.WatchLater, icon: 'i-mingcute:carplay-line', iconActivated: 'i-mingcute:carplay-fill', labelKey: 'app.dock_watch_later', motion: 'pause', defaultVisible: true },
  { page: AppPage.More, icon: 'i-mingcute:more-2-line', iconActivated: 'i-mingcute:more-2-fill', labelKey: 'app.dock_more', motion: 'dots', defaultVisible: true },
  // ⚠️ 默认 `false`：下载是 YouTube Premium 的能力，官方 API 一个端点都没有，
  // 对绝大多数人来说摆在那儿只会占地方
  { page: AppPage.Downloads, icon: 'i-mingcute:download-2-line', iconActivated: 'i-mingcute:download-2-fill', labelKey: 'app.dock_downloads', defaultVisible: false, inMorePanel: true },
]

export function dockItemDef(page: AppPage): DockItemDef | undefined {
  return DOCK_ITEM_DEFS.find(d => d.page === page)
}

/**
 * 把存储里的 `dockItemsConfig` 补齐成"每个已知页面都有一条"，并保留用户排好的顺序。
 *
 * ⚠️ **不能指望 `mergeDefaults`**：它的语义是 `{ ...默认值, ...存储值 }`，
 * 存储里那个数组会**整个覆盖**默认数组 —— 老用户存的是 `[Home, Search]`，
 * 新加的每一项都不会出现（和 docs/10 §9.15 那个"缓存版本号"是同一个坑）。
 *
 * 第五百三十三轮起支持拖拽排序：
 * - 先按存储数组里的顺序保留仍存在于 `DOCK_ITEM_DEFS` 中的已知项（去重，避免损坏数据出现重复项）；
 * - 再把 `DOCK_ITEM_DEFS` 里存在但存储里缺失的新项按默认顺序追加到末尾；
 * - 存储里多出来的（旧版本留下的、已经删掉的页面）直接丢掉。
 */
export function normalizeDockItemsConfig(stored: DockItemConfig[] | undefined): DockItemConfig[] {
  const defByPage = new Map(DOCK_ITEM_DEFS.map(def => [def.page, def]))
  const result: DockItemConfig[] = []
  const seen = new Set<AppPage>()

  for (const saved of stored ?? []) {
    const def = defByPage.get(saved.page)
    if (!def || seen.has(saved.page))
      continue
    seen.add(saved.page)
    result.push({
      page: def.page,
      visible: saved.visible ?? def.defaultVisible,
      openInNewTab: saved.openInNewTab ?? false,
      useOriginalYouTubePage: saved.useOriginalYouTubePage ?? false,
    })
  }

  for (const def of DOCK_ITEM_DEFS) {
    if (seen.has(def.page))
      continue
    result.push({
      page: def.page,
      visible: def.defaultVisible,
      openInNewTab: false,
      useOriginalYouTubePage: false,
    })
  }

  return result
}

/**
 * 把某一项拖到目标项所在位置（只重排占 Dock 格子的项，不移动 `inMorePanel` 项）。
 * 返回规范化后的新数组，不修改入参。
 */
export function reorderDockItems(
  stored: DockItemConfig[] | undefined,
  fromPage: AppPage,
  toPage: AppPage,
): DockItemConfig[] {
  const normalized = normalizeDockItemsConfig(stored)
  if (fromPage === toPage)
    return normalized

  const fromDef = dockItemDef(fromPage)
  const toDef = dockItemDef(toPage)
  if (!fromDef || !toDef || fromDef.inMorePanel || toDef.inMorePanel)
    return normalized

  const dockOnly = normalized.filter(i => !dockItemDef(i.page)?.inMorePanel)
  const moreOnly = normalized.filter(i => !!dockItemDef(i.page)?.inMorePanel)
  const fromIndex = dockOnly.findIndex(i => i.page === fromPage)
  const toIndex = dockOnly.findIndex(i => i.page === toPage)
  if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex)
    return normalized

  const [moved] = dockOnly.splice(fromIndex, 1)
  dockOnly.splice(toIndex, 0, moved)
  return [...dockOnly, ...moreOnly]
}

/** 恢复 `DOCK_ITEM_DEFS` 默认顺序，同时保留每一项当前的显隐与打开方式设置 */
export function resetDockItemsOrder(stored: DockItemConfig[] | undefined): DockItemConfig[] {
  const byPage = new Map(normalizeDockItemsConfig(stored).map(i => [i.page, i]))
  return DOCK_ITEM_DEFS.map(def => ({ ...byPage.get(def.page)! }))
}

/** 当前占 Dock 格子的项是否处于 `DOCK_ITEM_DEFS` 默认顺序 */
export function isDefaultDockOrder(stored: DockItemConfig[] | undefined): boolean {
  const current = normalizeDockItemsConfig(stored)
    .filter(i => !dockItemDef(i.page)?.inMorePanel)
    .map(i => i.page)
  const defaults = DOCK_ITEM_DEFS
    .filter(def => !def.inMorePanel)
    .map(def => def.page)
  return current.length === defaults.length && current.every((page, idx) => page === defaults[idx])
}

/** Dock 上真正会渲染出来的那些（不含「更多」面板里的条目） */
export function visibleDockItems(stored: DockItemConfig[] | undefined): DockItemConfig[] {
  return normalizeDockItemsConfig(stored)
    .filter(i => i.visible && !dockItemDef(i.page)?.inMorePanel)
}

/** 「更多」面板里的条目（目前只有下载内容），按配置的显隐过滤 */
export function visibleMorePanelItems(stored: DockItemConfig[] | undefined): DockItemConfig[] {
  return normalizeDockItemsConfig(stored)
    .filter(i => i.visible && dockItemDef(i.page)?.inMorePanel)
}
