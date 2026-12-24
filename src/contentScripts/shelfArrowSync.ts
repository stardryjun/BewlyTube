import { isNativeHandback } from '~/utils/main'

/**
 * 货架左右翻页按钮中心线动态像素级对齐同步器（保留优质居中机制）：
 * 动态读取每个横向货架内第一个有效项封面的真实物理几何中心，
 * 将其垂直偏移精确注入 CSS 变量 `--bwt-shelf-arrow-top`，
 * 彻底终结不同类型货架（4列常规横视频、5列Shorts、合集播放列表、主页富文本货架）
 * 因封面高宽比不同导致的翻页按钮偏上偏下（消灭 Shorts 58px 的垂直错位）。
 */
function setupShelfArrowPositionSync() {
  const boundScrollers = new WeakSet<HTMLElement>()
  const THUMB_SELECTOR = 'yt-thumbnail-view-model, ytd-thumbnail, ytd-playlist-thumbnail, yt-collection-thumbnail-view-model, .shortsLockupViewModelHostThumbnailParentContainer, .ytThumbnailViewModelHost'

  // 只在值真的变化时写：每次写属性 / 样式都会让带 :has() 的规则重新匹配，
  // 下一次读几何时浏览器就得整页重算样式（第三百五十八轮实测单次约 175ms）
  const setFlag = (el: HTMLElement, name: string, on: boolean) => {
    if (el.hasAttribute(name) !== on)
      el.toggleAttribute(name, on)
  }

  const readEdges = (scroller: HTMLElement) => {
    const { scrollLeft, clientWidth, scrollWidth } = scroller
    if (clientWidth === 0)
      return null
    if (scrollWidth <= clientWidth + 2)
      return { start: true, end: true }
    return { start: scrollLeft <= 2, end: scrollLeft + clientWidth >= scrollWidth - 2 }
  }

  const syncShelfEdgeAttrs = (shelf: HTMLElement, scroller: HTMLElement) => {
    if (isNativeHandback())
      return
    const edges = readEdges(scroller)
    if (!edges)
      return
    setFlag(shelf, 'at-start', edges.start)
    setFlag(shelf, 'at-end', edges.end)
  }

  const syncShelves = () => {
    // 交还原生时不在原生货架上写属性 / 变量（第四百五十一轮）
    if (isNativeHandback())
      return
    const shelves = Array.from(document.querySelectorAll<HTMLElement>('yt-horizontal-list-renderer'))

    // 先集中读取全部几何，再集中写入，避免读写交替造成的反复强制布局
    const plans = shelves.map((shelf) => {
      const scroller = shelf.querySelector<HTMLElement>('#scroll-container')
      const edges = scroller ? readEdges(scroller) : null
      let topOffset = 0
      const thumb = shelf.querySelector<HTMLElement>(THUMB_SELECTOR)
      if (thumb) {
        const shelfRect = shelf.getBoundingClientRect()
        const thumbRect = thumb.getBoundingClientRect()
        if (shelfRect.height > 0 && thumbRect.height > 0)
          topOffset = Math.round(thumbRect.top + thumbRect.height / 2 - shelfRect.top)
      }
      return { shelf, scroller, edges, topOffset }
    })

    for (const { shelf, scroller, edges, topOffset } of plans) {
      if (edges) {
        setFlag(shelf, 'at-start', edges.start)
        setFlag(shelf, 'at-end', edges.end)
      }
      if (scroller && !boundScrollers.has(scroller)) {
        boundScrollers.add(scroller)
        scroller.addEventListener('scroll', () => {
          syncShelfEdgeAttrs(shelf, scroller)
        }, { passive: true })
      }
      const value = `${topOffset}px`
      if (topOffset > 0 && shelf.style.getPropertyValue('--bwt-shelf-arrow-top') !== value)
        shelf.style.setProperty('--bwt-shelf-arrow-top', value)
    }
  }

  // 页面纵向滚动不改变货架内的横向位置与封面相对高度，所以不监听 window scroll；
  // DOM 变化在滚动加载时非常频繁，合并到停顿 200ms 后再同步一次
  let timer: ReturnType<typeof setTimeout> | null = null
  const requestSync = () => {
    if (timer !== null)
      clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      syncShelves()
    }, 200)
  }

  window.addEventListener('resize', requestSync, { passive: true })

  const observer = new MutationObserver(() => {
    requestSync()
  })
  observer.observe(document.body || document.documentElement, {
    childList: true,
    subtree: true,
  })

  setTimeout(syncShelves, 150)
  setTimeout(syncShelves, 600)
  setTimeout(syncShelves, 1500)
}

export function setupShelfArrowSync() {
  /**
   * 频道内横向货架左右按钮点击接管：
   * 严格以视频为基础单位跳动（常规 4 列横版视频整整跳 4 个，Shorts 5 列短视频整整跳 5 个），
   * 杜绝原生多滚/少滚露出半个视频的缺陷。
   */
  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null
    const arrowBtn = target?.closest?.('#left-arrow button, #right-arrow button, #left-arrow, #right-arrow')
    if (!arrowBtn || isNativeHandback())
      return

    const listRenderer = arrowBtn.closest('yt-horizontal-list-renderer')
    const scrollContainer = listRenderer?.querySelector<HTMLElement>('#scroll-container')
    const itemsContainer = listRenderer?.querySelector<HTMLElement>('#items')
    if (!listRenderer || !scrollContainer || !itemsContainer)
      return

    const items = Array.from(itemsContainer.children) as HTMLElement[]
    if (items.length === 0)
      return

    const isLeft = arrowBtn.id === 'left-arrow' || arrowBtn.closest('#left-arrow') !== null

    // 每页张数按可见宽度算（视频 4、Shorts 5、帖子 3 …），原先写死「Shorts 5、其余 4」，帖子货架一次多跳一张（第三百六十九轮）。
    // #scroll-container 左右各有 12px 缓冲内边距（channelPage.scss），可见内容宽 = clientWidth - 24
    const itemWidth = items[0].offsetWidth
    const gap = 16
    const itemsPerView = Math.max(1, Math.round((scrollContainer.clientWidth - 24 + gap) / (itemWidth + gap)))
    const step = (itemWidth + gap) * itemsPerView

    e.preventDefault()
    e.stopPropagation()
    e.stopImmediatePropagation()

    const currentScroll = scrollContainer.scrollLeft
    const targetScroll = isLeft
      ? Math.max(0, currentScroll - step)
      : currentScroll + step

    scrollContainer.scrollTo({
      left: targetScroll,
      behavior: 'smooth',
    })
  }, { capture: true })

  /**
   * 横向货架里的元素获得焦点时（点「⋮」、分享等按钮），YouTube 横向列表会按原生卡片尺寸把该项「滚入视野」，
   * 与外壳改过的卡片宽度和 scroll-snap 互相拉扯，货架左右抽搐（第三百六十九轮实测滚动位置 1304 → 1739 → 833 → … → 459）。
   * 在捕获阶段截住列表内部的 focusin、不让它传到列表；焦点本身与按钮行为不受影响（实测截住后只剩吸附的一次微调）。
   */
  document.addEventListener('focusin', (e) => {
    const target = e.target as Element | null
    if (target?.closest?.('yt-horizontal-list-renderer #items') && !isNativeHandback())
      e.stopPropagation()
  }, { capture: true })

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupShelfArrowPositionSync)
  }
  else {
    setupShelfArrowPositionSync()
  }
}
