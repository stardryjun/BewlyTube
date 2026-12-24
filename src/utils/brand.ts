/**
 * BewlyTube 品牌标志的唯一来源（第五百轮）。素材是仓库所有者定稿的三份 SVG（`src/assets/brand/`，第四百九十九轮存入）：
 * 图标（「日食」：红色渐变圆 + 偏右的玻璃圆 + 白色播放键）、字标（「Bewly / Tube」，中间红色渐变斜杠）、组合版。
 * 顶栏 Logo、恢复按钮、切换动画的飞行标记、标签页图标、设置「关于」页都从这里取，不再各写一份图形。
 *
 * 三件处理：
 * - **渐变 id 加唯一后缀**：素材靠 `url(#id)` 引用渐变。同一文档里放多份时 id 重复，且先出现的那份若处于
 *   `display: none`（例如交还原生后隐藏的外壳），其余几份的渐变在 Chrome 里会画不出来。每次输出都换一组 id。
 * - **字标颜色跟随令牌**：字标文字用 `currentColor`，素材根节点写死了 `color="#ffffff"`（深色底用），
 *   浅色主题下会看不见。去掉这个属性，由外层 `color: var(--bwt-logo-color)` 决定。
 * - **品牌红跟随主题色**（第五百零一轮，仓库所有者：「之前的设计是让 logo 跟着主题色走的」）：素材渐变的三个色
 *   `#ff6b6b / #dc2828 / #991b1b` 换成 `--bwt-brand-light / --bwt-theme-color / --bwt-brand-dark`（variables.scss，
 *   由主题色在 OKLCH 里调亮 / 调暗得到；默认主题色 #dc2828 下与素材原色基本一致）。`stop-color` 属性不认 CSS 变量，
 *   所以改写成 style。
 */
import iconRaw from '~/assets/brand/bewlytube-icon.svg?raw'
import logoRaw from '~/assets/brand/bewlytube-logo.svg?raw'
import wordmarkRaw from '~/assets/brand/bewlytube-wordmark.svg?raw'
import youtubeRaw from '~/assets/third-party/youtube-logo.svg?raw'

let seq = 0

/** 素材里的品牌红渐变三色 → 取值表达式 */
const BRAND_STOPS: Record<string, (theme: string) => string> = {
  '#ff6b6b': theme => `oklch(from ${theme} calc(l + 0.12) calc(c * 0.9) h)`,
  '#dc2828': theme => theme,
  '#991b1b': theme => `oklch(from ${theme} calc(l - 0.13) calc(c * 0.75) h)`,
}
const STOP_RE = /stop-color="(#ff6b6b|#dc2828|#991b1b)"/gi

/** 页面内的标志：渐变色读令牌，主题色一改就跟着变 */
function themedStops(raw: string): string {
  const tokens: Record<string, string> = { '#ff6b6b': '--bwt-brand-light', '#dc2828': '--bwt-theme-color', '#991b1b': '--bwt-brand-dark' }
  return raw.replace(STOP_RE, (_, hex: string) => `style="stop-color: var(${tokens[hex.toLowerCase()]}, ${hex})"`)
}

