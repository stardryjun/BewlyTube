/**
 * 卡片悬停底色（第三百六十二轮）。运行在主世界：要读 Polymer 挂在节点上的 `data`。
 *
 * 原生视频卡片的悬停层由 YouTube 脚本控制：外层加 `ytSpecTouchFeedbackShapeHovered` 才显示，
 * 底色是卡片数据里 `themedPalette.*.additiveBackground`（ARGB 整数）写进的行内样式——
 * 按封面主色取一个 HSL 饱和度 0.55、亮度 0.529 的颜色，浅色 13%、深色 17% 透明度（深色本扩展加深到 28%）。
 *
 * Shorts、播放列表 / 合集、搜索结果横排卡片原生没有悬停层，由 common.scss 的 `::before` 补上。这里负责两件事：
 * 1. 鼠标停在缩略图上时，原生内嵌预览播放器（挂在 ytd-app 下的 #video-preview，不在卡片里）会盖住卡片，
 *    卡片的 `:hover` 随之失效、底色消失。改为按指针下方的卡片挂 `bwt-card-hover` 属性，样式把它当作悬停。
 *    首页等网格里的 Shorts，原生其实有悬停：网格项数据带 `onFocusEffect`（`ON_FOCUS_STYLE_BACKGROUND`）时，
 *    原生脚本给外层 `ytd-rich-item-renderer` 写行内底色与 10px 同色 box-shadow——外扩只有 10px、圆角被阴影撑到 26px。
 *    第三百六十四轮起样式隐藏这层原生绘制，统一由补层按同一几何画，颜色取 `onFocusEffect.onFocusColor`（与原生同值）。
 * 2. 给卡片写上与原生同规则的悬停色：有原生调色板就用调色板；没有就从封面按「面积占比 + 色度」打分取主色
 *    （莫奈取色思路），再换算成原生那一档。取不到时不写，样式退回 `--bwt-fill-1`。
 */
import { isNativeHandback, onNativeHandbackChange } from '~/utils/main'

/**
 * 「所有订阅频道」页的频道卡片（第三百九十五轮）：没有封面，按头像取色；
 * 样式在 common.scss「所有订阅频道」一节（卡片自带页面内容卡片底，取色层叠在其上）
 */
const CHANNEL_CARD_SELECTOR = 'ytd-browse[page-subtype="subscriptions-channels"] ytd-channel-renderer'

/** 与 common.scss「补悬停底色」的卡片列表保持一致（频道卡片除外，见上） */
const CARD_SELECTOR = [
  'ytm-shorts-lockup-view-model-v2',
  'ytm-shorts-lockup-view-model:not(ytm-shorts-lockup-view-model-v2 *)',
  'ytd-reel-item-renderer',
  'yt-lockup-view-model:has(yt-collections-stack)',
  'ytd-grid-playlist-renderer',
  'ytd-playlist-renderer',
  'ytd-radio-renderer',
  'ytd-video-renderer',
  'ytd-channel-featured-content-renderer yt-lockup-view-model',
  // 「你」页货架里的旧版卡（Shorts，第五百八十轮）
  'ytd-rich-grid-media',
  // 播放列表详情页（稍后观看 / 赞过的视频等）的视频行，样式在 playlistPage.scss（第四百零三轮）
  'ytd-browse[page-subtype="playlist"] ytd-playlist-video-renderer',
  'ytd-browse[page-subtype="playlist"] yt-lockup-view-model',
  // 播放页播放列表面板的视频行，样式在 watchPage.scss（第四百三十五轮）；当前播放行见文件末尾
  'ytd-playlist-panel-renderer ytd-playlist-panel-video-renderer',
  CHANNEL_CARD_SELECTOR,
].join(', ')

