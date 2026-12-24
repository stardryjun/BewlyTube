/**
 * 原生 YouTube 用户登录态与身份桥接器。
 *
 * 彻底告别第三方 Google OAuth 弹窗：
 * 通过 MV3 world: "MAIN" 独立上下文脚本同步用户的原生登录态、
 * 头像与昵称，零授权弹窗，进场即登录。
 */

export interface NativeUserInfo {
  loggedIn: boolean
  name?: string
  avatar?: string
  handle?: string
  countryCode?: string
  /** 原生头像菜单「查看你的频道」的地址；菜单未加载时为空 */
  channelUrl?: string
  /** 原生显示语言、位置名称（菜单未加载时按 HL / GL 用 Intl 算出） */
  languageLabel?: string
  locationLabel?: string
  /** 原生受限模式当前值（如「关闭」）；菜单未加载时为空 */
  restrictedLabel?: string
  accountMenuLoaded?: boolean
}

/** 让主世界点原生头像菜单里对应图标类型的那一项（见 mainWorld.ts「账号面板借原生头像菜单」） */
export type NativeAccountAction = 'LANGUAGE' | 'TRANSLATE' | 'ADMIN_PANEL_SETTINGS' | 'KEYBOARD' | 'FEEDBACK' | 'SWITCH_ACCOUNTS'

/** 原生子页 / 对话框出现后（或超时），主世界派发 bwt-account-action-done */
export function runNativeAccountAction(action: NativeAccountAction) {
  // 事件 detail 跨不了隔离世界，参数写在 <html> 上，主世界读完即删
  document.documentElement.dataset.bwtAccountAction = action
  window.dispatchEvent(new CustomEvent('bwt-account-action'))
}

export function prefetchNativeAccountMenu() {
  window.dispatchEvent(new CustomEvent('bwt-account-prefetch'))
}

export function readNativeUser(): NativeUserInfo {
  try {
    const raw = document.documentElement.dataset.bwtUser
    if (raw)
      return JSON.parse(raw) as NativeUserInfo
  }
  catch {}
  return { loggedIn: false }
}

export function setupUserBridge() {
  // mainWorld.global.js 已经通过 manifest.json world: "MAIN" 声明注入并运行在主页面世界中，
  // 此处无需做任何可能会触发 CSP 的内联脚本注入。
}