function prepare(raw: string): string {
  const n = ++seq
  return themedStops(raw)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\bid="([^"]+)"/g, (_, id: string) => `id="${id}-bwt${n}"`)
    .replace(/url\(#([^)]+)\)/g, (_, id: string) => `url(#${id}-bwt${n})`)
    // 只去掉根节点上的 color（`stop-color` 前面是连字符，不会被 \s 匹配到）
    .replace(/(<svg\b[^>]*?)\scolor="[^"]*"/, '$1')
    .replace('<svg ', '<svg aria-hidden="true" focusable="false" ')
    .trim()
}

/** 图标（viewBox 64×64） */
export function brandIconSvg(): string {
  return prepare(iconRaw)
}

/** 字标（viewBox 5610×1000，基线在 y=0，上方 760、下方 240） */
export function brandWordmarkSvg(): string {
  return prepare(wordmarkRaw)
}

/** 组合版（viewBox 331.1×64） */
export function brandLogoSvg(): string {
  return prepare(logoRaw)
}

/**
 * 将静态 SVG 字符串解析为可安全挂载到宿主 DOM 的 SVG 元素，避免使用 `innerHTML`
 * （兼容 YouTube 页面 Trusted Types 与商店静态安全扫描）。
 */
export function parseSvgElement(svgMarkup: string): Element {
  const doc = new DOMParser().parseFromString(svgMarkup, 'image/svg+xml')
  return document.importNode(doc.documentElement, true)
}

/**
 * 标签页图标：独立图片，读不到页面的 CSS 变量，所以把当前主题色直接写进渐变（index.ts 在主题色变化时重画）。
 */
export function brandIconDataUrl(themeColor: string): string {
  const svg = iconRaw.replace(STOP_RE, (_, hex: string) => `style="stop-color: ${BRAND_STOPS[hex.toLowerCase()](themeColor)}"`)
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

/**
 * 顶栏 Logo 的图标框（px），顶栏 Logo（brandTopBarLogoSvg）与切换动画（contentScripts/index.ts）共用。
 * 第五百零一轮：图标框由组合版比例的 23.6 放大到 34（仓库所有者：「图标有点小」；可见部分约 26×22，
 * 与旧的圆形标记相当，也接近恢复按钮里的 40）；字标高 20、与图标间距 6（第五百零七轮起合成在 brandTopBarLogoSvg 里）。
 */
export const TOP_BAR_LOGO_ICON = 34

/**
 * 顶栏图标中心在视口里的位置（外壳隐藏、量不到时的后备值）：顶栏左内边距 20 + Logo 按钮左内边距 8 + 半个图标框；
 * 纵向为顶栏（64px）正中 —— Logo 按钮在顶栏里垂直居中，图标是组合里最高的元素。
 */
export const TOP_BAR_LOGO_ICON_CENTER = { x: 20 + 8 + TOP_BAR_LOGO_ICON / 2, y: 32 }

// #region 搜索浮层与切换动画用的拆分版标志（第五百零七轮）
//
// 「bewly」「tube」要能分别从斜杠里滑出 / 缩回：把字标拆成 bewly、斜杠、tube 三层，沿斜杠的倾斜方向切出左右两块
// 裁剪区，文字平移到斜杠另一侧即被藏住，切口落在 160 单位粗的斜杠下面。坐标与平移量在原型里逐帧核对过（第 503～506 轮）。

function pick(raw: string, re: RegExp): string {
  const m = raw.match(re)
  if (!m)
    throw new Error(`品牌素材结构与预期不符：${re}`)
  return m[1]
}

const ICON_DEFS = pick(iconRaw, /<defs>([\s\S]*?)<\/defs>/)
const ICON_BODY = pick(iconRaw, /<\/defs>([\s\S]*?)<\/svg>/)
const WM_DEFS = pick(wordmarkRaw, /<defs>([\s\S]*?)<\/defs>/)
const WM_BEWLY = pick(wordmarkRaw, /(<g fill="currentColor">[\s\S]*?<\/g>)\s*<line/)
const WM_SLASH = pick(wordmarkRaw, /(<line[^>]*\/>)/)
const WM_TUBE = pick(wordmarkRaw, /(<g transform="translate\(3593\.0 0\)"[\s\S]*?<\/g>)\s*<\/svg>/)

/** 斜杠在字标坐标里的两个端点（素材 `<line>`），换算裁剪线用 */
const SLASH = { x1: 3328, y1: -615, x2: 2992.7, y2: 145 }

/** 把一条穿过斜杠中线的直线延长到 y0、y1 两处，返回左右两块裁剪多边形（字标放在 (ox, baseline)、缩放 k 之后的坐标） */
function slashClips(ox: number, baseline: number, k: number, y0: number, y1: number, far: number): [string, string] {
  const ax = ox + k * SLASH.x1
  const ay = baseline + k * SLASH.y1
  const slope = (SLASH.x2 - SLASH.x1) / (SLASH.y2 - SLASH.y1)
  const xt = +(ax + (y0 - ay) * slope).toFixed(2)
  const xb = +(ax + (y1 - ay) * slope).toFixed(2)
  return [
    `${-far},${y0} ${xt},${y0} ${xb},${y1} ${-far},${y1}`,
    `${xt},${y0} ${far},${y0} ${far},${y1} ${xb},${y1}`,
  ]
}

/**
 * 顶栏 Logo（一张 152.2×34 的 SVG）：图标 34 + 间距 6 + 字标高 20（基线 y=22.2）。
 * - `.top-bar__logo-icon`：图标（内含 64×64 透明框，量出来的尺寸就是图标框 34，切换动画按它找落点）
 * - `.bwt-mark-icon-slide` / `.bwt-mark-bewly`：斜杠左侧，右移 TOP_BAR_MARK_HIDE.left 即藏进斜杠
 * - `.bwt-mark-tube`：斜杠右侧，左移 TOP_BAR_MARK_HIDE.right 即藏进斜杠
 * - `.bwt-mark-slash`：斜杠，收起时以自身中心 scaleY 收成一条线
 */
export const TOP_BAR_LOGO_WIDTH = 152.2
export const TOP_BAR_MARK_HIDE = { left: 110, right: -55 }
export function brandTopBarLogoSvg(): string {
  const wm = 'translate(40 22.2) scale(0.02)'
  const [l, r] = slashClips(40, 22.2, 0.02, -5, 40, 300)
  return prepare(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TOP_BAR_LOGO_WIDTH} 34" fill="none"><defs>${ICON_DEFS}${WM_DEFS}`
    + `<clipPath id="tb-clip-l" clipPathUnits="userSpaceOnUse"><polygon points="${l}"/></clipPath>`
    + `<clipPath id="tb-clip-r" clipPathUnits="userSpaceOnUse"><polygon points="${r}"/></clipPath></defs>`
    + `<g clip-path="url(#tb-clip-l)"><g class="bwt-mark-icon-slide"><g class="top-bar__logo-icon" transform="scale(${TOP_BAR_LOGO_ICON / 64})"><rect width="64" height="64" fill="none"/>${ICON_BODY}</g></g></g>`
    + `<g clip-path="url(#tb-clip-l)"><g class="bwt-mark-bewly"><g transform="${wm}">${WM_BEWLY}</g></g></g>`
    + `<g clip-path="url(#tb-clip-r)"><g class="bwt-mark-tube"><g transform="${wm}">${WM_TUBE}</g></g></g>`
    + `<g class="bwt-mark-slash"><g transform="${wm}">${WM_SLASH}</g></g></svg>`)
}

/**
 * 搜索浮层的 BewlyTube 大 Logo：viewBox `0 -4 345.1 72`，显示高 112.5px（1.5625 px/单位）。
 * 字标与组合版同大（0.046），图标框由组合版的 54 放大到 72（第 506 轮：「左边的非文字部分大一点」），字标随之右移 18。
 * 光晕照蓝本 Logo.vue 三层（2px 20% / 8px 60% / 34px 80%）：图标、斜杠为主题色，bewly、tube 为 `--bwt-brand-glow-word`；
 * 用 feDropShadow 加在裁剪层外面（不然光晕会沿斜杠被切出直边），标准差 = 半径 / 2 / 1.5625。
 */
const SEARCH_HERO_HEIGHT = 112.5
export const SEARCH_HERO_HIDE = { left: 240, right: -135 }
export function brandSearchHeroSvg(): string {
  const px = SEARCH_HERO_HEIGHT / 72
  const wm = 'translate(87 46.96) scale(0.046)'
  const [l, r] = slashClips(87, 46.96, 0.046, -30, 94, 700)
  const glow = (id: string, color: string) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="-120" y="-110" width="600" height="290" color-interpolation-filters="sRGB">${
    ([[2, 0.2], [8, 0.6], [34, 0.8]] as const).map(([radius, opacity]) =>
      `<feDropShadow dx="0" dy="0" stdDeviation="${+(radius / 2 / px).toFixed(2)}" style="flood-color: ${color}; flood-opacity: ${opacity}"/>`).join('')
  }</filter>`
  return prepare(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -4 345.1 72" fill="none"><defs>${ICON_DEFS}${WM_DEFS}`
    + `<clipPath id="hero-clip-l" clipPathUnits="userSpaceOnUse"><polygon points="${l}"/></clipPath>`
    + `<clipPath id="hero-clip-r" clipPathUnits="userSpaceOnUse"><polygon points="${r}"/></clipPath>`
    + `${glow('hero-glow-theme', 'var(--bwt-theme-color)')}${glow('hero-glow-word', 'var(--bwt-brand-glow-word)')}</defs>`
    + `<g class="bwt-hero-glow" filter="url(#hero-glow-theme)"><g clip-path="url(#hero-clip-l)"><g class="bwt-hero-l"><g transform="translate(0 -4) scale(1.125)">${ICON_BODY}</g></g></g></g>`
    + `<g class="bwt-hero-glow" filter="url(#hero-glow-word)"><g clip-path="url(#hero-clip-l)"><g class="bwt-hero-l"><g transform="${wm}">${WM_BEWLY}</g></g></g></g>`
    + `<g class="bwt-hero-glow" filter="url(#hero-glow-word)"><g clip-path="url(#hero-clip-r)"><g class="bwt-hero-r"><g transform="${wm}">${WM_TUBE}</g></g></g></g>`
    + `<g class="bwt-hero-glow" filter="url(#hero-glow-theme)"><g transform="${wm}">${WM_SLASH}</g></g></svg>`)
}

