import { migrateSettings } from './settingsMigration'
import type { Settings } from './storage'

/**
 * 导出 / 导入设置（第五百二十六～五百二十七轮）。
 *
 * 导出：把当前设置存成一个 JSON 文件，用于备份或换浏览器。
 *
 * - 搜索历史（`searchHistory`）是浏览记录、不是设置，不导出；
 * - 只导出默认设置里有的字段：存储里可能留着旧版本、未列入退役表的字段，现行代码不读，导出了再导入只会被跳过
 *   （第五百二十七轮发现的两个已在第五百二十八轮列入退役表）；
 * - 文件里带上导出时的扩展版本与时间，日后做导入时可以据此判断要不要迁移。
 */

/** 不属于「设置」的字段，导出时去掉 */
const EXCLUDED_KEYS = ['searchHistory'] as const

export interface SettingsExport {
  app: 'BewlyTube'
  version: string
  exportedAt: string
  settings: Partial<Settings>
}

export function buildSettingsExport(settings: Settings, defaults: Settings, version: string, now = new Date()): SettingsExport {
  const copy: Record<string, unknown> = JSON.parse(JSON.stringify(settings))
  for (const key of Object.keys(copy)) {
    if (!(key in defaults) || (EXCLUDED_KEYS as readonly string[]).includes(key))
      delete copy[key]
  }
  return { app: 'BewlyTube', version, exportedAt: now.toISOString(), settings: copy as Partial<Settings> }
}

/** 文件名用本地日期：bewlytube-settings-20261214.json */
export function settingsExportFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `bewlytube-settings-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}.json`
}

/** 在当前页面触发下载（内容脚本里用 blob 链接 + a[download]，不需要 downloads 权限） */
export function downloadSettingsExport(settings: Settings, defaults: Settings, version: string) {
  const now = new Date()
  const data = buildSettingsExport(settings, defaults, version, now)
  const url = URL.createObjectURL(new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = settingsExportFileName(now)
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// #region 导入设置（第五百二十七轮）

/** 取值只能是几个固定选项的字段；文件里写了别的值就跳过，不让设置页出现选不中的状态 */
const ALLOWED_VALUES: Partial<Record<keyof Settings, readonly string[]>> = {
  language: ['en', 'cmn-CN'],
  searchResultsOpenMode: ['currentTab', 'newTab'],
  topBarIconBadges: ['number', 'dot', 'none'],
  dockHidePreference: ['auto', 'half'],
  dockPosition: ['left', 'right', 'bottom'],
  theme: ['light', 'dark', 'auto'],
  cornerStyle: ['round', 'rounded', 'square'],
  homeGridColumns: ['auto', '3', '4', '5', '6'],
  wallpaperMode: ['none', 'url', 'local'],
  customizeFont: ['default', 'preset', 'custom'],
  fontPreset: ['lxgw-wenkai', 'geist', 'geist-pixel', 'newsreader'],
  fontWeight: ['default', '300', '400', '500', '600', '700'],
}

export type SettingsImportResult =
  | { ok: true, settings: Partial<Settings>, applied: number, skipped: number }
  | { ok: false, reason: 'invalid_json' | 'not_bewlytube' }

/**
 * 解析导出文件，返回可以写进设置的字段。纯函数，不读写存储。
 *
 * 1. 必须是本扩展导出的 JSON（`app: 'BewlyTube'`、`settings` 为对象），否则整份拒绝；
 * 2. 先过一遍 `migrateSettings`，旧版本导出的改名 / 退役字段与读取存储时一样处理；
 * 3. 逐个字段校验：只认默认设置里有的字段，类型要与默认值一致（数组对数组），
 *    固定选项字段要在 `ALLOWED_VALUES` 里，主题色要是 `#rrggbb`；不合格的字段跳过并计数；
 * 4. 搜索历史不在文件里（导出时就去掉了），也不接受文件里的，保留当前的。
 */
export function parseSettingsImport(text: string, defaults: Settings): SettingsImportResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  }
  catch {
    return { ok: false, reason: 'invalid_json' }
  }
  const file = data as Partial<SettingsExport> | null
  if (!file || typeof file !== 'object' || file.app !== 'BewlyTube' || !file.settings || typeof file.settings !== 'object' || Array.isArray(file.settings))
    return { ok: false, reason: 'not_bewlytube' }

  const migrated = migrateSettings({ ...file.settings } as Settings) as unknown as Record<string, unknown>
  const out: Record<string, unknown> = {}
  let skipped = 0
  for (const [key, value] of Object.entries(migrated)) {
    const fallback = (defaults as unknown as Record<string, unknown>)[key]
    if (fallback === undefined || (EXCLUDED_KEYS as readonly string[]).includes(key)) {
      skipped++
      continue
    }
    const sameType = Array.isArray(fallback) ? Array.isArray(value) : typeof value === typeof fallback && value !== null
    const allowed = ALLOWED_VALUES[key as keyof Settings]
    const validChoice = !allowed || allowed.includes(value as string)
    const validColor = key !== 'themeColor' || /^#[0-9a-f]{6}$/i.test(value as string)
    if (!sameType || !validChoice || !validColor) {
      skipped++
      continue
    }
    out[key] = value
  }
  return { ok: true, settings: out as Partial<Settings>, applied: Object.keys(out).length, skipped }
}

/** 让用户选一个文件并读出文本；取消选择时返回 null */
export function pickSettingsFile(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'application/json,.json'
    input.addEventListener('change', () => {
      const file = input.files?.[0]
      if (!file) {
        resolve(null)
        return
      }
      file.text().then(resolve, () => resolve(null))
    })
    input.addEventListener('cancel', () => resolve(null))
    input.click()
  })
}

// #endregion