const HOVER_ATTR = 'bwt-card-hover'
const TINT_KEY_ATTR = 'data-bwt-tint-key'
/** 浅色沿用原生调色板 additiveBackground 的透明度字节 0x21（13%） */
const LIGHT_ALPHA = 0x21 / 255
/** 深色：原生是 0x2B（17%），在深色底上发闷；仓库所有者第三百六十三轮选定加深到 28%（common.scss 对原生层同步加深） */
const DARK_ALPHA = 0.28
/** 原生悬停色的 HSL 饱和度与亮度（实测样本里最常见的一档；无彩色封面为灰） */
const NATIVE_SATURATION = 0.55
const NATIVE_LIGHTNESS = 135 / 255
/** 有彩色像素占比低于此值按无彩色处理（实测原生判灰的封面约 0.15，其余均在 0.3 以上） */
const GRAY_THRESHOLD = 0.2

type Rgb = [number, number, number]

const sampledTints = new Map<string, Promise<Rgb | null>>()
let hoveredCard: Element | null = null

function cardAt(target: EventTarget | null, x: number, y: number): Element | null {
  if (!(target instanceof Element))
    return null
  // 预览层整体（#video-preview > ytd-video-preview-loader > 容器 > ytd-video-preview）：
  // 加载层容器比播放器大一圈，只认 ytd-video-preview 会把指针在加载层上时当成离开卡片（第三百六十七轮）
  const preview = target.closest('#video-preview, ytd-video-preview-loader, ytd-video-preview')
  if (!preview)
    return target.closest(CARD_SELECTOR)
  // 指针在预览播放器上：找它正下方的那张卡片（跳过预览自身、其内部与其祖先链）
  for (const el of document.elementsFromPoint(x, y)) {
    if (preview.contains(el) || el.contains(preview))
      continue
    return el.closest(CARD_SELECTOR)
  }
  return null
}

function setHoveredCard(card: Element | null) {
  if (card === hoveredCard)
    return
  hoveredCard?.removeAttribute(HOVER_ATTR)
  hoveredCard = card
  if (card) {
    card.setAttribute(HOVER_ATTR, '')
    applyTint(card)
  }
}

function argbToRgb(value: number): Rgb {
  return [(value >>> 16) & 255, (value >>> 8) & 255, value & 255]
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]
}

function rgbToHue(r: number, g: number, b: number): number {
  const mx = Math.max(r, g, b)
  const mn = Math.min(r, g, b)
  const d = mx - mn
  if (!d)
    return 0
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  h *= 60
  return h < 0 ? h + 360 : h
}

function srgbToLinear(v: number) {
  const u = v / 255
  return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4
}

/**
 * 封面主色：按 OKLCH 色相统计有彩色像素，每个色相取 ±15° 内的面积占比与平均色度打分
 * （面积占比为主、色度为辅），胜出色相范围内像素的平均色取 HSL 色相，再套原生的饱和度与亮度。
 */