/**
 * 搜索浮层的 YouTube 大 Logo（设置里的可选项，第 495～506 轮）：图标与字标是两张 SVG，
 * 「从图标里划出来」—— `.yt-hero__move` 初始右移让图标居中、`.yt-hero__slide` 初始左移藏在图标后，
 * `.yt-hero__clip` 只裁左缘、随图标移动。高 62px 时图标宽 89.9、字标宽 198.4。
 */
const YOUTUBE_HERO_HEIGHT = 62
export const YOUTUBE_HERO_HIDE = { move: YOUTUBE_HERO_HEIGHT * 64 / 20 / 2, slide: -YOUTUBE_HERO_HEIGHT * 64 / 20 }
export function youtubeSearchHeroHtml(): string {
  const icon = pick(youtubeRaw, /<g class="yt-icon">([\s\S]*?)<\/g>/)
  const word = pick(youtubeRaw, /<g class="yt-word" fill="currentColor">([\s\S]*?)<\/g>/)
  const svg = (box: string, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" aria-hidden="true" focusable="false">${body}</svg>`
  return `<div class="yt-hero__move"><span class="yt-hero__icon">${svg('0 0 29 20', icon)}</span>`
    + `<span class="yt-hero__word"><span class="yt-hero__clip"><span class="yt-hero__slide">${svg('29 0 64 20', `<g fill="currentColor">${word}</g>`)}</span></span></span></div>`
}

// #endregion
