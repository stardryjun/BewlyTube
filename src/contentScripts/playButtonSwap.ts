/**
 * 播放器播放 / 暂停图标切换动效（第四百四十九轮，仓库所有者：播放暂停的变动也希望有动效；docs/02 §6 第 38 条）。
 *
 * 播放 / 暂停图标由 nativeIcons.scss 按 #movie_player 的状态类（paused-mode / unstarted-mode → play-fill，
 * playing-mode → pause-fill）换成 mingcute，切换是瞬间替换。这里盯 #movie_player 的 class，播放态真的翻转时
 * 给播放按钮挂 `bwt-play-swap` 约 0.5 秒，样式（nativeControls.scss）让新图标从缩小、略转的状态弹回。
 * 第一次看到播放器时只记录状态、不挂类：页面加载 / 换视频时已有的状态不播（同第 413 轮日月动画的教训）。
 */
import { isNativeHandback } from '~/utils/main'

const SWAP_CLASS = 'bwt-play-swap'
const SWAP_MS = 520

type PlayState = 'play' | 'pause'

function stateOf(player: Element): PlayState | null {
  if (player.classList.contains('playing-mode'))
    return 'pause'
  if (player.classList.contains('paused-mode') || player.classList.contains('unstarted-mode'))
    return 'play'
  return null
}

export function setupPlayButtonSwap() {
  let observed: Element | null = null
  let last: PlayState | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const classObserver = new MutationObserver(() => {
    if (!observed)
      return
    const now = stateOf(observed)
    if (!now || now === last)
      return
    const first = last === null
    last = now
    if (first || isNativeHandback())
      return
    const button = observed.querySelector('.ytp-play-button')
    if (!button)
      return
    // 连续切换时先摘掉再挂，强制重新开始动画
    button.classList.remove(SWAP_CLASS)
    void (button as HTMLElement).offsetWidth
    button.classList.add(SWAP_CLASS)
    clearTimeout(timer)
    timer = setTimeout(() => button.classList.remove(SWAP_CLASS), SWAP_MS)
  })

  const attach = () => {
    const player = document.querySelector('#movie_player')
    if (player === observed)
      return
    classObserver.disconnect()
    observed = player
    last = player ? stateOf(player) : null
    if (player)
      classObserver.observe(player, { attributes: true, attributeFilter: ['class'] })
  }

  // 播放器节点首次进入播放页时才创建；跟着节点增删检查一次（每帧最多一次）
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
