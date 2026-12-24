/**
 * 设置「自定义 CSS」（第五百二十五轮）：把用户写的样式同时注入页面（作用于 YouTube 原生内容）
 * 与外壳影子根（作用于顶栏、Dock、设置面板）。影子根挡住了页面样式，只注入一处管不到另一边。
 *
 * 两种退出接管都要把页面里的那一份撤掉：
 * - 设置「使用 YouTube 原版页面」：外壳容器还在，只给 <html> 挂 `bewlytube-original`——用 `onNativeHandbackChange` 跟随，切回接管时补回；
 * - `index.ts` 的 `unmount()`：直接移除外壳容器，不走 Vue 卸载，由 `removeCustomCSS()` 显式清掉（影子根里的那一份随容器消失）。
 */

import { isNativeHandback, onNativeHandbackChange } from '~/utils/main'

const STYLE_ID = 'bwt-custom-css'

/** 最近一次的设置值，交还原生 / 收回接管时据此重新同步 */
let last = { enabled: false, content: '' }
let watchingHandback = false

function upsert(parent: ParentNode & Node, css: string) {
  let el = parent.querySelector<HTMLStyleElement>(`#${STYLE_ID}`)
  if (!css) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement('style')
    el.id = STYLE_ID
  }
  if (el.textContent !== css)
    el.textContent = css
  // 每次都挪到最后，排在其它样式之后
  if (parent.lastChild !== el)
    parent.appendChild(el)
}

export function syncCustomCSS(enabled: boolean, content: string) {
  last = { enabled, content }
  if (!watchingHandback) {
    watchingHandback = true
    onNativeHandbackChange(() => syncCustomCSS(last.enabled, last.content))
  }
  const css = enabled && !isNativeHandback() ? content : ''
  upsert(document.documentElement, css)
  const shadowRoot = document.getElementById('bewlytube')?.shadowRoot
  if (shadowRoot)
    upsert(shadowRoot, css)
}

export function removeCustomCSS() {
  document.getElementById(STYLE_ID)?.remove()
}
