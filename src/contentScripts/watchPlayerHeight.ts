/**
 * 播放页右侧播放列表面板与播放器等高（第四百三十四轮）。
 *
 * 原生面板高度取 `ytd-watch-flexy` 上的 `--ytd-watch-flexy-panel-max-height`，这个值是 YouTube 按它自己算出的
 * 播放器宽度推出来的；外壳把播放器收窄后（实测 1500 宽窗口：播放器 1039px 宽、16:9 高 584），原生值仍是 591，
 * 面板比播放器长出 7px。竖版 / 方形视频时播放器高 740、原生值也是 740，恰好对上，所以只在部分尺寸下错位。
 *
 * 这里用 ResizeObserver 读 `#movie_player` 的实际高度，写到 `ytd-watch-flexy` 的 `--bwt-watch-player-height`，
 * 由 watchPage.scss 的面板规则使用。只读尺寸、不发请求、不改原生行为。
 *
 * 第四百四十五轮：同时把当前视频的缩略图地址写到 `--bwt-watch-cover`（按 ytd-watch-flexy 的 video-id 拼），
 * 供直播聊天框的封面毛玻璃使用（docs/02 §6 第 39 条）；播放列表面板仍按当前播放行取（cardHoverTint.ts）。
 */
import { isNativeHandback, onNativeHandbackChange } from '~/utils/main'

const HEIGHT_VAR = '--bwt-watch-player-height'
const COVER_VAR = '--bwt-watch-cover'

function syncCover(flexy: HTMLElement) {
  const id = flexy.getAttribute('video-id')
  if (isNativeHandback() || !id || !/^[\w-]{6,}$/.test(id)) {
    flexy.style.removeProperty(COVER_VAR)
    return
  }
  // mqdefault（320×180，16:9）而不是 hqdefault（480×360，4:3）：16:9 视频的 hqdefault 上下各有一条黑边，
  // 在竖长的聊天框里按高度铺满后黑边正好落在顶部和底部，模糊后成了「顶上发黑、底下一截不像毛玻璃」（第四百六十一轮）
  const value = `url("https://i.ytimg.com/vi/${id}/mqdefault.jpg")`
  if (flexy.style.getPropertyValue(COVER_VAR) !== value)
    flexy.style.setProperty(COVER_VAR, value)
}

export function setupWatchPlayerHeight() {
  let observed: Element | null = null
  const resizeObserver = new ResizeObserver((entries) => {
    const entry = entries[entries.length - 1]
    const flexy = entry?.target.closest('ytd-watch-flexy') as HTMLElement | null
    // 不取整：四舍五入会让面板比播放器多出 1px（第四百三十四轮实测 580.x → 581）
    const height = entry?.contentRect.height ?? 0
    if (!flexy)
      return
    if (height > 0 && !isNativeHandback())
      flexy.style.setProperty(HEIGHT_VAR, `${height}px`)
    else
      flexy.style.removeProperty(HEIGHT_VAR)
  })

  // 换视频时原生只改 ytd-watch-flexy 的 video-id 属性
  let coverFlexy: HTMLElement | null = null
  const coverObserver = new MutationObserver(() => coverFlexy && syncCover(coverFlexy))

  const attach = () => {
    const flexy = document.querySelector<HTMLElement>('ytd-watch-flexy')
    if (flexy !== coverFlexy) {
      coverObserver.disconnect()
      coverFlexy = flexy
      if (flexy) {
        coverObserver.observe(flexy, { attributes: true, attributeFilter: ['video-id'] })
        syncCover(flexy)
      }
    }
    const player = document.querySelector('ytd-watch-flexy #movie_player')
    if (player === observed)
      return
    if (observed)
      resizeObserver.unobserve(observed)
    observed = player
    if (player)
      resizeObserver.observe(player)
  }

  // 播放器节点在首次进入播放页时才创建，之后站内跳转复用；跟着节点增删检查一次（每帧最多一次）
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

  // 交还原生 / 收回接管：撤掉或重新写入两个变量（播放器尺寸不变时 ResizeObserver 不会再回调，要主动补一次）
  onNativeHandbackChange(() => {
    if (coverFlexy)
      syncCover(coverFlexy)
    if (observed) {
      resizeObserver.unobserve(observed)
      resizeObserver.observe(observed)
    }
  })
}
