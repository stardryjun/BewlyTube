/**
 * 原生图标的「分部件」版本与点赞时拇指弹大（第四百一十九轮，docs/02 §6 第 38 条）。
 *
 * 大多数原生图标只用 CSS 换几何（nativeIcons.scss），换完仍是一条路径，只能整体动。
 * 少数要让局部单独动的图标在这里处理：找到原生路径所在的 <svg>，在里面追加一组分好部件的图形，
 * 原生路径由样式隐藏（`svg.bwt-native-parts > :not(.bwt-native-part-group)`），外壳不在时反过来。
 * - 「⋯」横 / 竖：三个圆点，悬停时依次放大；
 * - 下载：mingcute download-2-line 的托盘与箭头两段子路径，悬停时箭头落进托盘；
 * - 播放器影院模式 / 默认视图、全屏 / 退出全屏（第四百二十五轮）：部件数据由 scripts/gen-native-icons.ts 生成
 *   （nativeIconPieces.generated.ts）。悬停时箭头外撑 / 内收、侧栏箭头左右推；点击或按 t / f 切换后 1.5 秒内
 *   新建出的那组挂 `bwt-native-enter`，部件从反方向滑入。
 * YouTube 重绘图标会换掉整个 <svg> 或它的内容，切换影院 / 全屏时则只改同一条 <path> 的 d，
 * 所以 MutationObserver 同时监听子节点与 d 属性：d 与建组时记下的不同就拆掉旧组重建。
 *
 * 订阅按钮（第四百二十五轮）：订阅约 2 秒后 YouTube 删掉铃铛按钮里的「已订阅」文字节点、只留图标；这里在文字还在时
 * 把它记到按钮的 data-bwt-label，样式用 ::after 补回（文字来自 YouTube 自己，跟随界面语言）。
 * 点「订阅」时给 ytd-subscribe-button-renderer 挂 `bwt-sub-ring` 1.8 秒，样式里铃铛摇一摇。
 * YouTube 页面启用了 Trusted Types，这里只用 createElementNS 建节点，不用 innerHTML。
 *
 * 点赞弹大：视频「赞」的 aria-pressed 由 false 变为 true、且 2 秒内用户在这个按钮上按下过指针时，
 * 给按钮挂 `bwt-like-pop` 约 0.6 秒，样式里拇指弹大；变回 false 时立刻摘掉。烟花用 YouTube 原版 Lottie 的
 * 烟花图层（第四百二十轮），这里不管。要求「最近按过」是为了页面加载、切换视频时已赞的状态不播
 * （同第 413 轮日月动画的教训）。
 * 第四百二十轮之前是「点击后 60ms 读 aria-pressed」：YouTube 更新状态要 200～400ms，连点时读到的是上一次的
 * 旧状态，第二次点赞不弹大、却照样放原生烟花（第四百二十二轮逐帧录到）。改为直接监听属性变化。
 *
 * 取消后静默：任一切换按钮（赞、踩、评论赞踩等带 aria-pressed 的按钮）被用户从「已按下」改回「未按下」后，
 * 挂 `bwt-toggle-quiet`，直到指针离开该按钮。悬停动效只在未按下时播放，取消的那一刻鼠标还停在按钮上，
 * 状态一变就满足了悬停条件，拇指立刻上翘（第四百二十三轮实测）。
 *
 * 只认「按下时未赞」的那一次（第四百二十四轮）：点赞后约 0.8 秒取消时，YouTube 会先变为未赞、约 0.2 秒后
 * 因之前那次点赞的回应跳回已赞、再过 0.6 秒才最终未赞（逐帧录到），跳回已赞那一下我们的弹大与原生烟花都重播。
 * 现在 pointerdown 时记下当时是否已按下，弹大只在「按下时未赞」且这次按下还没用过时触发，一次按下只触发一次；
 * 原生烟花图层平时一律隐藏，只在 `bwt-like-pop` 挂着的 1.2 秒内显示（nativeControls.scss），状态再怎么跳也不会重播。
 */
import { isNativeHandback, onNativeHandbackChange } from '~/utils/main'

import { NATIVE_ICON_PIECES } from './nativeIconPieces.generated'

const SVG_NS = 'http://www.w3.org/2000/svg'
const PARTS_CLASS = 'bwt-native-parts'
const GROUP_CLASS = 'bwt-native-part-group'
const POP_CLASS = 'bwt-like-pop'
const POP_MS = 1200 // 覆盖拇指弹大（0.52 秒）与原生烟花（点赞后约 0.1～0.9 秒）
const POP_RECENT_MS = 2000
const popTimers = new WeakMap<Element, ReturnType<typeof setTimeout>>()
interface Press { at: number, wasPressed: boolean, used: boolean }
const lastPress = new WeakMap<Element, Press>()
const QUIET_CLASS = 'bwt-toggle-quiet'
const ENTER_CLASS = 'bwt-native-enter'
const ENTER_RECENT_MS = 1500
const RING_CLASS = 'bwt-sub-ring'
const RING_MS = 1800
let lastPlayerToggle = -Infinity

