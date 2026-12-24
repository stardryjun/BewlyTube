/**
 * 视频比例变化后重算播放页侧栏宽度（第四百三十六轮）。运行在主世界：要调 ytd-watch-flexy 的原生方法。
 *
 * 原生对竖版 / 方形视频（videoHeightToWidthRatio_ ≥ 1）会收窄主栏、加宽侧栏（实测 1500 宽窗口：侧栏 404 → 514.5），
 * 但侧栏宽度只在 onWindowResized_ 里重算；比例变化的回调 videoHeightToWidthRatioChanged_ 只有开了
 * sideRailDismissiblePanels 特性才顺带调 updateSidebarWidth()。先放 16:9 广告、再切到方形视频，或在播放列表里
 * 从 16:9 切到方形时，侧栏停在旧宽度，直到用户缩放窗口（仓库所有者第四百三十六轮截图：原生侧栏约占 34%，外壳下约 26%）。
 *
 * 这里在比例变化时用当前窗口尺寸调一次原生 onWindowResized_(windowSize_, true)（第二个参数 true 跳过「正在缩放」过渡），
 * 与窗口缩放时原生做的事完全相同。不发请求、不改原生数据。
 */
import { isNativeHandback } from '~/utils/main'

let lastRatio: number | undefined

function syncSidebar(flexy: Element) {
  const pc = (flexy as any).polymerController ?? flexy
  const ratio = pc?.videoHeightToWidthRatio_
  if (typeof ratio !== 'number' || ratio === lastRatio)
    return
  const first = lastRatio === undefined
  lastRatio = ratio
  // 首次只记录：页面加载时原生自己会按窗口尺寸算一遍
  if (first || isNativeHandback() || !pc.windowSize_ || typeof pc.onWindowResized_ !== 'function')
    return
  pc.onWindowResized_(pc.windowSize_, true)
}

export function setupWatchSidebarWidth() {
  let observed: Element | null = null
  // 比例变化时原生会写 --ytd-watch-flexy-height-ratio 并切换 is-vertical-video_，两者都会改 ytd-watch-flexy 的属性
  const attrObserver = new MutationObserver(() => observed && syncSidebar(observed))

  const attach = () => {
    const flexy = document.querySelector('ytd-watch-flexy')
    if (flexy === observed)
      return
    attrObserver.disconnect()
    observed = flexy
    lastRatio = undefined
    if (flexy) {
      attrObserver.observe(flexy, { attributes: true, attributeFilter: ['style', 'is-vertical-video_'] })
      syncSidebar(flexy)
    }
  }

  let queued = false
  new MutationObserver(() => {
    if (queued)
      return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      attach()
    })
  }).observe(document.documentElement, { childList: true, subtree: true })
  attach()
}