async function sampleThumbnail(url: string, portraitCrop = false): Promise<Rgb | null> {
  try {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.src = url
    await img.decode()
    // 竖屏裁切（第五百八十一轮）：旧版卡里的 Shorts 用横版封面（hq2 / hqdefault），竖屏画面只占中间，两侧是大片灰边，
    // 灰边让有彩色像素占比低于 GRAY_THRESHOLD，整张判成灰色。此时只取中间 9:16 一列；
    // 4:3 的 hqdefault 上下还有黑边，先按 16:9 取画面高度。本来就是竖图的封面不裁
    let sx = 0
    let sy = 0
    let sw = img.naturalWidth
    let sh = img.naturalHeight
    if (portraitCrop && sw > sh) {
      sh = Math.min(sh, (sw * 9) / 16)
      sw = (sh * 9) / 16
      sx = (img.naturalWidth - sw) / 2
      sy = (img.naturalHeight - sh) / 2
    }
    const W = portraitCrop ? 27 : 64
    const H = portraitCrop ? 48 : 36
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx)
      return null
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H)
    const px = ctx.getImageData(0, 0, W, H).data

    const pop = new Float64Array(360)
    const chromaSum = new Float64Array(360)
    const rSum = new Float64Array(360)
    const gSum = new Float64Array(360)
    const bSum = new Float64Array(360)
    const total = px.length / 4
    let colorful = 0
    for (let i = 0; i < px.length; i += 4) {
      const r = srgbToLinear(px[i])
      const g = srgbToLinear(px[i + 1])
      const b = srgbToLinear(px[i + 2])
      const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
      const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
      const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
      const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
      const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
      const chroma = Math.hypot(A, B) * 250
      if (chroma < 5)
        continue
      let hue = Math.round((Math.atan2(B, A) * 180) / Math.PI)
      hue = ((hue % 360) + 360) % 360
      colorful++
      pop[hue]++
      chromaSum[hue] += chroma
      rSum[hue] += px[i]
      gSum[hue] += px[i + 1]
      bSum[hue] += px[i + 2]
    }
    if (colorful / total < GRAY_THRESHOLD)
      return hslToRgb(0, 0, NATIVE_LIGHTNESS)

    let best = -1
    let bestScore = -Infinity
    for (let h = 0; h < 360; h++) {
      if (!pop[h])
        continue
      let excited = 0
      for (let k = h - 15; k <= h + 15; k++)
        excited += pop[(k + 360) % 360]
      const proportion = excited / total
      if (proportion < 0.01)
        continue
      const chroma = chromaSum[h] / pop[h]
      const score = proportion * 70 + (chroma - 48) * (chroma < 48 ? 0.1 : 0.3)
      if (score > bestScore) {
        bestScore = score
        best = h
      }
    }
    if (best < 0)
      return hslToRgb(0, 0, NATIVE_LIGHTNESS)

    let R = 0
    let G = 0
    let B = 0
    let P = 0
    for (let k = best - 15; k <= best + 15; k++) {
      const j = (k + 360) % 360
      R += rSum[j]
      G += gSum[j]
      B += bSum[j]
      P += pop[j]
    }
    return hslToRgb(rgbToHue(R / P, G / P, B / P), NATIVE_SATURATION, NATIVE_LIGHTNESS)
  }
  catch {
    return null
  }
}

function writeTint(card: HTMLElement, key: string, rgb: Rgb, lightAlpha = LIGHT_ALPHA, darkAlpha = DARK_ALPHA) {
  if (card.getAttribute(TINT_KEY_ATTR) !== key)
    return
  const [r, g, b] = rgb
  card.style.setProperty('--bwt-card-hover-light', `rgb(${r} ${g} ${b} / ${lightAlpha.toFixed(3)})`)
  card.style.setProperty('--bwt-card-hover-dark', `rgb(${r} ${g} ${b} / ${darkAlpha.toFixed(3)})`)
}

function applyTint(card: Element) {
  if (!(card instanceof HTMLElement))
    return
  // 1. 原生颜色数据：首页 / 个人页网格里视频与合集卡片的 themedPalette.additiveBackground，
  //    或首页网格 Shorts 的 onFocusEffect.onFocusColor（均为 ARGB 整数，浅色 / 深色各一档）
  const item = (card.closest('ytd-rich-item-renderer') as any)?.data
  const lockup = item?.content?.lockupViewModel
  const palette = lockup?.themedPalette
  const focusColor = item?.onFocusEffect?.onFocusColor
  const nativeLight: unknown = palette ? palette.lightThemePalette?.additiveBackground : focusColor?.lightTheme
  // 频道卡片取头像（yt3.googleusercontent.com / yt3.ggpht.com，实测可跨域读像素），其余卡片取封面
  const img = card.matches(CHANNEL_CARD_SELECTOR)
    ? card.querySelector<HTMLImageElement>('#avatar img[src*="googleusercontent.com"], #avatar img[src*="ggpht.com"]')
    : card.querySelector<HTMLImageElement>('img[src*="ytimg.com"]')
  const key = typeof nativeLight === 'number' ? `native:${nativeLight}:${img?.src ?? ''}` : img?.src ? `img:${img.src}` : ''
  if (!key || card.getAttribute(TINT_KEY_ATTR) === key)
    return
  card.setAttribute(TINT_KEY_ATTR, key)
  card.style.removeProperty('--bwt-card-hover-light')
  card.style.removeProperty('--bwt-card-hover-dark')

  if (typeof nativeLight === 'number') {
    writeTint(card, key, argbToRgb(nativeLight), ((nativeLight >>> 24) & 255) / 255, DARK_ALPHA)
    return
  }
  // 2. 封面取色（同一张封面只取一次）；Shorts 卡只取封面中间的竖屏画面（见 sampleThumbnail）
  if (!img?.src)
    return
  const portraitCrop = !!card.querySelector('a[href^="/shorts/"]')
  const cacheKey = portraitCrop ? `portrait:${img.src}` : img.src
  let pending = sampledTints.get(cacheKey)
  if (!pending) {
    pending = sampleThumbnail(img.src, portraitCrop)
    sampledTints.set(cacheKey, pending)
  }
  pending.then((rgb) => {
    if (rgb)
      writeTint(card, key, rgb)
  })
}

