/**
 * 播放列表页窄窗口上下排切换的那一刻关掉位置过渡（第五百二十二轮）。
 *
 * `playlistPage.scss` 在视口 ≤ 960px 时把左卡与列表改为上下排。卡片、右栏、横幅、胶囊上的
 * margin / padding / left / width 过渡是给 pin Dock 用的；窗口跨过 960 时这些值也会变，
 * 不关的话列表先跳到新的一行、再横着滑约 250ms 到位（第五百二十二轮实测 1000→940：x 284→44）。
 *
 * 媒体查询的 change 事件在同一帧的样式计算之前派发，这里挂上类，过渡就不会开始；两帧后摘掉。
 */

const STACK_QUERY = '(max-width: 960px)'
const RELAYOUT_CLASS = 'bwt-playlist-relayout'

export function setupPlaylistLayoutSwitch() {
  window.matchMedia(STACK_QUERY).addEventListener('change', () => {
    const root = document.documentElement
    root.classList.add(RELAYOUT_CLASS)
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove(RELAYOUT_CLASS)))
  })
}
