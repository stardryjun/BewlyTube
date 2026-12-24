/**
 * 设置「自定义字体」（第五百三十五～五百三十六轮）：
 * - 推荐预设模式：先用离屏 Canvas 测量本机是否已安装候选字体，命中则零网络请求直接使用；
 *   未安装再向 document.head 按需插入 Google Fonts CSS2 `<link>` 拉取；
 * - 自定义模式：直接使用用户输入的本机字体栈；
 * - 支持字重与字号缩放，同时注入宿主页面与 `#bewlytube` 影子根，切回 YouTube 原版或卸载时撤除。
 */

import { ref } from 'vue'

import {
  buildCustomFontPageCSS,
  buildCustomFontShadowCSS,
  buildCustomFontStack,
  getCustomFontPreset,
} from '~/logic/customFont'
import type { Settings } from '~/logic/storage'
import { isNativeHandback, onNativeHandbackChange } from '~/utils/main'

const STYLE_ID = 'bwt-custom-font'
const CDN_LINK_PREFIX = 'bwt-font-cdn-'

export type CustomFontSource = 'none' | 'local' | 'cdn' | 'custom'

export interface CustomFontSyncState {
  mode: Settings['customizeFont']
  preset: Settings['fontPreset']
  fontFamily: string
  fontWeight: Settings['fontWeight']
  fontSizeScale: number
}

/** 当前生效字体来源与最终字体栈，供外观设置页展示状态与实时预览 */
export const customFontSource = ref<CustomFontSource>('none')
export const activeCustomFontStack = ref('')

let last: CustomFontSyncState = {
  mode: 'default',
  preset: 'lxgw-wenkai',
  fontFamily: '',
  fontWeight: 'default',
  fontSizeScale: 100,
}
let watchingHandback = false

/** 同一页面会话内缓存本地字体检测结果，避免重复绘制测量 */
const localFontCache = new Map<string, string | null>()

const PROBE_TEXT = 'mmmmmmmmmmlli观影如诗0123456789'
const BASE_FAMILIES = ['monospace', 'sans-serif', 'serif'] as const

/**
 * 通过 Canvas 文本宽度差检测本机是否已安装给定候选字体之一。
 * 返回首个命中的本地字体族名；未命中或环境不支持 Canvas 时返回 null。
 */
export function detectLocalFont(candidates: readonly string[]): string | null {
  if (typeof document === 'undefined' || candidates.length === 0)
    return null

  const cacheKey = candidates.join('|')
  if (localFontCache.has(cacheKey))
    return localFontCache.get(cacheKey)!

  let found: string | null = null
  try {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (ctx) {
      const baseWidths = BASE_FAMILIES.map((base) => {
        ctx.font = `72px ${base}`
        return ctx.measureText(PROBE_TEXT).width
      })

      for (const candidate of candidates) {
        const quoted = `"${candidate.replace(/"/g, '')}"`
        const matched = BASE_FAMILIES.some((base, i) => {
          ctx.font = `72px ${quoted}, ${base}`
          return Math.abs(ctx.measureText(PROBE_TEXT).width - baseWidths[i]) > 0.5
        })
        if (matched) {
          found = candidate
          break
        }
      }
    }
  }
  catch {
    found = null
  }

  localFontCache.set(cacheKey, found)
  return found
}

function ensureCdnLink(presetId: string, url: string) {
  const id = `${CDN_LINK_PREFIX}${presetId}`
  if (document.getElementById(id))
    return
  const link = document.createElement('link')
  link.id = id
  link.rel = 'stylesheet'
  link.href = url
  ;(document.head || document.documentElement).appendChild(link)
}

function upsert(parent: ParentNode & Node, css: string) {
  let el = parent.querySelector<HTMLStyleElement>(`#${STYLE_ID}`)
  if (!css) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement('style')
    el.id = STYLE_ID
  }
  if (el.textContent !== css)
    el.textContent = css
  if (!el.parentNode)
    parent.appendChild(el)
}

export function syncCustomFont(state: CustomFontSyncState) {
  last = { ...state }
  if (!watchingHandback) {
    watchingHandback = true
    onNativeHandbackChange(() => syncCustomFont(last))
  }

  const handback = isNativeHandback()
  if (state.mode === 'default' || handback) {
    customFontSource.value = 'none'
    activeCustomFontStack.value = ''
    upsert(document.documentElement, '')
    const shadowRoot = document.getElementById('bewlytube')?.shadowRoot
    if (shadowRoot)
      upsert(shadowRoot, '')
    return
  }

  let stack = ''
  if (state.mode === 'preset') {
    const preset = getCustomFontPreset(state.preset)
    const localName = detectLocalFont(preset.localNames)
    if (localName) {
      customFontSource.value = 'local'
      stack = buildCustomFontStack(localName, preset.genericFallback)
    }
    else {
      customFontSource.value = 'cdn'
      ensureCdnLink(preset.id, preset.cdnUrl)
      stack = buildCustomFontStack(preset.cdnFamily, preset.genericFallback)
    }
  }
  else {
    stack = buildCustomFontStack(state.fontFamily)
    customFontSource.value = stack ? 'custom' : 'none'
  }

  activeCustomFontStack.value = stack
  const options = {
    fontWeight: state.fontWeight,
    fontSizeScale: state.fontSizeScale,
  }

  upsert(document.documentElement, buildCustomFontPageCSS(stack, options))
  const shadowRoot = document.getElementById('bewlytube')?.shadowRoot
  if (shadowRoot)
    upsert(shadowRoot, buildCustomFontShadowCSS(stack, options))
}

export function removeCustomFont() {
  document.getElementById(STYLE_ID)?.remove()
  document.querySelectorAll(`link[id^="${CDN_LINK_PREFIX}"]`).forEach(el => el.remove())
  customFontSource.value = 'none'
  activeCustomFontStack.value = ''
}
