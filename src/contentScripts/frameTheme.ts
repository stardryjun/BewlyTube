/**
 * 浮层里同域内嵌页（如「我的广告中心」= youtube.com/aboutthisad）的配色适配。
 *
 * 这类内嵌页是 Google 的独立页面：自身背景透明、文字与卡片按浅色主题写死
 * （正文 rgb(19,19,20)、卡片纯白、展开头浅灰、链接深蓝）。外壳刷上全站毛玻璃后，
 * 深色主题下文字几乎看不见、白卡片很突兀（第三百二十九轮实测）。
 *
 * 扩展的页面样式进不了 iframe，但它和 YouTube 同域，内容脚本可以直接往它的 document 注入样式。
 * 颜色值在注入时从全站令牌（`--bwt-*`）读出，不在这里写死。
 */
import { isNativeHandback, onNativeHandbackChange } from '~/utils/main'

const STYLE_ID = 'bwt-frame-theme'
const CARD_ATTR = 'data-bwt-card'
const MUTED_ATTR = 'data-bwt-muted'
const SURFACE_ATTR = 'data-bwt-surface'

/** 解析 `rgb()/rgba()`，返回 [r, g, b, a] */
function parseRgb(value: string): [number, number, number, number] | null {
  const m = value.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/)
  if (!m)
    return null
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])]
}

function luminance([r, g, b]: [number, number, number, number]): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

/**
 * 给内嵌页里的元素打标记：不透明的浅色块 = 卡片；偏灰的文字 = 次要文字。
 * 必须在注入配色样式**之前**读计算值，否则读到的已经是改过的颜色。
 */
function markElements(doc: Document, root: ParentNode) {
  const win = doc.defaultView
  if (!win)
    return
  for (const el of Array.from(root.querySelectorAll<HTMLElement>('*'))) {
    if (el.hasAttribute(CARD_ATTR) || el.hasAttribute(MUTED_ATTR) || el.hasAttribute(SURFACE_ATTR))
      continue
    const style = win.getComputedStyle(el)
    const bg = parseRgb(style.backgroundColor)
    if (bg && bg[3] >= 0.9) {
      const lum = luminance(bg)
      if (lum > 0.8) {
        el.setAttribute(CARD_ATTR, '')
      }
      // 深色版（第四百三十轮）：Google 现在会按深色主题渲染这个页面，整块不透明深色底把毛玻璃挡住。
      // 带边框或带渐变底图的是卡片（「关于此广告主」两张折叠卡、底部隐私说明）；
      // 其余只是在铺页面底色（「举报 / 进一步自定义广告」那一整块），改透明
      else if (lum < 0.25) {
        const bordered = style.borderTopStyle !== 'none' && Number.parseFloat(style.borderTopWidth) > 0
        el.setAttribute(bordered || style.backgroundImage !== 'none' ? CARD_ATTR : SURFACE_ATTR, '')
      }
    }
    const color = parseRgb(style.color)
    if (color && luminance(color) > 0.2 && luminance(color) < 0.6)
      el.setAttribute(MUTED_ATTR, '')
  }
}

function themeCss(): string {
  const s = getComputedStyle(document.documentElement)
  const v = (name: string) => s.getPropertyValue(name).trim()
  const dark = document.documentElement.classList.contains('dark')
  return `
    /* 不设 color-scheme：内嵌页与外层配色方案不一致时浏览器会给它铺一层不透明底，毛玻璃就透不过来了 */
    html { background: transparent !important; scrollbar-color: ${v('--bwt-fill-3')} transparent; }
    body { background: transparent !important; }
    body, body *:not(a) { color: ${v('--bwt-text-1')} !important; }
    body [${MUTED_ATTR}]:not(a) { color: ${v('--bwt-text-2')} !important; }
    a, a * { color: ${v('--bwt-info-color')} !important; }
    /* 原生边框（深色版为 20% 白）统一换成全站发丝描边色 */
    body * { border-color: ${v('--bwt-border-color')} !important; }
    [${SURFACE_ATTR}] { background: transparent !important; }
    [${CARD_ATTR}] {
      background: ${v('--bwt-fill-1')} !important;
      /* 只留一圈内描边：卡片自带的 1px 边框改透明，否则与内描边叠成两圈 */
      border-color: transparent !important;
      box-shadow: inset 0 0 0 1px ${v('--bwt-border-color')} !important;
    }
    /* 卡片里再被标成卡片的层（折叠卡头部的状态层等）不再叠一层底色与描边 */
    [${CARD_ATTR}] [${CARD_ATTR}] {
      background: transparent !important;
      box-shadow: none !important;
    }
    /* 单色图标是黑色 SVG 图片（fonts.gstatic.com/s/i/…），深色主题下反色成浅色；彩色品牌图标不在此列 */
    img[src*="/s/i/short-term/release/"], img[src*="/s/i/googlematerialicons/"] {
      filter: ${dark ? 'invert(1)' : 'none'} !important;
    }
  `
}

const observed = new WeakSet<Document>()

/** 配色注入完成后才显示内嵌页的标记；未就绪时由 common.scss 保持透明，避免先闪一下原生的白 */
const READY_ATTR = 'data-bwt-frame-ready'

