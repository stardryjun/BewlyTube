import { brandIconSvg, parseSvgElement, TOP_BAR_LOGO_ICON, TOP_BAR_LOGO_ICON_CENTER } from '~/utils/brand'
import { expandTopBarMark, retractTopBarMark, setTopBarMarkRetracted } from '~/utils/brandMotion'

import {
  DEPARTURE_MASK_ID,
  ensureRestoreStyle,
  FLY_ID,
  MARK_BASE,
  markRestoreArrived,
  RESTORE_BUTTON_ID,
} from './restoreButton'

export interface ShellSwitchContext {
  getContainerEl: () => HTMLElement | null
  isShellPage: () => boolean
  designClass: string
  shellClass: string
  handbackClass: string
  showNativeHome: () => void
  restoreFavicon: () => void
  applyOriginalPagePreference: (useOriginal: boolean) => void
}

/**
 * 外壳切换动画进行中。
 *
 * 动画会把 `DESIGN_CLASS` 摘掉（原版页面需要在遮罩底下可见），但那段窗口里**并不代表**
 * 用户想要原版页面 —— 观察者与其它逻辑不能用 class 去推断"当前是不是接管中"。
 */
let shellSwitchInFlight = false

export function isShellSwitchInFlight() {
  return shellSwitchInFlight
}

/**
 * 顶栏图标的中心与缩放（相对飞行标记）。第五百轮起优先实测：切到原生时外壳还在，量真实的 `.top-bar__logo-icon`；
 * 外壳隐藏（切回接管前、非接管页离场）或顶栏被自动隐藏移出视口时量不到，用 utils/brand.ts 的后备值 ——
 * 它和 TopBar.vue 的 Logo 尺寸出自同一组常量。
 */
function logoTarget(getContainerEl: () => HTMLElement | null): { x: number, y: number, scale: number } {
  const icon = getContainerEl()?.shadowRoot?.querySelector<HTMLElement>('.top-bar__logo-icon')
  const r = icon?.getBoundingClientRect()
  if (r && r.width > 0 && r.top >= 0)
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, scale: r.width / MARK_BASE }
  return { ...TOP_BAR_LOGO_ICON_CENTER, scale: TOP_BAR_LOGO_ICON / MARK_BASE }
}

/**
 * 恢复按钮里图标的中心 —— 右下角。按钮在时直接量；不在时按它的样式推算：距右下各 20px、48px 见方，图标居中，
 * 所以中心距右下各 44px。必须用 `documentElement.clientWidth / clientHeight`（不含滚动条）：按钮的 `right: 20px`
 * 从滚动条内侧算起，原来用 `innerWidth` 时落点比按钮靠右一个滚动条宽（实测 15px，第五百轮修），落地时标记往左跳一下。
 */
function cornerPoint() {
  const mark = document.getElementById(RESTORE_BUTTON_ID)?.querySelector('.bewlytube-restore__mark')
  const r = mark?.getBoundingClientRect()
  if (r && r.width > 0)
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  const root = document.documentElement
  return { x: root.clientWidth - 44, y: root.clientHeight - 44 }
}

/** Radius of a circle centred on `point` that still covers the whole viewport. */
function coveringRadius(point: { x: number, y: number }) {
  return Math.hypot(
    Math.max(point.x, innerWidth - point.x),
    Math.max(point.y, innerHeight - point.y),
  )
}

function appRootEl(getContainerEl: () => HTMLElement | null) {
  return getContainerEl()?.shadowRoot?.querySelector<HTMLElement>('.bewlytube-app') ?? null
}

