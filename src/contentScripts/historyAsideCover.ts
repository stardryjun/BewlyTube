/**
 * 观看记录右侧操作栏玻璃卡片底下的模糊背景（第 576 轮，仓库所有者：改成大玻璃卡片的话还要加背景放在底下模糊）。
 *
 * 做法同「赞过的视频」左侧大卡片（playlistPage.scss：卡片底下铺一张封面、模糊后由 --bwt-elevated 玻璃层压暗）。
 * 观看记录没有原生封面层，这里取列表里第一条已经加载出来的缩略图地址，写到操作栏 #secondary 的
 * --bwt-history-aside-cover 上，由 historyPage.scss 画成模糊底图。只读页面上已有的 <img>，不另发请求；
 * 缩略图还没加载时不写，卡片保持纯玻璃。交还原生时撤掉。
 */
import { isNativeHandback, onNativeHandbackChange } from '~/utils/main'

const COVER_VAR = '--bwt-history-aside-cover'

function syncCover() {
  const aside = document.querySelector<HTMLElement>('ytd-browse[page-subtype="history"] ytd-two-column-browse-results-renderer > #secondary')
  if (!aside)
    return
  if (isNativeHandback()) {
    aside.style.removeProperty(COVER_VAR)
    return
  }
  const img = document.querySelector<HTMLImageElement>('ytd-browse[page-subtype="history"] #primary img[src*="ytimg.com"]')
  const src = img?.complete && img.naturalWidth > 0 ? img.currentSrc || img.src : ''
  const value = src ? `url("${src.replaceAll('"', '%22')}")` : ''
  if (aside.style.getPropertyValue(COVER_VAR) === value)
    return
  if (value)
    aside.style.setProperty(COVER_VAR, value)
  else
    aside.style.removeProperty(COVER_VAR)
}

export function setupHistoryAsideCover() {
  let queued = false
  const schedule = () => {
    if (queued)
      return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      if (location.pathname === '/feed/history')
        syncCover()
    })
  }
  // 列表懒加载、删除记录、站内跳转都会增删节点；缩略图加载完成发 load（不冒泡，捕获阶段收）
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true })
  document.addEventListener('load', (e) => {
    if (e.target instanceof HTMLImageElement)
      schedule()
  }, true)
  onNativeHandbackChange(schedule)
  schedule()
}