/** 往内嵌页注入配色；成功返回 true。文档还没出现（仍是空白页）时返回 false */
function themeFrame(frame: HTMLIFrameElement): boolean {
  let doc: Document | null = null
  try {
    doc = frame.contentDocument
  }
  catch {
    doc = null
  }
  // 跨域内嵌页管不到：直接放行显示，绝不让它一直隐身
  if (!doc) {
    frame.setAttribute(READY_ATTR, '')
    return true
  }
  if (!doc.body || !doc.head || doc.URL === 'about:blank')
    return false

  // 交还原生时内嵌页保持原样：不注入，已注入的样式与标记撤掉。
  // 就绪标记也不留 —— 隐身规则只在接管时生效（common.scss），收回接管时 onNativeHandbackChange 会重新注入并放行
  if (isNativeHandback()) {
    doc.getElementById(STYLE_ID)?.remove()
    for (const attr of [CARD_ATTR, MUTED_ATTR, SURFACE_ATTR])
      doc.querySelectorAll(`[${attr}]`).forEach(el => el.removeAttribute(attr))
    frame.removeAttribute(READY_ATTR)
    return true
  }

  markElements(doc, doc.body)
  let style = doc.getElementById(STYLE_ID) as HTMLStyleElement | null
  if (!style) {
    style = doc.createElement('style')
    style.id = STYLE_ID
    doc.head.appendChild(style)
  }
  style.textContent = themeCss()
  frame.setAttribute(READY_ATTR, '')

  // 后续变化在本次绘制前就打好标记（观察器回调在绘制前执行），不等定时器，否则白卡片 / 深色块会闪一下：
  // ① 新增节点（展开「关于此广告主」等）；
  // ② class / style 变化（第四百三十轮）：Google 先按浅色画出页面、之后才换成深色主题，只改类名不增删节点，
  //    原先只看新增节点，深色块一直没被标记，「举报」那一整块与隐私说明又变回不透明深色底。
  //    内嵌页很小（几百个节点），整页重新标记一次的开销可以忽略；已标记的元素会被跳过
  if (!observed.has(doc)) {
    observed.add(doc)
    const targetDoc = doc
    new MutationObserver(() => !isNativeHandback() && markElements(targetDoc, targetDoc.body))
      .observe(doc.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] })
  }
  return true
}

function popupFrames(): HTMLIFrameElement[] {
  return Array.from(document.querySelectorAll<HTMLIFrameElement>('ytd-popup-container iframe'))
}

/**
 * 不等整页加载完（load 事件）才注入：那时内容早已画出来，会先看到一屏白。
 * 每 30ms 看一次，文档一出现就注入；最多等 5 秒，到点仍未成功也放行显示。
 */
function themeWhenReady(frame: HTMLIFrameElement) {
  frame.removeAttribute(READY_ATTR)
  const started = Date.now()
  const tick = () => {
    if (themeFrame(frame))
      return
    if (Date.now() - started > 5000) {
      frame.setAttribute(READY_ATTR, '')
      return
    }
    window.setTimeout(tick, 30)
  }
  tick()
}

const hookedFrames = new WeakSet<HTMLIFrameElement>()

function hookFrame(frame: HTMLIFrameElement) {
  if (hookedFrames.has(frame))
    return
  hookedFrames.add(frame)
  frame.addEventListener('load', () => themeFrame(frame))
  // 同一个弹窗换成另一条广告时 YouTube 只改 src，要重新走一遍「隐藏 → 注入 → 显示」
  new MutationObserver(() => themeWhenReady(frame)).observe(frame, { attributes: true, attributeFilter: ['src'] })
  themeWhenReady(frame)
}

export function setupFrameTheming() {
  // 弹窗是 YouTube 懒创建的，只盯弹窗容器 ytd-popup-container 里新增的 iframe ——
  // 不盯整页：YouTube 的 DOM 一直在变，整页观察本身就是一份持续的开销
  const attach = () => {
    const container = document.querySelector('ytd-popup-container')
    if (!container)
      return false
    container.querySelectorAll('iframe').forEach(hookFrame)
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of Array.from(record.addedNodes)) {
          if (node instanceof HTMLIFrameElement)
            hookFrame(node)
          else if (node instanceof HTMLElement)
            node.querySelectorAll('iframe').forEach(hookFrame)
        }
      }
    }).observe(container, { childList: true, subtree: true })
    return true
  }
  if (!attach()) {
    const retry = window.setInterval(() => {
      if (attach())
        window.clearInterval(retry)
    }, 1000)
  }

  // 深浅切换后令牌值变了，已打开的内嵌页重新注入一遍（html 上的类经常变，只在深浅真的变了时才动）
  let lastDark = document.documentElement.classList.contains('dark')
  new MutationObserver(() => {
    const dark = document.documentElement.classList.contains('dark')
    if (dark === lastDark)
      return
    lastDark = dark
    popupFrames().forEach(themeFrame)
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

  // 交还原生 / 收回接管：撤掉或重新注入
  onNativeHandbackChange(() => popupFrames().forEach(themeFrame))
}