/**
 * 非首页上的「回到 BewlyTube」—— **只播离场的那一半**。
 *
 * ⚠️ 为什么不能直接复用 `playShellSwitch`：那套动画的本质是"用圆形遮罩把**新外壳**
 * 送进来"，而它要 `appRootEl()`（BewlyTube 的应用根）。非首页（/watch、频道页、
 * 举报记录……）上我们**根本没接管**，`appRootEl()` 返回 null，动画会被整个跳过 ——
 * 点下去就是一次硬跳转（仓库所有者第五十轮：「在举报记录页面右下角的 bewly 图标
 * 依然没有放大衔接动画」）。
 *
 * 这里补的是离场：图标按**同一套曲线**飞向左上角的 logo 位（`logoTarget()`），
 * 同时用一块**和应用底色同色**的遮罩从标记中心扩开。
 * 因为目标页（BewlyTube 首页）的底色就是这块颜色、logo 也正好落在那个位置，
 * 遮罩铺满的瞬间切页，读起来就是"外壳被标记带了进来"，而不是"闪一下换了个页面"。
 *
 * 背景色直接读**计算值**：亮暗两套令牌不同，而 `--bwt-homepage-bg` 是定义在
 * `:root` 上的（manifest 把 style.css 也注进了页面），这里读得到。
 */
export async function playDepartureSwitch(getContainerEl: () => HTMLElement | null) {
  const button = document.getElementById(RESTORE_BUTTON_ID)
  const mark = button?.querySelector('.bewlytube-restore__mark')
  const markRect = mark?.getBoundingClientRect()

  const from = markRect
    ? { x: markRect.left + markRect.width / 2, y: markRect.top + markRect.height / 2 }
    : cornerPoint()
  const target = logoTarget(getContainerEl)
  const to = { x: target.x, y: target.y }
  const mid = { x: from.x + (to.x - from.x) * 0.7, y: from.y + (to.y - from.y) * 0.7 }
  const half = MARK_BASE / 2
  const at = (p: { x: number, y: number }, scale: number) =>
    `translate(${p.x - half}px, ${p.y - half}px) scale(${scale})`

  ensureRestoreStyle()
  if (button)
    button.style.visibility = 'hidden'

  const backdrop = document.createElement('div')
  backdrop.id = DEPARTURE_MASK_ID
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bwt-homepage-bg').trim()
  backdrop.style.background = bg || 'hsl(240 31% 96%)'
  document.documentElement.appendChild(backdrop)

  const fly = document.createElement('div')
  fly.id = FLY_ID
  fly.appendChild(parseSvgElement(brandIconSvg()))
  document.documentElement.appendChild(fly)

  const radiusFrom = half
  const radiusTo = coveringRadius(to)
  const radiusMid = radiusFrom + (radiusTo - radiusFrom) * 0.7
  const timing = { duration: 620, easing: 'cubic-bezier(0.55, 0, 0.25, 1)', fill: 'forwards' as const }

  const markAnimation = fly.animate(
    [
      { transform: at(from, 1) },
      { transform: at(mid, 1 + (target.scale - 1) * 0.7), offset: 0.7 },
      { transform: at(to, target.scale) },
    ],
    timing,
  )
  const maskAnimation = backdrop.animate(
    [
      { clipPath: `circle(${radiusFrom}px at ${from.x}px ${from.y}px)` },
      { clipPath: `circle(${radiusMid}px at ${mid.x}px ${mid.y}px)`, offset: 0.7 },
      { clipPath: `circle(${radiusTo}px at ${to.x}px ${to.y}px)` },
    ],
    timing,
  )

  try {
    await Promise.all([markAnimation.finished, maskAnimation.finished])
  }
  catch {
    // 被更快的操作打断也要把页面送过去，不能卡在半路
  }
  // 遮罩已经铺满整个视口，此时切页看不出接缝
  location.href = 'https://www.youtube.com/'
}

/**
 * 拍快照前把 YouTube 元素自带的 `view-transition-name` 临时改成 none，返回还原函数（第四百五十九轮）。
 *
 * 原来用的是 useDark 的 `suppressForeignSnapshots()`：往页面加一条 `*:not(:root) { view-transition-name: none !important }`。
 * 实测首页（6221 个元素）上这条规则加上时整页样式重算 210ms、撤掉时 121ms —— 前者落在点击到截图之间，
 * 后者落在遮罩动画第一帧（`ready` 后立即还原），是「回去的时候有点卡」的主要来源。
 * 页面上真正带名字的元素实测只有 `#player-container`（`player-resize`）。
 * 改为逐个读计算值找出带名字的元素（实测 22～25ms，样式未算完时首次约 170ms），只给它们写内联 none，
 * 写入与还原各约 1ms。只扫 `body` 内：`<html>` 自己的 root 和挂在 `<html>` 上的飞行标记不在其中；
 * 与原规则一样不进影子树。原有内联值照原样写回。
 * 原规则对新旧两张快照都生效；逐个找只能看当下的状态，所以切换前、更新回调里换类后各扫一次。
 */
