/**
 * 自定义字体（第五百三十五～五百三十六轮）的纯函数工具与推荐预设真源：
 * - 4 款开源推荐字体（霞鹜文楷、Geist、Geist Pixel、Newsreader），运行时先查本地，未安装再按需从 Google Fonts 拉取；
 * - 规范化用户输入的字体名称/字体栈，过滤可能破坏样式块的字符，自动为中文或含空格字体名补引号；
 * - 生成作用于宿主页面（YouTube 原生内容）与外壳影子根（#bewlytube）的两份 CSS，支持字重与字号缩放，
 *   同时避开播放器字幕与等宽代码区。
 */

import type { Settings } from './storage'

export type CustomFontPresetId = Settings['fontPreset']
export type CustomFontWeight = Settings['fontWeight']

export interface CustomFontPreset {
  id: CustomFontPresetId
  /** 显示名称（中英文各自走 i18n 或直显英文字体名） */
  labelKey: string
  /** 检测本机是否已安装时依次尝试的字体族名 */
  localNames: readonly string[]
  /** 本地未安装时由 CDN 提供的 CSS font-family 名称 */
  cdnFamily: string
  /** Google Fonts CSS2 按需加载地址 */
  cdnUrl: string
  /** 该预设在尾部使用的通用回退族 */
  genericFallback: 'sans-serif' | 'serif' | 'monospace'
}

export const CUSTOM_FONT_PRESETS: readonly CustomFontPreset[] = [
  {
    id: 'lxgw-wenkai',
    labelKey: 'settings.appearance.font_preset_lxgw_wenkai',
    localNames: ['LXGW WenKai', 'LXGW WenKai Screen', 'LXGW WenKai GB', 'LXGW WenKai TC', '霞鹜文楷'],
    cdnFamily: 'LXGW WenKai TC',
    cdnUrl: 'https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC:wght@300;400;700&display=swap',
    genericFallback: 'sans-serif',
  },
  {
    id: 'geist',
    labelKey: 'settings.appearance.font_preset_geist',
    localNames: ['Geist', 'Geist Sans'],
    cdnFamily: 'Geist',
    cdnUrl: 'https://fonts.googleapis.com/css2?family=Geist:wght@300..800&display=swap',
    genericFallback: 'sans-serif',
  },
  {
    id: 'geist-pixel',
    labelKey: 'settings.appearance.font_preset_geist_pixel',
    localNames: ['Geist Pixel', 'GeistPixel-Square', 'Geist Pixel Square'],
    cdnFamily: 'Geist Pixel',
    cdnUrl: 'https://fonts.googleapis.com/css2?family=Geist+Pixel&display=swap',
    genericFallback: 'monospace',
  },
  {
    id: 'newsreader',
    labelKey: 'settings.appearance.font_preset_newsreader',
    localNames: ['Newsreader'],
    cdnFamily: 'Newsreader',
    cdnUrl: 'https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,300..700;1,6..72,400&display=swap',
    genericFallback: 'serif',
  },
]

export function getCustomFontPreset(id: CustomFontPresetId): CustomFontPreset {
  return CUSTOM_FONT_PRESETS.find(p => p.id === id) ?? CUSTOM_FONT_PRESETS[0]
}

const GENERIC_FAMILIES = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  'emoji',
  'math',
  'fangsong',
])

const FALLBACK_STACK_BY_GENERIC: Record<CustomFontPreset['genericFallback'], string> = {
  'sans-serif': 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  'serif': 'Georgia, "Songti SC", "Noto Serif CJK SC", serif',
  'monospace': 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
}

export const FONT_SIZE_SCALE_MIN = 85
export const FONT_SIZE_SCALE_MAX = 120

export function clampFontSizeScale(scale: number): number {
  if (!Number.isFinite(scale))
    return 100
  return Math.min(FONT_SIZE_SCALE_MAX, Math.max(FONT_SIZE_SCALE_MIN, Math.round(scale)))
}

/**
 * 把用户输入的字体名或逗号分隔的字体栈整理成合法的 CSS `font-family` 值。
 * 空字符串或只含非法字符时返回 `''`。
 */