// 原生路径原文（与 scripts/native-icons.json 中同名条目一致）
const NATIVE_MORE_H = 'M6 10a2 2 0 100 4 2 2 0 000-4Zm6 0a2 2 0 100 4 2 2 0 000-4Zm6 0a2 2 0 100 4 2 2 0 000-4Z'
const NATIVE_MORE_V = 'M12 4a2 2 0 100 4 2 2 0 000-4Zm0 6a2 2 0 100 4 2 2 0 000-4Zm0 6a2 2 0 100 4 2 2 0 000-4Z'
const NATIVE_DOWNLOAD = 'M12 2a1 1 0 00-1 1v11.586l-4.293-4.293a1 1 0 10-1.414 1.414L12 18.414l6.707-6.707a1 1 0 10-1.414-1.414L13 14.586V3a1 1 0 00-1-1Zm7 18H5a1 1 0 000 2h14a1 1 0 000-2Z'

// mingcute:download-2-line（@iconify/json 2.2.219）拆成的两段子路径
const DOWNLOAD_TRAY = 'M20 15a1 1 0 0 1 1 1v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4a1 1 0 1 1 2 0v4h14v-4a1 1 0 0 1 1-1'
const DOWNLOAD_ARROW = 'M12 2a1 1 0 0 1 1 1v10.243l2.536-2.536a1 1 0 1 1 1.414 1.414l-4.066 4.066a1.25 1.25 0 0 1-1.768 0L7.05 12.121a1 1 0 1 1 1.414-1.414L11 13.243V3a1 1 0 0 1 1-1'

function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS(SVG_NS, tag)
  for (const [key, value] of Object.entries(attrs))
    el.setAttribute(key, String(value))
  return el
}

// mingcute:more-1-line / more-2-line 的圆点半径为 1.5
function dots(positions: Array<[number, number]>): SVGElement[] {
  return positions.map(([cx, cy]) => svgEl('circle', { cx, cy, r: 1.5, fill: 'currentColor', class: 'bwt-native-part bwt-native-dot' }))
}

// fill：原生路径的填充（播放器图标是 white），页面图标用 currentColor
type Builder = (fill: string) => SVGElement[]

const BUILDERS: Record<string, Builder> = {
  [NATIVE_MORE_H]: () => dots([[6, 12], [12, 12], [18, 12]]),
  [NATIVE_MORE_V]: () => dots([[12, 6], [12, 12], [12, 18]]),
  [NATIVE_DOWNLOAD]: () => [
    svgEl('path', { 'd': DOWNLOAD_TRAY, 'fill': 'currentColor', 'class': 'bwt-native-part bwt-native-tray' }),
    svgEl('path', { 'd': DOWNLOAD_ARROW, 'fill': 'currentColor', 'class': 'bwt-native-part bwt-native-arrow' }),
  ],
}
for (const [native, pieces] of Object.entries(NATIVE_ICON_PIECES)) {
  BUILDERS[native] = fill => pieces.map(piece => svgEl('path', {
    'd': piece.d,
    'fill': fill,
    'class': `bwt-native-part ${piece.name}`,
    ...(piece.evenodd ? { 'fill-rule': 'evenodd' } : {}),
  }))
}

function upgradeIcons() {
  // 交还原生时一律还原（第四百五十一轮）：不往原生图标里加分部件，已加的连同标记全部撤掉
  const handback = isNativeHandback()
  // 原生路径的 d 变了（影院 / 全屏切换），旧组作废
  for (const svg of Array.from(document.querySelectorAll<SVGSVGElement>(`svg.${PARTS_CLASS}`))) {
    if (handback || !svg.querySelector(`path[d="${svg.dataset.bwtNative}"]:not(.bwt-native-part)`)) {
      svg.querySelector(`.${GROUP_CLASS}`)?.remove()
      svg.classList.remove(PARTS_CLASS)
      delete svg.dataset.bwtNative
    }
  }
  if (handback) {
    document.querySelectorAll<HTMLElement>('[data-bwt-label]').forEach(el => delete el.dataset.bwtLabel)
    return
  }
  const entering = performance.now() - lastPlayerToggle <= ENTER_RECENT_MS
  for (const [native, build] of Object.entries(BUILDERS)) {
    for (const path of Array.from(document.querySelectorAll<SVGPathElement>(`path[d="${native}"]`))) {
      const svg = path.ownerSVGElement
      if (!svg || svg.classList.contains(PARTS_CLASS) || svg.closest('#bewlytube'))
        continue
      const group = svgEl('g', { class: GROUP_CLASS })
      if (entering && svg.closest('.ytp-size-button, .ytp-fullscreen-button')) {
        group.classList.add(ENTER_CLASS)
        // 进场动画播完就摘掉，否则这一组的悬停动效会一直被进场规则压住
        setTimeout(() => group.classList.remove(ENTER_CLASS), 700)
      }
      group.append(...build(path.getAttribute('fill') || 'currentColor'))
      svg.append(group)
      svg.dataset.bwtNative = native
      svg.classList.add(PARTS_CLASS)
    }
  }
  syncSubscribeLabels()
}

