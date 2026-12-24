import { isNativeHandback } from '~/utils/main'

const lastToggleClickTimes = new WeakMap<Element, number>()

/**
 * 视频封面右上角浮动按钮交互轻量同步：
 * 1. 稍后观看（按钮 1）：双向同步图标与 aria-label 真实意图，完全交由美化后的原生毛玻璃通知呈现真实状态；
 * 2. 添加到待播列表（按钮 2）：按钮常驻不消失，再次点击支持从待播列表中移除，状态双向同步；
 * 3. 拦截 30ms 硬件物理抖动。
 */
export function setupThumbnailToggleSync() {
  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null
    const btn = target?.closest?.(
      'ytd-thumbnail-overlay-toggle-button-renderer button, .thumbnailHoverOverlayToggleActionsViewModel button, .ytThumbnailOverlayToggleActionsViewModelHost button, yt-thumbnail-overlay-toggle-button-view-model button',
    ) as HTMLElement | null
    // 交还原生时不接管原生按钮（第四百五十一轮）
    if (!btn || isNativeHandback())
      return

    const now = Date.now()
    const lastTime = lastToggleClickTimes.get(btn) || 0
    if (now - lastTime < 30) {
      e.stopImmediatePropagation()
      e.preventDefault()
      return
    }
    lastToggleClickTimes.set(btn, now)

    const aria = (btn.getAttribute('aria-label') || btn.getAttribute('title') || '').toLowerCase()
    const isQueueBtn = aria.includes('队列') || aria.includes('待播') || aria.includes('queue')

    if (isQueueBtn) {
      const isAlreadyQueued = aria.includes('移除') || aria.includes('remove') || btn.classList.contains('bwt-queued')

      if (!isAlreadyQueued) {
        btn.classList.add('bwt-queued')
        btn.setAttribute('aria-label', '从待播列表中移除')
        btn.setAttribute('title', '从待播列表中移除')
        const iconPath = btn.querySelector('path')
        if (iconPath) {
          iconPath.setAttribute('d', 'M5 13h14v-2H5v2zm-2 4h14v-2H3v2zM3 7h14V5H3v2z')
        }
      }
      else {
        btn.classList.remove('bwt-queued')
        btn.setAttribute('aria-label', '添加到待播列表')
        btn.setAttribute('title', '添加到待播列表')
        const iconPath = btn.querySelector('path')
        if (iconPath) {
          iconPath.setAttribute('d', 'M21 16h-2v-2h-2v2h-2v2h2v2h2v-2h2v-2zm-7-4H3v2h11v-2zm0-4H3v2h11V8zm-4-4H3v2h7V4z')
        }
      }

      try {
        btn.animate([
          { transform: 'scale(0.85)' },
          { transform: 'scale(1.06)', offset: 0.6 },
          { transform: 'scale(1)' },
        ], {
          duration: 220,
          easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        })
      }
      catch {}
    }
    else {
      // 稍后观看按钮：双向同步图标状态，完全放行原生毛玻璃通知
      const isAlreadyAdded = aria.includes('已添加') || aria.includes('移除') || aria.includes('remove') || aria.includes('added') || btn.classList.contains('bwt-saved-wl')

      if (!isAlreadyAdded) {
        btn.classList.add('bwt-saved-wl')
        btn.setAttribute('aria-label', '从“稍后观看”中移除')
        btn.setAttribute('title', '从“稍后观看”中移除')
        const iconPath = btn.querySelector('path')
        if (iconPath) {
          iconPath.setAttribute('d', 'M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2z')
        }
      }
      else {
        btn.classList.remove('bwt-saved-wl')
        btn.setAttribute('aria-label', '稍后观看')
        btn.setAttribute('title', '稍后观看')
        const iconPath = btn.querySelector('path')
        if (iconPath) {
          iconPath.setAttribute('d', 'M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2zm4.2 14.2L11 13V7h1.5v5.2l4.5 2.7-.8 1.3z')
        }
      }

      try {
        btn.animate([
          { transform: 'scale(0.82)' },
          { transform: 'scale(1.06)', offset: 0.6 },
          { transform: 'scale(1)' },
        ], {
          duration: 220,
          easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        })
      }
      catch {}
    }
  }, { capture: true })
}
