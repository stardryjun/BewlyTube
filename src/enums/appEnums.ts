export enum LanguageType {
  English = 'en',
  Mandarin_CN = 'cmn-CN',
}

/**
 * Top-level pages reachable from the dock.
 *
 * 第四十一轮起 `Subscriptions` 是第一个**需要登录**的页面（docs/10）——
 * 未登录时它不报错，而是渲染 `SignInPrompt` 引导授权。
 */
export enum AppPage {
  Home = 'Home',
  Search = 'Search',
  Subscriptions = 'Subscriptions',
  Playlists = 'Playlists',
  /** 点赞过的视频（`relatedPlaylists.likes`，官方 API 读得到） */
  Liked = 'Liked',
  /** 观看历史记录（原生 /feed/history，第三百九十八轮加入 Dock） */
  History = 'History',
  /** 稍后观看 —— 官方 API 双向封死，页面是 InnerTube 闸门 */
  WatchLater = 'WatchLater',
  /** 「更多」：下载内容 / 举报记录 / 更多 YouTube 产品 三个挤在一格里 */
  More = 'More',
  /**
   * 下载内容。
   *
   * ⚠️ **它不是 Dock 上的一个槽位**，而是「更多」面板里的一条 ——
   * 见 `logic/dock.ts` 的 `inMorePanel`。它的 `visible` 管的是
   * "在『更多』面板里出不出现"，默认 `false`（仓库所有者第四十九轮：
   * 「下载内容可以作为隐藏的内容……做成 dock 栏默认关闭需要手动开启的内容」）。
   */
  Downloads = 'Downloads',
}

export enum TopBarPopup {
  NotificationsPop = 'NotificationsPop',
}