function syncSubscribeLabels() {
  for (const button of Array.from(document.querySelectorAll<HTMLElement>('ytd-subscription-notification-toggle-button-renderer-next button'))) {
    const text = button.querySelector('.ytSpecButtonShapeNextButtonTextContent')?.textContent?.trim()
    if (text && button.dataset.bwtLabel !== text)
      button.dataset.bwtLabel = text
  }
}

function setupPlayerToggleTracking() {
  document.addEventListener('pointerdown', (event) => {
    if ((event.target as Element | null)?.closest?.('.ytp-size-button, .ytp-fullscreen-button'))
      lastPlayerToggle = performance.now()
  }, true)
  document.addEventListener('keydown', (event) => {
    if (!event.ctrlKey && !event.metaKey && !event.altKey && (event.key === 't' || event.key === 'f') && !(event.target as Element | null)?.closest?.('input, textarea, [contenteditable]'))
      lastPlayerToggle = performance.now()
  }, true)
}

function setupSubscribeRing() {
  const timers = new WeakMap<Element, ReturnType<typeof setTimeout>>()
  document.addEventListener('pointerdown', (event) => {
    // #subscribe-button 是 ytd-subscribe-button-renderer 外层的容器，不在它里面
    const button = (event.target as Element | null)?.closest?.('ytd-subscribe-button-renderer button')
    // 只在「订阅」（实心主按钮）上按下时摇；已订阅后的按钮是 Tonal
    if (!button?.classList.contains('ytSpecButtonShapeNextFilled') || isNativeHandback())
      return
    const renderer = button.closest('ytd-subscribe-button-renderer')!
    clearTimeout(timers.get(renderer))
    renderer.classList.add(RING_CLASS)
    timers.set(renderer, setTimeout(() => renderer.classList.remove(RING_CLASS), RING_MS))
  }, true)
}

function quietUntilLeave(button: Element) {
  button.classList.add(QUIET_CLASS)
  button.addEventListener('pointerleave', () => button.classList.remove(QUIET_CLASS), { once: true })
}

function setupTogglePress() {
  document.addEventListener('pointerdown', (event) => {
    const button = (event.target as Element | null)?.closest?.('button[aria-pressed]')
    if (button)
      lastPress.set(button, { at: performance.now(), wasPressed: button.getAttribute('aria-pressed') === 'true', used: false })
  }, true)

  new MutationObserver((records) => {
    // 交还原生时点赞 / 切换按钮不加任何动效类
    if (isNativeHandback())
      return
    for (const record of records) {
      const button = record.target as Element
      const pressed = button.getAttribute('aria-pressed') === 'true'
      if (pressed === (record.oldValue === 'true'))
        continue
      const press = lastPress.get(button)
      const byUser = !!press && performance.now() - press.at <= POP_RECENT_MS
      if (!pressed && byUser && button.matches(':hover'))
        quietUntilLeave(button)
      if (!button.closest('like-button-view-model'))
        continue
      clearTimeout(popTimers.get(button))
      button.classList.remove(POP_CLASS)
      if (!pressed || !byUser || press.wasPressed || press.used)
        continue
      press.used = true
      void (button as HTMLElement).offsetWidth // 摘掉类后强制回流，连续点赞时动画从头开始
      button.classList.add(POP_CLASS)
      popTimers.set(button, setTimeout(() => button.classList.remove(POP_CLASS), POP_MS))
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['aria-pressed'], attributeOldValue: true, subtree: true })
}

export function setupNativeIconParts() {
  let queued = false
  new MutationObserver(() => {
    if (queued)
      return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      upgradeIcons()
    })
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['d'] })
  upgradeIcons()
  onNativeHandbackChange(upgradeIcons)
  setupTogglePress()
  setupPlayerToggleTracking()
  setupSubscribeRing()
}