document.addEventListener(
  'mouseover',
  (e) => {
    setHoveredCard(isNativeHandback() ? null : cardAt(e.target, e.clientX, e.clientY))
  },
  { capture: true, passive: true },
)

// 指针离开页面时 mouseover 不会再触发，主动清掉
document.addEventListener(
  'mouseout',
  (e) => {
    if (!e.relatedTarget)
      setHoveredCard(null)
  },
  { capture: true, passive: true },
)

/**
 * 播放页播放列表面板的当前播放行（第四百三十五轮）：取色底常驻显示（watchPage.scss 对 [selected] 行用 --bwt-card-hover-target），
 * 不等悬停就取色。换视频时原生只改 selected 属性、行节点复用；面板懒加载与换列表时行节点增删。每帧最多处理一次。
 */
const SELECTED_PANEL_ROW = 'ytd-playlist-panel-renderer ytd-playlist-panel-video-renderer[selected]'
let selectedRowQueued = false
/**
 * 面板毛玻璃底下垫的封面（第四百三十八轮，docs/02 §6 第 39 条）：取当前播放行链接里的视频 id 拼缩略图地址，
 * 写到面板的 --bwt-panel-cover，由 watchPage.scss 放大铺满并模糊。用 id 拼而不读 img，避免缩略图懒加载时取不到
 */
const PANEL_COVER_VAR = '--bwt-panel-cover'
function syncPanelCover(row: Element) {
  const panel = row.closest<HTMLElement>('ytd-playlist-panel-renderer')
  const href = row.querySelector<HTMLAnchorElement>('a#wc-endpoint')?.href
  if (!panel || !href)
    return
  const id = new URL(href, location.href).searchParams.get('v')
  if (!id || !/^[\w-]{6,}$/.test(id))
    return
  const value = `url("https://i.ytimg.com/vi/${id}/hqdefault.jpg")`
  if (panel.style.getPropertyValue(PANEL_COVER_VAR) !== value)
    panel.style.setProperty(PANEL_COVER_VAR, value)
}

function tintSelectedPanelRows() {
  selectedRowQueued = false
  if (isNativeHandback())
    return
  for (const row of Array.from(document.querySelectorAll(SELECTED_PANEL_ROW))) {
    applyTint(row)
    syncPanelCover(row)
  }
}
new MutationObserver((records) => {
  if (selectedRowQueued)
    return
  // 只关心面板内的变化：selected 属性、节点增删、封面 src（缩略图懒加载，src 为空时取色会放弃，需在加载后重试）
  if (!records.some(r => (r.target as Element).closest?.('ytd-playlist-panel-renderer')))
    return
  selectedRowQueued = true
  requestAnimationFrame(tintSelectedPanelRows)
}).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['selected', 'src'] })

/**
 * 交还原生时把写在原生卡片 / 面板上的标记与变量全部撤掉（第四百五十一轮：原生模式下不改动原生页面）；
 * 收回接管时重新给当前播放行取色。悬停中的卡片由下一次 mouseover 重新标记。
 */
onNativeHandbackChange((native) => {
  if (!native) {
    tintSelectedPanelRows()
    return
  }
  setHoveredCard(null)
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(`[${TINT_KEY_ATTR}]`))) {
    el.removeAttribute(TINT_KEY_ATTR)
    el.style.removeProperty('--bwt-card-hover-light')
    el.style.removeProperty('--bwt-card-hover-dark')
  }
  document.querySelectorAll<HTMLElement>('ytd-playlist-panel-renderer').forEach(panel => panel.style.removeProperty(PANEL_COVER_VAR))
})
