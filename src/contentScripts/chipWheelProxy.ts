import { isNativeHandback } from '~/utils/main'

/**
 * 播放页侧栏推荐胶囊横向滚轮支持（当在胶囊滚动容器内上下滚动时，转换为横向平滑滚动）
 */
export function setupChipWheelProxy() {
  document.addEventListener('wheel', (e: WheelEvent) => {
    const target = e.target as HTMLElement | null
    if (!target || isNativeHandback())
      return
    const chipScrollContainer = target.closest<HTMLElement>(
      'ytd-watch-flexy #secondary yt-related-chip-cloud-renderer #scroll-container, '
      + 'ytd-watch-flexy #secondary chip-bar-view-model .ytChipBarViewModelChipBarScrollContainer, '
      + '#related yt-related-chip-cloud-renderer #scroll-container, '
      + '#related chip-bar-view-model .ytChipBarViewModelChipBarScrollContainer',
    )
    if (chipScrollContainer && e.deltaY !== 0 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      if (chipScrollContainer.scrollWidth > chipScrollContainer.clientWidth) {
        chipScrollContainer.scrollLeft += e.deltaY
        e.preventDefault()
      }
    }
  }, { capture: true, passive: false })
}
