/**
 * 评论区「排序方式」触发器显示当前排序（第四百二十七轮，仓库所有者：评论排序还残留以前的下选框，改为现在的毛玻璃样式）。
 *
 * 站内现行下拉框（`components/Select.vue`）的触发器是「前缀 + 当前值 + 尖头」。原生评论排序触发器只有图标和
 * 「排序方式」几个字，当前值只在下拉列表里（`tp-yt-paper-listbox > a.iron-selected`，列表平时就在 DOM 里，不用点开）。
 * 这里把当前值写到触发器的 `data-bwt-sort-value`，由样式（watchPage.scss「评论排序下拉」）用 `attr()` 显示。
 * 只读文字、不发请求、不改原生行为。
 */
import { isNativeHandback, onNativeHandbackChange } from '~/utils/main'

const VALUE_ATTR = 'data-bwt-sort-value'

function syncSortLabels() {
  // 交还原生时不在原生节点上留任何标记，已写的撤掉
  if (isNativeHandback()) {
    document.querySelectorAll(`[${VALUE_ATTR}]`).forEach(el => el.removeAttribute(VALUE_ATTR))
    return
  }
  for (const menu of Array.from(document.querySelectorAll('ytd-comments yt-dropdown-menu, ytd-shorts #anchored-panel yt-dropdown-menu'))) {
    const trigger = menu.querySelector('#label.dropdown-trigger')
    const value = menu.querySelector('tp-yt-paper-listbox > a.iron-selected .item, tp-yt-paper-listbox tp-yt-paper-item.iron-selected .item')
      ?.textContent
      ?.trim()
    if (trigger && value && trigger.getAttribute(VALUE_ATTR) !== value)
      trigger.setAttribute(VALUE_ATTR, value)
  }
}

export function setupCommentSortLabel() {
  let queued = false
  const schedule = () => {
    if (queued)
      return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      syncSortLabels()
    })
  }
  // 评论区懒加载、换视频会重建表头：跟着节点增删同步一次（每帧最多一次）
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true })
  // 切换排序：iron-selector 选中项变化时派发 iron-select（冒泡）
  document.addEventListener('iron-select', schedule, true)
  onNativeHandbackChange(schedule)
  schedule()
}
