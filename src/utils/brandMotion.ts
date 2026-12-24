/**
 * 品牌标志的「收进 / 滑出斜杠」动画（第五百零七轮）。搜索浮层（SearchBar.vue）与切换原生（contentScripts/index.ts）共用。
 * 标志结构见 utils/brand.ts 的 `brandTopBarLogoSvg()` / `brandSearchHeroSvg()`。
 *
 * 两条在原型里踩过的坑（第 504 轮）：
 * - 打断时要从当前位置接着走：先读计算值、再取消旧动画（`getComputedStyle` 是实时对象，取消后再读就变了）；
 * - 带延迟的动画用 `fill: 'both'`：否则延迟期间显示的是终点样式，元素先跳到终点再跳回来（「抽搐」）。
 * 系统开了「减少动态效果」时时长与延迟都为 0，直接到终点。
 */
import { TOP_BAR_MARK_HIDE } from './brand'

/** 出现 / 展开：先快后慢（与版心、Dock 位移同一条） */
export const EASE_OUT = 'cubic-bezier(0.22, 0.61, 0.36, 1)'
/** 收起：先慢后快 */
export const EASE_IN = 'cubic-bezier(0.4, 0, 0.7, 0.2)'

const running = new WeakMap<Element, Animation>()

export function reducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

function timing(duration: number, delay = 0, easing = EASE_OUT): KeyframeAnimationOptions {
  const k = reducedMotion() ? 0 : 1
  return { duration: duration * k, delay: delay * k, easing, fill: 'both' }
}

/** 把元素从当前状态动画到 `to`（transform / opacity），途中被打断时从半路接着走 */
export function animateFromCurrent(el: Element | null | undefined, to: Keyframe, duration: number, delay = 0, easing = EASE_OUT): Animation | null {
  if (!el)
    return null
  const cs = getComputedStyle(el)
  const from: Keyframe = {}
  if ('transform' in to)
    from.transform = cs.transform === 'none' ? 'none' : cs.transform
  if ('opacity' in to)
    from.opacity = cs.opacity
  running.get(el)?.cancel()
  const a = (el as HTMLElement).animate([from, to], timing(duration, delay, easing))
  running.set(el, a)
  return a
}

/** 等一组动画结束（被取消也算结束） */
async function settled(anims: (Animation | null)[]): Promise<void> {
  await Promise.all(anims.map(a => a?.finished.catch(() => {})))
}

function markParts(root: ParentNode | null | undefined) {
  return {
    icon: root?.querySelector('.bwt-mark-icon-slide') ?? null,
    bewly: root?.querySelector('.bwt-mark-bewly') ?? null,
    tube: root?.querySelector('.bwt-mark-tube') ?? null,
    slash: root?.querySelector('.bwt-mark-slash') ?? null,
  }
}

/**
 * 顶栏 Logo 收进斜杠：bewly（`withIcon` 时连同图标）向右、tube 向左缩进斜杠（260ms），随后斜杠以自身中心收成一条线并淡出（180ms，延迟 200ms）。
 * 搜索浮层打开时连同图标一起收；切到原生时图标留着（它要飞到右下角）。
 */
export function retractTopBarMark(root: ParentNode | null | undefined, withIcon: boolean, delay = 0): Promise<void> {
  const p = markParts(root)
  const left = `translateX(${TOP_BAR_MARK_HIDE.left}px)`
  return settled([
    withIcon ? animateFromCurrent(p.icon, { transform: left }, 260, delay, EASE_IN) : null,
    animateFromCurrent(p.bewly, { transform: left }, 260, delay, EASE_IN),
    animateFromCurrent(p.tube, { transform: `translateX(${TOP_BAR_MARK_HIDE.right}px)` }, 260, delay, EASE_IN),
    animateFromCurrent(p.slash, { transform: 'scaleY(0)', opacity: 0 }, 180, delay + 200, EASE_IN),
  ])
}

/** 顶栏 Logo 从斜杠里滑出：斜杠先出现（160ms），再过 140ms 文字从两侧滑出（380ms） */
export function expandTopBarMark(root: ParentNode | null | undefined, delay = 0): Promise<void> {
  const p = markParts(root)
  const home = { transform: 'translateX(0px)' }
  return settled([
    animateFromCurrent(p.slash, { transform: 'scaleY(1)', opacity: 1 }, 160, delay),
    animateFromCurrent(p.icon, home, 380, delay + 140),
    animateFromCurrent(p.bewly, home, 380, delay + 140),
    animateFromCurrent(p.tube, home, 380, delay + 140),
  ])
}

/** 立即把顶栏 Logo 置于「文字已收进斜杠」的状态（切回接管拍快照前用：图标由飞行标记代替，文字等落地后再滑出） */
export function setTopBarMarkRetracted(root: ParentNode | null | undefined): void {
  const p = markParts(root)
  const set = (el: Element | null, kf: Keyframe) => {
    if (!el)
      return
    running.get(el)?.cancel()
    const a = (el as HTMLElement).animate([kf, kf], { duration: 0, fill: 'both' })
    running.set(el, a)
  }
  set(p.bewly, { transform: `translateX(${TOP_BAR_MARK_HIDE.left}px)` })
  set(p.tube, { transform: `translateX(${TOP_BAR_MARK_HIDE.right}px)` })
  set(p.slash, { transform: 'scaleY(0)', opacity: 0 })
}
