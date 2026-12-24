import type { Settings } from './storage'

/**
 * 已退役的设置键（第四百八十七轮删除；第五百二十五轮 `backToTopAndRefreshButtonsAreSeparated`、
 * 第五百二十九轮 `wallpaperMode`、第五百八十八轮 `customizeFont` 与 `fontFamily` 重新启用、移出本表。
 * `wallpaper` 仍退役：旧版存的是另一种取值，新版改用 `wallpaperUrl`）：自制首页、官方 API / 配额等
 * 旧体系留下的字段，现行代码没有任何读取方。读到时从对象里去掉，之后任何一次设置写回
 * 都会把它们从存储里清走（其中 `youtubeApiKey` 可能存着用户以前填过的密钥）。
 */
const RETIRED_KEYS = [
  'homeVideoLinkOpenMode',
  'videoCardLinkOpenMode',
  'alwaysUseDock',
  'useLinearGradientThemeColorBackground',
  'wallpaper',
  'homeDefaultSubPage',
  'homeGridLayout',
  'libraryGridLayout',
  'subscriptionSort',
  'playlistItemSort',
  'youtubeApiKey',
  'enableInnerTube',
  'enableHoverThumbnailCarousel',
  'enableVideoPreviewOnHover',
  'quotaGuardMode',
  'quotaGuardTempOffUntil',
  // 第五百二十五轮改名为 searchResultsOpenMode（默认改为新标签页，旧值不沿用）
  'searchBarLinkOpenMode',
  // 第五百二十五轮加、第五百二十六轮按仓库所有者要求去掉的「中文开头标点不留空白」
  'trimCjkOpeningPunctuation',
  // 第五百二十八轮：更早版本留下、现行代码不读的顶栏选项（第五百二十七轮在仓库所有者的存储里发现）
  'showTopBarThemeColorGradient',
  'showTopBarBottomBlur',
] as const

/**
 * 设置项改名迁移：旧版存的是 `useLiquidGlass`（液态玻璃时期的名字），
 * 读到时把值搬到 `useFrostedGlass` 并删掉旧键，用户已选的开关状态不丢。
 *
 * ⚠️ 只要旧键还在就**以旧键为准**：第三百二十七轮之前有个同名的二级开关 `useFrostedGlass`
 * （默认 false），老存储里可能还留着这个值，若优先用它，全局毛玻璃会被意外关掉。
 * 迁移后旧键被删除，之后的读取不会再走这里，因此幂等。顺手清掉同期删除的 `reduceFrostBlur` 残留。
 *
 * 另外去掉 `RETIRED_KEYS` 里的退役键。没有任何需要迁移的键时原样返回同一个对象。
 */
export function migrateSettings(value: Settings): Settings {
  let out = value as Settings & { useLiquidGlass?: boolean, reduceFrostBlur?: boolean }
  if (out.useLiquidGlass !== undefined) {
    const { useLiquidGlass, reduceFrostBlur: _removed, ...rest } = out
    out = { ...rest, useFrostedGlass: useLiquidGlass } as typeof out
  }
  if (RETIRED_KEYS.some(k => k in out)) {
    const rest: Record<string, unknown> = { ...out }
    for (const k of RETIRED_KEYS)
      delete rest[k]
    out = rest as unknown as typeof out
  }
  // 第五百二十九轮：`wallpaperMode` 重新启用，取值改为 none / url / local；
  // 旧版本存的其它取值（例如更早的 buildIn / byUrl）读取时去掉，回到默认值
  const mode = (out as unknown as Record<string, unknown>).wallpaperMode
  if (mode !== undefined && !(['none', 'url', 'local'] as unknown[]).includes(mode)) {
    const rest: Record<string, unknown> = { ...out }
    delete rest.wallpaperMode
    out = rest as unknown as typeof out
  }
  // 第五百八十八轮：`customizeFont`（第五百三十五～五百三十六轮重新启用）移出退役表；
  // 若旧存储残留更早版本的非法取值（如 recommend），读取时去掉，回到默认值
  const fontMode = (out as unknown as Record<string, unknown>).customizeFont
  if (fontMode !== undefined && !(['default', 'preset', 'custom'] as unknown[]).includes(fontMode)) {
    const rest: Record<string, unknown> = { ...out }
    delete rest.customizeFont
    out = rest as unknown as typeof out
  }
  return out
}