const SHELL_SWITCHING_CLASS = 'bwt-shell-switching'

function muteForeignSnapshotNames(): () => void {
  const muted: { el: HTMLElement, inline: string, priority: string }[] = []
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
    if (getComputedStyle(el).viewTransitionName === 'none')
      continue
    // YouTube 个别自定义元素的 `style` 被覆盖成了别的东西，没有 setProperty（实测），跳过
    if (typeof el.style?.setProperty !== 'function')
      continue
    muted.push({ el, inline: el.style.getPropertyValue('view-transition-name'), priority: el.style.getPropertyPriority('view-transition-name') })
    el.style.setProperty('view-transition-name', 'none', 'important')
  }
  let restored = false
  return () => {
    if (restored)
      return
    restored = true
    for (const { el, inline, priority } of muted) {
      if (inline)
        el.style.setProperty('view-transition-name', inline, priority)
      else
        el.style.removeProperty('view-transition-name')
    }
  }
}

function canViewTransition() {
  return typeof document.startViewTransition === 'function'
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * 用 View Transition 在原生页面与外壳接管之间整页切换（第四百五十五 / 四百五十六轮，说明见 `playShellSwitch`）。
 * 提交（`applyOriginalPagePreference`）放在更新回调里；调用方之后再提交一次，幂等。
 *
 * 裁的是「我们这一层」那一张：切回接管裁新画面（圆展开），切到原生裁旧画面（圆收回）。
 * 两张快照的层级与关掉默认交叉淡化用一段临时样式写死 —— `common.scss` 里那几条带
 * `:root:not(.bewlytube-original)`，切到原生后 `<html>` 挂上了 `bewlytube-original`，它们不再生效。
 */
async function switchShellThroughViewTransition(
  toOriginal: boolean,
  fly: HTMLElement,
  frames: () => { mark: Keyframe[], clip: Keyframe[] },
  timing: KeyframeAnimationOptions,
  ctx: Pick<ShellSwitchContext, 'getContainerEl' | 'applyOriginalPagePreference'>,
) {
  // YouTube 自己也给元素起 view-transition-name，不压掉会各拍一张、浮在我们的圆外面
  const restoreOld = muteForeignSnapshotNames()
  let restoreNew = () => {}
  const restoreForeign = () => {
    restoreOld()
    restoreNew()
  }
  fly.style.setProperty('view-transition-name', FLY_ID, 'important')
  /**
   * 顶栏的真 logo 在转换期间藏起来，由飞行标记代替它（第四百五十七轮）。
   * 切回接管：新画面里 logo 一直在原位，圆一扩到左上角它就先露出来，标记还在半路 —— 同时两个；
   * 切到原生：旧画面里 logo 留在原位，标记起飞后那里还剩一个。藏在拍快照之前，两张快照里都没有它。
   */
  /**
   * 顶栏字标与搜索浮层同一套「收进 / 滑出斜杠」（第五百零七轮，取代第 463～464 轮的「文字向左收进图标 / 从图标右侧展开」）：
   * 切到原生 —— 先让 bewly、tube 缩进斜杠、斜杠收成一条线（图标留着，由飞行标记接替），再拍快照、起飞；
   * 切回接管 —— 拍快照前把字标置为已收起，等标记落到图标位后斜杠先出现、文字再从两侧滑出。
   */
  const containerEl = ctx.getContainerEl()
  const mark = containerEl?.shadowRoot?.querySelector<HTMLElement>('.top-bar__logo-mark') ?? null
  if (toOriginal)
    await retractTopBarMark(mark, false)
  else
    setTopBarMarkRetracted(mark)
  const logo = containerEl?.shadowRoot?.querySelector<HTMLElement>('.top-bar__logo-icon') ?? null
  logo?.style.setProperty('visibility', 'hidden')
  const top = toOriginal ? 'old' : 'new'
  const bottom = toOriginal ? 'new' : 'old'
  const layering = document.createElement('style')
  layering.textContent = `
    ::view-transition-old(root), ::view-transition-new(root) { animation: none !important; mix-blend-mode: normal; }
    ::view-transition-${top}(root) { z-index: 2147483646; }
    ::view-transition-${bottom}(root) { z-index: 1; }
  `
  document.documentElement.appendChild(layering)
  const transition = document.startViewTransition(() => {
    // 标记落点就是恢复按钮的位置，按钮直接就位、不再播弹出动画
    if (toOriginal)
      markRestoreArrived()
    // 页面容器的布局过渡在切换期间关掉，接管样式一次到位（见 common.scss 同名类）
    document.documentElement.classList.add(SHELL_SWITCHING_CLASS)
    ctx.applyOriginalPagePreference(toOriginal)
    // 新画面也要扫一遍（第四百六十轮）：原生播放页的样式会给 `#below`（metadata）、`#secondary`（secondary-column，
    // 聊天框在里面）起名，接管状态下它们没有名字，切换前那一遍扫不到 —— 切到原生时它们各成一组、浮在遮罩上面
    restoreNew = muteForeignSnapshotNames()
  })
  // 裁剪动画在后台标签页会停住，伪元素树就一直盖着；兜底跳过（setTimeout 在后台照样触发）
  const guard = setTimeout(() => transition.skipTransition(), 2500)
  let markAnimation: Animation | undefined
  let maskAnimation: Animation | undefined
  try {
    await transition.ready
    restoreForeign()
    const { mark: markKeyframes, clip: clipKeyframes } = frames()
    markAnimation = fly.animate(markKeyframes, timing)
    maskAnimation = document.documentElement.animate(
      clipKeyframes,
      { ...timing, pseudoElement: `::view-transition-${top}(root)` },
    )
    await Promise.all([markAnimation.finished, maskAnimation.finished])
  }
  catch {
    // 转换被跳过或打断 —— 更新回调照样执行过，调用方还会再提交一次
  }
  finally {
    clearTimeout(guard)
    restoreForeign()
  }
  await transition.finished.catch(() => {})
  document.documentElement.classList.remove(SHELL_SWITCHING_CLASS)
  layering.remove()
  logo?.style.removeProperty('visibility')
  if (!toOriginal)
    void expandTopBarMark(mark)
  // `fill: 'forwards'` 防结尾闪，但伪元素树拆掉后这条动画不会自己回收：它挂在 `<html>` 上，
  // 下一次 View Transition（再切一次、或深浅切换）的同名快照会被它继续裁成结束时那个圆。
  // 实测（第四百五十六轮）：切到原生后再切回，旧画面一开始就是 `circle(16px)`。树已拆，这时撤掉不会闪
  markAnimation?.cancel()
  maskAnimation?.cancel()
}

/**
 * The shell switch, as one movement.
 *
 * The mark travels between the corner it lives in and the app's logo slot, and the incoming
 * shell is revealed by a circular mask whose **centre rides along with the mark** — same
 * keyframe offsets, same easing, so the two stay locked together frame by frame. Because the
 * mask is always centred on the mark, the mark is always inside the revealed area, which is
 * what makes it read as the logo *carrying* the new page in behind it rather than two
 * unrelated animations playing one after the other.
 *
 * A View Transition cannot express this: its snapshots are static, so the mark would freeze
 * the moment the transition started, and the mask could only begin after the flight ended.
 */
export async function playShellSwitch(toOriginal: boolean, ctx: ShellSwitchContext) {
  const root = appRootEl(ctx.getContainerEl)
  if (!root)
    return

  shellSwitchInFlight = true
  try {
    const button = document.getElementById(RESTORE_BUTTON_ID)
    const mark = button?.querySelector('.bewlytube-restore__mark')
    const markRect = mark?.getBoundingClientRect()

    const target = logoTarget(ctx.getContainerEl)
    const logoPoint = { x: target.x, y: target.y }
    const from = toOriginal
      ? logoPoint
      : markRect
        ? { x: markRect.left + markRect.width / 2, y: markRect.top + markRect.height / 2 }
        : cornerPoint()
    const to = toOriginal ? cornerPoint() : logoPoint
    const fromScale = toOriginal ? target.scale : 1
    const toScale = toOriginal ? 1 : target.scale

    // Midpoint keeps the flight on a straight line; only the pacing is eased.
    const mid = { x: from.x + (to.x - from.x) * 0.7, y: from.y + (to.y - from.y) * 0.7 }
    const midScale = fromScale + (toScale - fromScale) * 0.7
    const half = MARK_BASE / 2
    const at = (p: { x: number, y: number }, scale: number) =>
      `translate(${p.x - half}px, ${p.y - half}px) scale(${scale})`

    ensureRestoreStyle()
    // The real mark is replaced by the travelling one for the duration
    if (button)
      button.style.visibility = 'hidden'

    const fly = document.createElement('div')
    fly.id = FLY_ID
    fly.appendChild(parseSvgElement(brandIconSvg()))
    /**
     * 先把标记放在起点（第四百五十八轮）。它的样式是 `top: 0; left: 0`、位置全靠 transform，
     * 而 View Transition 那条路要等快照拍完（`transition.ready`，实测点击后约 0.3～0.4 秒）才开始飞，
     * 刷新后切回接管还要先挂载应用 —— 这段时间里它没有 transform，就停在视口左上角 (0, 0)，
     * 仓库所有者看到的「点击后左上角出现一个不该在那里的 bewly 图标」就是它（采样：点击后 88ms 标记中心在 (16, 16)）。
     */
    fly.style.transform = at(from, fromScale)
    document.documentElement.appendChild(fly)

    const markKeyframes = [
      { transform: at(from, fromScale) },
      { transform: at(mid, midScale), offset: 0.7 },
      { transform: at(to, toScale) },
    ]
    const timing = { duration: 620, easing: 'cubic-bezier(0.55, 0, 0.25, 1)', fill: 'forwards' as const }

    /**
     * 外壳页（首页 / 搜索 / 播放页…）切回接管：整页一起走圆形遮罩（第四百五十五轮）。
     *
     * 下面那条老路只裁**应用根**。外壳页的应用根是透明的，圆里只有顶栏和 Dock；
     * 页面本身的接管样式都挂在 `:not(.bewlytube-original)` 下，要等动画结束提交时才一次性换过去。
     * 仓库所有者报「原生页面刷新以后就没有遮罩了」：不刷新时设置面板还开着，它的底被圆一点点露出来，
     * 看得到遮罩；刷新后没有面板，圆里几乎什么都看不出。同一时段原生筛选胶囊和我们的筛选栏还叠在一起
     * （「搜索页的内容和胶囊挤在一起」）。
     *
     * 改成和深浅切换同一套 View Transition：旧画面（原生页面）、新画面（接管后的整页）各一张，
     * 新画面按原来的圆从恢复按钮展开、移向 logo；飞行标记单独命名，在伪元素树上面照常飞。
     */
    // 第四百五十六轮：切到原生方向同样处理（仓库所有者：「不管是下来还是上去的过程，都没有遮罩」）——
    // 那边裁的是收走的这一层（旧画面），圆从 logo 收回到右下角
    if (ctx.isShellPage() && canViewTransition()) {
      /**
       * 终点在新画面就绪后再量（第五百轮）：起飞前量的是旧画面 —— 在设置面板里拨开关时页面锁了滚动、滚动条藏着，
       * 切到原生后滚动条回来，恢复按钮比起飞前算的位置靠左一个滚动条宽（实测落在 1456、按钮在 1441）。
       * `transition.ready` 时更新回调已执行：切到原生时恢复按钮已创建，切回接管时顶栏已显示，两头都能直接量。
       */
      const frames = () => {
        const dest = toOriginal ? cornerPoint() : logoTarget(ctx.getContainerEl)
        const destScale = toOriginal ? 1 : (dest as ReturnType<typeof logoTarget>).scale
        const m = { x: from.x + (dest.x - from.x) * 0.7, y: from.y + (dest.y - from.y) * 0.7 }
        const radiusFrom = toOriginal ? coveringRadius(from) : half
        const radiusTo = toOriginal ? half : coveringRadius(dest)
        return {
          mark: [
            { transform: at(from, fromScale) },
            { transform: at(m, fromScale + (destScale - fromScale) * 0.7), offset: 0.7 },
            { transform: at(dest, destScale) },
          ],
          clip: [
            { clipPath: `circle(${radiusFrom}px at ${from.x}px ${from.y}px)` },
            { clipPath: `circle(${radiusFrom + (radiusTo - radiusFrom) * 0.7}px at ${m.x}px ${m.y}px)`, offset: 0.7 },
            { clipPath: `circle(${radiusTo}px at ${dest.x}px ${dest.y}px)` },
          ],
        }
      }
      await switchShellThroughViewTransition(toOriginal, fly, frames, timing, ctx)
      fly.remove()
      return
    }

    // The shell being revealed has to be visible (clipped) from the first frame; the shell
    // being covered stays visible underneath until the mask has swallowed it.
    if (toOriginal) {
      /**
       * ⚠️ **外壳接管页（播放页）在这里"只演动画、不交还"** —— 第一百零七轮改回来。
       *
       * 仓库所有人报：「**切换回原版没有遮罩动画了**」。那是我上一轮的错误决定 ——
       * 当时按「内容不变、只有壳换人画时不该用遮罩」（`docs/10 §9.60`）把它整个关掉了，
       * 但这个判断只对**举报记录页**成立（那一页换前换后内容一模一样）。
       * 播放页不一样：**它的壳是真的会动**（我们的顶栏 + Dock 一起缩走），
       * 所以圆是有东西可裁的，动画读起来就是"我们这一层被收走"。
       *
       * 为什么不能照首页那样**先交还**：摘掉 `SHELL_CLASS` 会让 YouTube 的顶栏**当帧**回来，
       * 而那 620ms 里我们的顶栏还在缩 —— 两条顶栏叠着（第五十九轮修过的老问题）。
       * 照首页那样给我们的顶栏加 `HANDBACK_CLASS` 让它让位也不行：
       * 这一页"我们的东西"就只有顶栏和 Dock，两个都让位就等于**演了个空**。
       *
       * 所以：动画期间不动类，圆外是 YouTube 的内容（它的顶栏这时还藏着）；
       * 动画结束后由 `applyOriginalPagePreference` 统一交还。
       * 唯一的小瑕疵是交还那一瞬间 YouTube 的顶栏"跳"出来 —— 和页面刚加载完一样，可接受。
       */
      if (!ctx.isShellPage()) {
        // Hand the page back *underneath* first, so the shrinking hole shows the real page.
        document.documentElement.classList.remove(ctx.designClass)
        document.documentElement.classList.remove(ctx.shellClass)
        ctx.showNativeHome()
        ctx.restoreFavicon()
        /**
         * ⚠️ **交还的这一刻，我们的顶栏立刻让位**（第五十九轮）。
         *
         * 上面刚把 `DESIGN_CLASS` 摘掉，YouTube 的顶栏（56px）当帧就回来了；
         * 而我们自己的顶栏（64px）要等 620ms 动画走完、容器被 `display: none`
         * 才消失 —— 中间那 620ms 里**两条顶栏是叠着的**。
         *
         * 首页之所以看着没这个问题，是因为 `showNativeHome()` 会让 YouTube 重渲染、
         * 补一次导航事件，`syncTakeoverState` 于是提前把容器提交隐藏了（实测约 450–500ms）。
         * 那是**副作用**，不该靠它。举报记录页没有那次导航事件，叠影就持续满整个动画
         * —— 仓库所有者报的「动画回原网页还是有显示 bug」。
         *
         * 现在改成一条**显式规则**：整页接管的页面走这条路，顶栏在交还的当帧就让位。
         * （外壳页走上面那条分支，见它自己的说明。）
         */
        root.classList.add(ctx.handbackClass)
      }
    }
    else {
      const containerEl = ctx.getContainerEl()
      if (containerEl) {
        // 这一句是「切回 BewlyTube 时原版页面的视频区一片空白」的根因。
        // `hideNativeHome()` 是给 `ytd-browse` / `ytd-rich-grid-renderer` 设**内联**
        // `display:none`，而 `showNativeHome()` 只在 `toOriginal` 分支里调过。
        // 于是切回时：原生页面的顶栏、侧栏（YouTube 自己渲染的，不受影响）还在，
        // 只有视频流被那两条内联样式藏着 —— 遮罩展开的过程中就露出一个没有视频的页面。
        // 原始页面必须在遮罩盖住它之前完整渲染出来，动画结束后再由
        // `applyOriginalPagePreference` 重新隐藏。
        ctx.showNativeHome()

        /**
         * ⚠️ **回到 BewlyTube 时，外壳接管的页面要把 `SHELL_CLASS` 当帧挂回去**（第一百零七轮）。
         *
         * 圆扩开的这 620ms 里我们的顶栏和 Dock 已经在了；要是 YouTube 的顶栏**也**还在
         * （`SHELL_CLASS` 没挂 → 它的 masthead 没被藏），两个顶栏就叠着演完整场 ——
         * 正是第五十九轮修过的那个毛病，只是方向反过来。
         * 挂上去 = 让 YouTube 的壳当帧让位，圆外露出的是**它的内容**，不是它的壳。
         */
        if (ctx.isShellPage())
          document.documentElement.classList.add(ctx.shellClass)

        /**
         * ⚠️ **先把裁剪的初值写死，再让界面现身**（第九十四轮）。
         *
         * 仓库所有人：「为什么回到 bewly 以后会闪一下？」
         *
         * 按时间采样抓到的：点下去之后，`宿主 display` 从 `none` 变成 `block` 的那一刻，
         * `clipPath` 还是 `none` —— 裁剪动画是**之后**才创建的。
         * 中间那几帧，整个界面**全屏无裁剪地露了一下**，然后裁剪才扣上来 —— 就是那一下闪。
         *
         * 所以顺序必须反过来：先给它一个"缩到最小"的裁剪，再显示。
         * 动画随后接管（第一帧就是同一个值，接得上，不会跳）。
         */
        root.style.clipPath = `circle(${half}px at ${from.x}px ${from.y}px)`
        containerEl.style.display = ''
      }
    }

    const radiusFrom = toOriginal ? coveringRadius(from) : half
    const radiusTo = toOriginal ? half : coveringRadius(to)
    const radiusMid = radiusFrom + (radiusTo - radiusFrom) * 0.7

    const markAnimation = fly.animate(markKeyframes, timing)

    const maskAnimation = root.animate(
      [
        { clipPath: `circle(${radiusFrom}px at ${from.x}px ${from.y}px)` },
        { clipPath: `circle(${radiusMid}px at ${mid.x}px ${mid.y}px)`, offset: 0.7 },
        { clipPath: `circle(${radiusTo}px at ${to.x}px ${to.y}px)` },
      ],
      timing,
    )

    try {
      await Promise.all([markAnimation.finished, maskAnimation.finished])
    }
    catch {
      // Cancelled by a newer switch or a teardown — the caller still commits the setting
    }

    fly.remove()
    markAnimation.cancel()
    maskAnimation.cancel()
    // Hand the clip back to CSS: leaving an inline clip-path on the app root would hide the
    // whole UI the next time it is shown.
    root.style.clipPath = ''
    root.classList.remove(ctx.handbackClass)

    // The mark has just landed exactly where the restore button's own mark sits, so the
    // button should appear in place rather than popping in from scratch
    if (toOriginal)
      markRestoreArrived()
  }
  finally {
    // 中途被打断（又拨了一次、或页面被拆掉）也要摘掉，否则顶栏会一直藏着
    appRootEl(ctx.getContainerEl)?.classList.remove(ctx.handbackClass)
    shellSwitchInFlight = false
  }
}
