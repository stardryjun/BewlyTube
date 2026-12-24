import { BEWLYTUBE_MOUNTED, YOUTUBE_NAVIGATE_FINISH } from '~/constants/globalEvents'

const STYLE_ID = 'bwt-dropdown-style-fix'

let pointerdownBound = false

function detachPointerdownGuard() {
  if (!pointerdownBound)
    return
  document.removeEventListener('pointerdown', ensureDropdownStyleFix, { capture: true })
  pointerdownBound = false
}

/**
 * 确保全站下拉菜单与选择器选项内的图标完整显示、杜绝 Chromium 静态 CSS 缓存导致的左侧裁切：
 * 动态向 document.head 挂载针对内部图标包装层的 margin 归零高特异性规则。
 */
function ensureDropdownStyleFix() {
  if (document.getElementById(STYLE_ID)) {
    detachPointerdownGuard()
    return
  }
  const target = document.head || document.documentElement
  if (!target)
    return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
    html.bewlytube-shell:not(.bewlytube-original) ytd-menu-popup-renderer tp-yt-paper-item span.yt-icon-shape,
    html.bewlytube-shell:not(.bewlytube-original) ytd-menu-popup-renderer tp-yt-paper-item span.ytIconWrapperHost,
    html.bewlytube-shell:not(.bewlytube-original) ytd-menu-popup-renderer tp-yt-paper-item .ytSpecIconShapeHost,
    html.bewlytube-shell:not(.bewlytube-original) ytd-menu-popup-renderer tp-yt-paper-item span.yt-icon-shape *,
    html.bewlytube-shell:not(.bewlytube-original) ytd-menu-popup-renderer yt-list-item-view-model span.yt-icon-shape,
    html.bewlytube-shell:not(.bewlytube-original) ytd-menu-popup-renderer yt-list-item-view-model span.ytIconWrapperHost,
    html.bewlytube-shell:not(.bewlytube-original) ytd-menu-popup-renderer yt-list-item-view-model .ytSpecIconShapeHost,
    html.bewlytube-shell:not(.bewlytube-original) ytd-menu-popup-renderer yt-list-item-view-model span.yt-icon-shape *,
    html.bewlytube-shell:not(.bewlytube-original) tp-yt-paper-listbox tp-yt-paper-item span.yt-icon-shape,
    html.bewlytube-shell:not(.bewlytube-original) tp-yt-paper-listbox tp-yt-paper-item span.ytIconWrapperHost,
    html.bewlytube-shell:not(.bewlytube-original) tp-yt-paper-listbox tp-yt-paper-item .ytSpecIconShapeHost,
    html.bewlytube-shell:not(.bewlytube-original) tp-yt-paper-listbox tp-yt-paper-item span.yt-icon-shape * {
      margin: 0 !important;
      margin-left: 0 !important;
      margin-right: 0 !important;
      padding: 0 !important;
      position: static !important;
      transform: none !important;
      left: auto !important;
      top: auto !important;
    }

    /* 彻底消灭冗长副标题解释，全站下选框 1:1 对齐 Select.vue 32px 药丸胶囊 */
    html.bewlytube-shell:not(.bewlytube-original) yt-sort-filter-sub-menu-renderer #subtitle,
    html.bewlytube-shell:not(.bewlytube-original) ytd-sort-filter-sub-menu-renderer #subtitle,
    html.bewlytube-shell:not(.bewlytube-original) yt-dropdown-menu #subtitle,
    html.bewlytube-shell:not(.bewlytube-original) tp-yt-paper-listbox [secondary] {
      display: none !important;
    }
    html.bewlytube-shell:not(.bewlytube-original) yt-sort-filter-sub-menu-renderer tp-yt-paper-listbox,
    html.bewlytube-shell:not(.bewlytube-original) ytd-sort-filter-sub-menu-renderer tp-yt-paper-listbox,
    html.bewlytube-shell:not(.bewlytube-original) yt-dropdown-menu tp-yt-paper-listbox {
      min-width: 110px !important;
      max-width: 156px !important;
      width: auto !important;
      height: auto !important;
      border-radius: 18px !important;
      padding: 6px !important;
    }
    html.bewlytube-shell:not(.bewlytube-original) yt-sort-filter-sub-menu-renderer tp-yt-paper-item,
    html.bewlytube-shell:not(.bewlytube-original) ytd-sort-filter-sub-menu-renderer tp-yt-paper-item,
    html.bewlytube-shell:not(.bewlytube-original) yt-dropdown-menu tp-yt-paper-item {
      min-height: 32px !important;
      height: 32px !important;
      max-height: 32px !important;
      padding: 0 16px 0 20px !important;
      margin: 2px 0 !important;
      border-radius: 9999px !important;
    }
  `
  target.appendChild(style)
  if (target === document.head)
    detachPointerdownGuard()
}

export function setupDropdownStyleFix() {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureDropdownStyleFix)
  }
  else {
    ensureDropdownStyleFix()
  }
  window.addEventListener(YOUTUBE_NAVIGATE_FINISH, ensureDropdownStyleFix)
  window.addEventListener(BEWLYTUBE_MOUNTED, ensureDropdownStyleFix)
  // 若初始时 document.head 尚未就绪，临时挂载 pointerdown 兜底，注入 head 后自动摘除
  if (!document.getElementById(STYLE_ID) || !document.head) {
    document.addEventListener('pointerdown', ensureDropdownStyleFix, { capture: true, passive: true })
    pointerdownBound = true
  }
}
