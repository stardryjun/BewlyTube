/**
 * 给 `ytd-browse` 打页面结构特征标记，替代样式表里挂在整页根容器上的 `ytd-browse:has(...)`
 * （第五百四十七轮，docs/15 P0-1）。
 *
 * 实测（docs/15 §二）：`ytd-browse:has(...)` 让 `ytd-browse` 子树里任何一次节点增删都要重新匹配，
 * 首页 / 历史记录 / 赞过的视频滚动时单次样式重算 32.8～90.8 ms，在 `ytd-browse` 下增删一个节点
 * 强制重算约 180 ms。改成脚本打属性后，样式只匹配简单属性选择器。
 *
 * 搜索范围只看页头区与右侧栏，不扫整棵 `ytd-browse`：第五百四十七轮在首页、频道（含 /videos、/gaming、
 * 音乐频道）、「你」、历史记录、播放列表（LL / WL）、订阅、订阅频道列表、播放列表库、播客、电影商店、
 * 时下流行共 17 个页面实测，命中的页头节点全部位于 `ytd-browse > div#header` 之内；
 * `ytd-profile-column-renderer` 本轮各页均未出现，按 YouTube 布局只可能在双栏结果的 `#secondary` 里。
 *
 * 属性与原选择器一一对应（样式见 common.scss / channelPage.scss）：
 * - `data-bwt-channel-header`：原 `ytd-browse:has(ytd-c4-tabbed-header-renderer | ytd-tabbed-header-renderer
 *   | ytd-page-header-renderer | .page-header-view-model-wiz | #channel-header)`
 * - `data-bwt-page-header-renderer`：原 `ytd-browse:has(ytd-page-header-renderer)`
 * - `data-bwt-library-header`：原 `ytd-browse:has(#page-header-container | ytd-profile-column-renderer)`
 * - `data-bwt-section-list`：原 `ytd-browse[page-subtype="playlist"]:has(ytd-two-column-browse-results-renderer #primary > yt-section-list-renderer)`
 *   （新版列表外层，「赞过的视频」在用；见 playlistPage.scss。docs/15 只列了字面写法的 8 处，这条是 SCSS `&:has` 嵌套编译出的，
 *   第五百四十七轮改完前 8 处后赞过的视频页增删节点仍要约 230 ms 才查出）
 */

const CHANNEL_HEADER = 'ytd-c4-tabbed-header-renderer, ytd-tabbed-header-renderer, ytd-page-header-renderer, .page-header-view-model-wiz, #channel-header'

/** `ytd-browse` 的直接子元素里按 id / 标签名找，不走子树选择器匹配 */
function childBy(parent: Element, test: (el: Element) => boolean): Element | null {
  for (let i = 0; i < parent.children.length; i++) {
    const el = parent.children[i]
    if (test(el))
      return el
  }
  return null
}

function setMark(el: Element, name: string, on: boolean) {
  // 只在值变化时写：写属性本身会让 ytd-browse 子树重算一次样式
  if (el.hasAttribute(name) !== on)
    el.toggleAttribute(name, on)
}

export function syncBrowseMark(browse: Element) {
  const header = childBy(browse, el => el.id === 'header')
  const columns = childBy(browse, el => el.localName === 'ytd-two-column-browse-results-renderer')
  const secondary = columns ? childBy(columns, el => el.id === 'secondary') : null
  const primary = columns ? childBy(columns, el => el.id === 'primary') : null

  setMark(browse, 'data-bwt-channel-header', !!header?.querySelector(CHANNEL_HEADER))
  setMark(browse, 'data-bwt-page-header-renderer', !!header?.querySelector('ytd-page-header-renderer'))
  setMark(browse, 'data-bwt-library-header', !!(header?.querySelector('#page-header-container') || secondary?.querySelector('ytd-profile-column-renderer')))
  setMark(browse, 'data-bwt-section-list', !!primary && !!childBy(primary, el => el.localName === 'yt-section-list-renderer'))
}

/** 动态集合：只在 ytd-browse 增删时才重算，平时取长度与遍历都不走 DOM 查询 */
let browses: HTMLCollectionOf<Element> | null = null

export function syncBrowseHeaderMarks() {
  browses ??= document.getElementsByTagName('ytd-browse')
  for (let i = 0; i < browses.length; i++)
    syncBrowseMark(browses[i])
}