export function buildCustomFontStack(
  raw: string,
  genericFallback: CustomFontPreset['genericFallback'] = 'sans-serif',
): string {
  const parts = raw
    .split(',')
    .map(part => part.replace(/[\r\n{};<>\\]/g, '').trim())
    .map(part => part.replace(/^["']+|["']+$/g, '').trim())
    .filter(Boolean)

  if (parts.length === 0)
    return ''

  let hasGeneric = false
  const formatted = parts.map((name) => {
    const lower = name.toLowerCase()
    if (GENERIC_FAMILIES.has(lower)) {
      hasGeneric = true
      return lower
    }
    // 含空格、非 ASCII 字符或以数字开头的字体名加双引号
    const needsQuotes = !/^[a-z_-][\w-]*$/i.test(name)
    if (!needsQuotes)
      return name
    return `"${name.replace(/"/g, '')}"`
  })

  return hasGeneric
    ? formatted.join(', ')
    : `${formatted.join(', ')}, ${FALLBACK_STACK_BY_GENERIC[genericFallback]}`
}

export interface CustomFontStyleOptions {
  fontWeight?: CustomFontWeight
  fontSizeScale?: number
}

/** 作用于宿主页面的自定义字体样式（仅在外壳接管态 html.bewlytube-shell 下生效，覆盖全站文本并避开播放器字幕与代码区） */
export function buildCustomFontPageCSS(fontStack: string, options: CustomFontStyleOptions = {}): string {
  const weight = options.fontWeight && options.fontWeight !== 'default' ? options.fontWeight : ''
  const scale = clampFontSizeScale(options.fontSizeScale ?? 100)
  const rules: string[] = []

  const textDecls: string[] = []
  if (fontStack)
    textDecls.push(`  font-family: ${fontStack} !important;`)
  if (weight)
    textDecls.push(`  font-weight: ${weight} !important;`)

  if (textDecls.length > 0) {
    // YouTube 新版卡片（ytLockupMetadataViewModelTitle / ytAttributedStringHost 等）直接在子节点写死 Roboto，
    // 仅列举旧选择器会漏掉大量文本；全站图标均为 SVG，故在 body * 下统一覆盖并显式排除代码块与播放器字幕。
    rules.push([
      'html.bewlytube-shell,',
      'html.bewlytube-shell body,',
      'html.bewlytube-shell body *:not(code):not(pre):not(kbd):not(samp):not(.ytp-caption-segment):not(.ytp-caption-segment *):not(.caption-window):not(.caption-window *) {',
      ...textDecls,
      '}',
    ].join('\n'))
  }

  if (scale !== 100) {
    // YouTube 原生 html 根字号基准为 10px（1rem = 10px），按比例微调可平滑缩放全站文字而不破坏固定像素外壳
    const rootPx = (10 * scale / 100).toFixed(2)
    rules.push(`html.bewlytube-shell {\n  font-size: ${rootPx}px !important;\n}`)
  }

  return rules.join('\n')
}

/** 作用于外壳影子根（#bewlytube）的自定义字体样式（保留自定义 CSS 编辑框的等宽字体） */
export function buildCustomFontShadowCSS(fontStack: string, options: CustomFontStyleOptions = {}): string {
  const weight = options.fontWeight && options.fontWeight !== 'default' ? options.fontWeight : ''
  const scale = clampFontSizeScale(options.fontSizeScale ?? 100)
  const rules: string[] = []

  const textDecls: string[] = []
  if (fontStack)
    textDecls.push(`  font-family: ${fontStack} !important;`)
  if (weight)
    textDecls.push(`  font-weight: ${weight} !important;`)

  if (textDecls.length > 0) {
    rules.push([
      '.bewlytube-app,',
      '.bewlytube-app button,',
      '.bewlytube-app input,',
      '.bewlytube-app textarea:not(.custom-css),',
      '.bewlytube-app select {',
      ...textDecls,
      '}',
    ].join('\n'))
  }

  if (scale !== 100) {
    const basePx = (14.8 * scale / 100).toFixed(2)
    rules.push(`:host, .bewlytube-app {\n  --bwt-base-font-size: ${basePx}px;\n}`)
  }

  return rules.join('\n')
}
