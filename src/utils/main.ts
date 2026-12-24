/**
 * Check if the current page is the YouTube home page.
 * Only the home feed is taken over; every other path keeps YouTube's own layout.
 * @param url the url to check
 * @returns true if the current page is the home page
 */
export function isHomePage(url: string = location.href): boolean {
  return /^https?:\/\/(?:www\.|m\.)?youtube\.com\/(?:\?.*)?$/.test(url)
}

/**
 * 「举报记录」页 —— 第一个被 BewlyTube 接管的非首页页面。
 *
 * 第五十三~九十六轮它是「**外壳接管**」：只藏掉 YouTube 的顶栏和左侧栏，
 * 内容还是它自己的（我们没有举报记录的数据 —— 官方 API 不提供）。
 *
 * **第九十七轮起改成「整页接管」**，和首页走同一条路：`ytd-app` 整个藏掉，
 * 内容**从 DOM 读**、由 `views/ReportHistory` 画出来。**读不到就直说读不到，
 * 绝不仿造一份** —— 这一条从第五十三轮到现在没有变过
 * （实现见 `utils/reportHistory.ts`）。
 *
 * 改结构的原因是"像素级复刻首页"这个要求：两种结构让动画 / 遮罩 / 玻璃
 * 没法共用一条代码路径，举报页上于是堆了一串补丁（`docs/10 §9.64 ②`）。
 *
 * 仓库所有者第五十三轮：「把举报记录的页面改成 bewlytube 的样式，
 * 也就是去掉左边栏改为 dock，顶栏换为 bewly 的样式等等」。
 */
export function isReportHistoryPage(url: string = location.href): boolean {
  // ⚠️ **两种拼法都要认**。仓库里一开始只写了 `report_history`（带下划线），
  // 而 YouTube 自己会把地址**改写成 `/reporthistory`（没有下划线）** ——
  // 实测（第五十五轮，用浏览器直接打开确认过）：输入 `youtube.com/report_history`
  // 之后 `location.pathname` 变成 `/reporthistory`。少认一种，接管就永远不会触发。
  return /^https?:\/\/(?:www\.|m\.)?youtube\.com\/report_?history(?:[/?#].*)?$/.test(url)
}

/**
 * **这一页要不要「整页接管」**
 * 自第二百七十四轮确立全站原生外壳接管（Shell Takeover）后，
 * 所有页面（包括首页、播放页、频道页与举报记录）均统一保留原生内容并叠加 Bewly 外壳，
 * 彻底废弃旧时代将 `ytd-app` display:none 隐藏的整页接管模式，故此处恒定返回 false。
 */
export function isFullTakeoverPage(_takeoverHomePage: boolean = false, _url: string = location.href): boolean {
  return false
}

/**
 * **这一页要不要「外壳接管」** —— 只藏 YouTube 的顶栏和左侧栏，**内容留着**，
 * 我们的顶栏 + Dock 浮上去（应用根透明）。
 *
 * 包含：播放页、未完全接管时的首页、个人作者/频道主页、搜索结果页、播放列表页、各种 Feed 聚合流页面与 Shorts。
 *
 * ⚠️ **这个判据只能有一处**（第一百二十六轮收拢）。
 *
 * 调用方：`index.ts` 的 `isShellPage()`、`App.vue` 的 `computeShellMode()`、
 * `useDark.ts` 的 `setYoutubeDark()` —— 一律走这里。
 */
const EXCLUDED_SHELL_PATHS = [
  '/live_chat',
  '/live_chat_replay',
  '/embed/',
  '/popout/',
]

export function isShellTakeoverPage(_takeoverHomePage: boolean = false, url: string = location.href): boolean {
  // 首页永远走外壳接管，不再拦截任何首页请求
  // 必须是有效 YouTube 域名
  if (!/^https?:\/\/(?:www\.|m\.)?youtube\.com\b/i.test(url))
    return false

  try {
    const parsed = new URL(url)
    if (EXCLUDED_SHELL_PATHS.some(p => parsed.pathname.startsWith(p)))
      return false
  }
  catch {
    if (EXCLUDED_SHELL_PATHS.some(p => url.includes(p)))
      return false
  }

  // 其余所有常规 YouTube 浏览页面（包括播放页、搜索、频道、列表、游戏、直播、个人设置等）
  // 全面常驻启用 BewlyTube 外壳（顶栏与侧边 Dock 栏）
  return true
}

/**
 * Check if the current page is in an iframe
 * @returns true if the current page is in an iframe
 */
export function isInIframe(): boolean {
  try {
    return window.self !== window.top
  }
  catch (e) {
    // If we can't access window.top due to security restrictions,
    // we're definitely in an iframe
    return true
  }
}

/**
 * 当前页面是否已交还 YouTube 原生（第四百五十一轮）。
 *
 * `<html>` 挂着 `bewlytube-original` 有两种来源：用户打开了「使用 YouTube 原生首页」，
 * 或当前页面不归我们接管（`index.ts` 的 `syncTakeoverState` / `applyOriginalPagePreference` 维护）。
 * 仓库所有者第四百五十一轮要求：这时**除了我们自己的按钮（恢复按钮）之外，不改动原生页面的任何东西** ——
 * 不注入样式、不改原生节点、不接管原生交互、不放遮罩动画。所有会碰原生页面的脚本都先问它。
 */
export function isNativeHandback(): boolean {
  return document.documentElement.classList.contains('bewlytube-original')
}

/**
 * 交还原生 / 收回接管切换时回调（只在状态真的变了时调用）。
 * 用于把已经写进原生页面的东西（图标分部件、内嵌页注入的样式等）及时撤掉或补回。
 */
export function onNativeHandbackChange(callback: (native: boolean) => void) {
  let last = isNativeHandback()
  new MutationObserver(() => {
    const now = isNativeHandback()
    if (now === last)
      return
    last = now
    callback(now)
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
}

/**
 * YouTube 的 404 页（第五百零七轮）：没有 `ytd-app`，`<body>` 里只有一个装着错误提示的原生 iframe，标题是「404 Not Found」。
 * 这一页由搜索浮层常驻代替（docs/02 §6 第 43 条）。`<title>` 随 HTML 一起到达，调用方要在 DOMContentLoaded 之后判断。
 */
export function isNotFoundPage(): boolean {
  return !document.querySelector('ytd-app') && /^404\b/.test(document.title)
}
