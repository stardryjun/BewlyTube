/**
 * Main World Content Script:
 * 运行在 YouTube 页面主世界环境中，直接同步原生登录态、头像和用户名称。
 * 完全不受 CSP inline 限制，零授权弹窗，进场即登录。
 */

// 卡片悬停底色与预览遮挡下的悬停判定（第三百六十二轮）
import './cardHoverTint'
// 外壳与系统主题不一致时，站内跳转不被 YouTube 改成 themeRefresh 整页重载（第四百零八轮）
import './themeRefreshGuard'

// 横向卡片货架（/gaming「精选视频」）的翻页量随卡片宽度重算（第四百九十一轮）
import { setupCardListPaging } from './cardListPaging'
// 视频比例变化后按原生缩放流程重算侧栏宽度（第四百三十六轮）
import { setupWatchSidebarWidth } from './watchSidebarWidth'

// 原生头像菜单（见下方「账号面板借原生头像菜单」）；syncBwtUser 在模块顶部就会执行，常量须放在它前面
const ACCOUNT_MENU = 'ytd-multi-page-menu-renderer:has(ytd-active-account-header-renderer)'

function syncBwtUser() {
  try {
    const ytcfg = (window as any).ytcfg
    const loggedIn = ytcfg ? ytcfg.get('LOGGED_IN') : false
    const name = ytcfg ? (ytcfg.get('USER_ACCOUNT_NAME') || ytcfg.get('USER_NAME')) : ''

    const ytData = (window as any).ytInitialData
    // Shorts 页直接打开时顶栏数据在 desktopTopbar 下，topbar 里没有 desktopTopbarRenderer（第四百七十八轮实测），
    // 之前只读 topbar，Shorts 页外壳头像为空（docs/11 登记过的老问题）
    const topbar = ytData?.topbar?.desktopTopbarRenderer ?? ytData?.desktopTopbar?.desktopTopbarRenderer
    let avatar = ''
    const btns = topbar?.topbarButtons
    if (Array.isArray(btns)) {
      const btn = btns.find((b: any) => b.topbarMenuButtonRenderer?.avatar)
      const thumbs = btn?.topbarMenuButtonRenderer?.avatar?.thumbnails
      if (thumbs && thumbs.length) {
        avatar = thumbs[thumbs.length - 1]?.url || thumbs[0]?.url || ''
      }
    }

    // 兜底一：原生顶栏头像按钮自己的数据（Polymer 的 data 只在主世界可见；头像图片懒加载、没有 src 时它也在）
    if (!avatar) {
      const thumbs = (document.querySelector('ytd-topbar-menu-button-renderer') as any)?.data?.avatar?.thumbnails
      if (Array.isArray(thumbs) && thumbs.length)
        avatar = thumbs[thumbs.length - 1]?.url || thumbs[0]?.url || ''
    }

    if (!avatar) {
      const img = document.querySelector<HTMLImageElement>('#avatar-btn img, ytd-topbar-menu-button-renderer #avatar-btn img')
      if (img && img.src)
        avatar = img.src
    }

    let handle = ytcfg ? (ytcfg.get('CHANNEL_HANDLE') || '') : ''
    if (!handle) {
      const handleEl = document.querySelector('#channel-handle, active-account-header-renderer #channel-handle')
      if (handleEl && handleEl.textContent)
        handle = handleEl.textContent.trim()
    }

    const countryCode = ytcfg ? (ytcfg.get('GL') || '') : ''
    const hl = ytcfg ? (ytcfg.get('HL') || '') : ''

    // 显示语言 / 位置：原生头像菜单加载前先按 HL / GL 用 Intl 算出与原生同样的名称（实测「中文（中国）」「美国」）
    let languageLabel = ''
    let locationLabel = ''
    try {
      if (hl)
        languageLabel = new Intl.DisplayNames([hl], { type: 'language' }).of(hl) || ''
      if (hl && countryCode)
        locationLabel = new Intl.DisplayNames([hl], { type: 'region' }).of(countryCode) || ''
    }
    catch {}

    // 原生头像菜单加载过后，以菜单数据为准（handle、频道地址、受限模式、语言、位置）
    const menu = readAccountMenu()
    if (menu.handle)
      handle = menu.handle

    const info = {
      loggedIn: !!loggedIn,
      name: name || '',
      avatar: avatar || '',
      handle: handle || '',
      countryCode: countryCode || '',
      channelUrl: menu.channelUrl,
      languageLabel: menu.languageLabel || languageLabel,
      locationLabel: menu.locationLabel || locationLabel,
      restrictedLabel: menu.restrictedLabel,
      accountMenuLoaded: menu.loaded,
    }

    document.documentElement.dataset.bwtUser = JSON.stringify(info)
    window.dispatchEvent(new CustomEvent('bwt-user-updated', { detail: info }))
  }
  catch {}
}

syncBwtUser()
setupWatchSidebarWidth()
setupCardListPaging()
document.addEventListener('yt-navigate-finish', syncBwtUser)
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', syncBwtUser)
}
window.addEventListener('load', syncBwtUser)
setTimeout(syncBwtUser, 800)
setTimeout(syncBwtUser, 2000)

/**
 * 原生弹层（iron-dropdown）的属性与方法只在主世界可见。
 *
 * ⚠️ 第三百二十七轮查实：隔离世界的内容脚本里写 `el.noAnimations = true`、读 `el.opened`、调 `el.close()`
 * **全都无效** —— 隔离世界看到的是同一个 DOM 节点，但看不到 Polymer 挂在节点上的 JS 属性。
 * 所以凡是要动这些属性的事，一律放在这里做，隔离世界只发事件过来。
 */
function disablePopupAnimations() {
  document.querySelectorAll<any>('tp-yt-iron-dropdown').forEach((el) => {
    if (el.noAnimations === false)
      el.noAnimations = true
  })
  // 评论排序下拉固定向下展开；按钮靠近窗口底部时下方放不下，原生定位把面板往上推进窗口，
  // 正好压在按钮上（第四百二十九轮实测：列表 748～830、按钮 824～856）。
  // 改为由原生定位自动选方向：dynamicAlign 只在 verticalAlign 未指定时才生效（原生固定为 'top'，单开 dynamicAlign 无效，已实测），
  // 所以同时清空 verticalAlign；下方放不下时向上展开。
  // verticalOffset 36 → 40（按钮高 32 + 间隔 8）：向下时面板顶边在按钮下方 8px，向上时面板底边在按钮上方 8px
  document.querySelectorAll<any>('ytd-comments #sort-menu tp-yt-paper-menu-button, ytd-comments #sort-menu tp-yt-iron-dropdown, ytd-shorts #anchored-panel yt-dropdown-menu tp-yt-paper-menu-button, ytd-shorts #anchored-panel yt-dropdown-menu tp-yt-iron-dropdown').forEach((el) => {
    if (el.verticalAlign !== null || el.dynamicAlign !== true || el.verticalOffset !== 40) {
      el.dynamicAlign = true
      el.verticalAlign = null
      el.verticalOffset = 40
    }
  })
}

// 开合动画会让菜单晚一拍出现，且关旧开新时两个面板叠在一起。
// 按下时处理已存在的弹层；点击后再补一次，覆盖「这次点击才被创建出来」的弹层。
document.addEventListener('pointerdown', disablePopupAnimations, { capture: true, passive: true })
document.addEventListener('click', () => {
  queueMicrotask(disablePopupAnimations)
  setTimeout(disablePopupAnimations, 0)
}, { passive: true })

// 原生通知面板与「创建」菜单共用同一个弹层容器，只能按菜单的 menu-style 区分
function closeDropdownWith(menuStyle: string) {
  const dropdown = document.querySelector<any>(`tp-yt-iron-dropdown:has(ytd-multi-page-menu-renderer[menu-style="${menuStyle}"])`)
  dropdown?.close?.()
}

// 外壳顶栏的铃铛在面板已打开时再次点击 = 关闭（见 TopBar.vue onClickNotification）
window.addEventListener('bwt-close-notification-panel', () => closeDropdownWith('multi-page-menu-style-type-notifications'))

// 外壳创建菜单借原生菜单完成动作，2 秒内没点中对应项时把原生菜单关掉（见 TopBar.vue handleCreateAction）
window.addEventListener('bwt-close-native-creation-menu', () => closeDropdownWith('multi-page-menu-style-type-creation'))

/**
 * 账号面板借原生头像菜单（第三百八十二轮）。
 *
 * 原生头像菜单（`menu-style="multi-page-menu-style-type-system"`，含 `ytd-active-account-header-renderer`）
 * 只在点过原生头像后才由 `/youtubei/v1/account/account_menu` 拉取。菜单每项的 `data.icon.iconType`
 * 与界面语言无关（实测：位置 LANGUAGE、显示语言 TRANSLATE、受限模式 ADMIN_PANEL_SETTINGS、
 * 键盘快捷键 KEYBOARD、发送反馈 FEEDBACK、切换账号 SWITCH_ACCOUNTS），点它即进入对应原生子页 / 对话框。
 * `data` 只在主世界可见，所以读数据、点菜单项都放在这里。
 */
const ACCOUNT_ACTION_ICONS = ['LANGUAGE', 'TRANSLATE', 'ADMIN_PANEL_SETTINGS', 'KEYBOARD', 'FEEDBACK', 'SWITCH_ACCOUNTS']

function textOf(v: any): string {
  return v?.simpleText ?? (Array.isArray(v?.runs) ? v.runs.map((r: any) => r.text).join('') : '') ?? ''
}

/**
 * 头像菜单的直接子区域（第三百八十五轮实测）：首页时 `#header`、`#container` 可见、`#submenu` 隐藏；
 * 进二级页后反过来。关闭后二级页的 DOM 仍留在 `#submenu` 里（如「位置」的约 110 个国家也是 ytd-compact-link-renderer），
 * 所以菜单项只在首页区域 `:scope > #container` 里找，不能连 `#submenu` 一起选。
 */
function accountMenuRegion(id: 'container' | 'submenu'): HTMLElement | null {
  return document.querySelector(ACCOUNT_MENU)?.querySelector<HTMLElement>(`:scope > #${id}`) ?? null
}

function isRegionShown(id: 'container' | 'submenu'): boolean {
  return (accountMenuRegion(id)?.getBoundingClientRect().height ?? 0) > 0
}

function accountMenuItems(): any[] {
  return Array.from(accountMenuRegion('container')?.querySelectorAll<any>('ytd-compact-link-renderer') ?? [])
}

function findAccountMenuItem(iconType: string): any {
  return accountMenuItems().find(el => el.data?.icon?.iconType === iconType)
}

function readAccountMenu() {
  const header = document.querySelector<any>(`${ACCOUNT_MENU} ytd-active-account-header-renderer`)?.data
  if (!header)
    return { loaded: false, handle: '', channelUrl: '', languageLabel: '', locationLabel: '', restrictedLabel: '' }
  const channelPath = header.manageAccountTitle?.runs?.[0]?.navigationEndpoint?.commandMetadata?.webCommandMetadata?.url || ''
  const subtitleOf = (icon: string) => textOf(findAccountMenuItem(icon)?.data?.subtitle).trim()
  // 受限模式没有 subtitle，标题形如「受限模式：关闭」「Restricted Mode: Off」，取冒号后的部分
  const restrictedTitle = textOf(findAccountMenuItem('ADMIN_PANEL_SETTINGS')?.data?.title)
  const restrictedLabel = restrictedTitle.split(/[:：]/).slice(1).join(':').trim()
  return {
    loaded: true,
    handle: textOf(header.channelHandle).trim(),
    channelUrl: channelPath ? new URL(channelPath, location.origin).href : '',
    languageLabel: subtitleOf('TRANSLATE'),
    locationLabel: subtitleOf('LANGUAGE'),
    restrictedLabel,
  }
}

// 不能写成 `tp-yt-iron-dropdown:has(${ACCOUNT_MENU})`：ACCOUNT_MENU 自带 :has()，:has() 不允许嵌套，querySelector 会抛 SyntaxError
function accountDropdown(): any {
  return document.querySelector(`${ACCOUNT_MENU}`)?.closest('tp-yt-iron-dropdown')
}

function isAccountDropdownOpen(): boolean {
  const dd = accountDropdown()
  return !!dd && dd.getAttribute('aria-hidden') !== 'true' && dd.style.display !== 'none'
}

async function waitFor<T>(get: () => T | null | undefined, timeout = 3000): Promise<T | null> {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    const v = get()
    if (v)
      return v
    await new Promise(r => setTimeout(r, 50))
  }
  return null
}

/** 打开原生头像菜单并等到菜单项就绪（已打开则直接用） */
/**
 * 打开原生头像菜单并等到首页就绪。
 * 第三百八十五轮实测：点原生头像后，弹层会先带着上次的旧内容打开，同时请求新菜单，约 500ms 后再以首页重新打开。
 * 原写法看到旧菜单项就去点，点中旧项后动作结束、撤了隐藏，新菜单随后到达又打开首页 —— 原生首页露出来（真实鼠标复现）。
 * 所以点之前记下旧菜单项，等首页区域出现**新的**菜单项才算就绪。
 */
async function openNativeAccountMenu(): Promise<boolean> {
  if (isAccountDropdownOpen() && isRegionShown('container') && accountMenuItems().length)
    return true
  // 开着但停在二级页：先关掉，否则再点原生头像会把它关上而不是回到首页
  if (isAccountDropdownOpen())
    accountDropdown()?.close?.()
  const stale = new Set(accountMenuItems())
  document.querySelector<HTMLElement>('#avatar-btn')?.click()
  const fresh = await waitFor(() => isAccountDropdownOpen() && isRegionShown('container') && accountMenuItems().some(el => !stale.has(el)))
  return !!fresh
}

let accountPrefetching = false

/**
 * 隐藏原生头像菜单弹层（common.scss bwt-account-menu-silent）。静默加载与面板动作可能重叠，
 * 用计数：各自持有一次，全部释放后才撤类名，避免一方提前撤掉、另一方等待期间露出原生首页（第三百八十三轮实测）。
 */
let silentHolds = 0
function holdSilent() {
  silentHolds++
  document.documentElement.classList.add('bwt-account-menu-silent')
}
function releaseSilent() {
  silentHolds = Math.max(0, silentHolds - 1)
  if (!silentHolds)
    document.documentElement.classList.remove('bwt-account-menu-silent')
}

/**
 * 外壳账号面板打开时，若原生菜单还没加载过，静默打开一次读数据再关掉。
 * 请求与用户手点原生头像完全相同；静默期间 <html> 挂 bwt-account-menu-silent，弹层不可见、不接指针（common.scss）。
 */
window.addEventListener('bwt-account-prefetch', async () => {
  if (accountPrefetching || readAccountMenu().loaded || !document.querySelector('#avatar-btn'))
    return
  accountPrefetching = true
  holdSilent()
  try {
    await openNativeAccountMenu()
    accountDropdown()?.close?.()
    syncBwtUser()
  }
  finally {
    // 关闭在下一帧才生效，晚一点再撤隐藏，避免关闭前闪一帧
    setTimeout(releaseSilent, 200)
    accountPrefetching = false
  }
})

/** 头像菜单是否已切到二级页：#submenu 可见、首页区域隐藏（位置 / 语言 / 受限模式 / 切换账号都在 #submenu 里，第三百八十五轮实测） */
function isAccountSubPageShown(): boolean {
  return isAccountDropdownOpen() && isRegionShown('submenu') && !isRegionShown('container')
}

function isFeedbackShown(): boolean {
  return Array.from(document.querySelectorAll('iframe')).some(f => /\/tools\/feedback\//.test(f.src) && f.getBoundingClientRect().height > 50)
}

/** 只需点一下原生项、不进二级页的动作：对话框 / 反馈侧栏各自弹出，出现后关掉原生弹层 */
const ACCOUNT_DIRECT_ACTIONS = ['KEYBOARD', 'FEEDBACK']

/**
 * 外壳账号面板里的「位置」「受限模式」等：打开原生头像菜单并点对应项，进入原生子页 / 对话框。
 * 打开到二级页出现之间（切换账号实测约 1.2s 要先拉账号列表），原生弹层显示的是头像菜单首页，
 * 与外壳面板重复；这段时间隐藏原生弹层，外壳面板也先不收。二级页可见后撤隐藏；
 * 快捷键 / 反馈在对话框 / 侧栏出现后关原生弹层；等不到二级页（4s）也关掉，不露出首页。
 * 结束时派发 bwt-account-action-done 让外壳面板收起（第三百八十三轮）。
 */
window.addEventListener('bwt-account-action', async () => {
  const root = document.documentElement
  const iconType = root.dataset.bwtAccountAction || ''
  delete root.dataset.bwtAccountAction
  if (!ACCOUNT_ACTION_ICONS.includes(iconType)) {
    window.dispatchEvent(new CustomEvent('bwt-account-action-done'))
    return
  }
  holdSilent()
  try {
    if (!(await openNativeAccountMenu()))
      return
    const item = findAccountMenuItem(iconType)
    if (!item) {
      accountDropdown()?.close?.()
      return
    }
    ;(item.querySelector('a#endpoint, tp-yt-paper-item') ?? item).click()
    if (ACCOUNT_DIRECT_ACTIONS.includes(iconType)) {
      // 反馈：点完立刻 close() 会被反馈动作重新打开首页（第三百八十三轮实测），
      // 所以保持隐藏，等原生弹层自己关掉或反馈侧栏出现，再补关一次
      await waitFor(() => !isAccountDropdownOpen() || isFeedbackShown(), 4000)
      accountDropdown()?.close?.()
      return
    }
    if (!(await waitFor(isAccountSubPageShown, 4000)))
      accountDropdown()?.close?.()
  }
  finally {
    releaseSilent()
    window.dispatchEvent(new CustomEvent('bwt-account-action-done'))
  }
})

/**
 * 原生头像菜单二级页的「返回」：原生会退回头像菜单首页（与外壳账号面板内容重复），
 * 改为关掉原生弹层、重新展开外壳账号面板（第三百八十三轮）。
 * 只拦一级子页：返回键所在菜单的上一层就是头像菜单本身；更深的子页仍按原生逐级返回。
 */
document.addEventListener('click', (e) => {
  const target = e.target as Element | null
  const back = target?.closest?.('ytd-simple-menu-header-renderer #back-button')
  if (!back)
    return
  const subMenu = back.closest('ytd-multi-page-menu-renderer')
  const parentMenu = subMenu?.parentElement?.closest('ytd-multi-page-menu-renderer')
  if (parentMenu?.getAttribute('menu-style') !== 'multi-page-menu-style-type-system')
    return
  e.preventDefault()
  e.stopImmediatePropagation()
  accountDropdown()?.close?.()
  window.dispatchEvent(new CustomEvent('bwt-account-reopen'))
}, { capture: true })

/**
 * Dock 导航走 YouTube 原生单页跳转（第三百七十五轮，见 useAppNavigation.ts navigateTo）。
 *
 * `ytd-app` 监听 `yt-navigate`，只带 `commandMetadata.webCommandMetadata.url` 的端点它也会自己解析，
 * 实测首页 / 订阅 / 播放列表 / 喜欢 / 稍后观看都能单页跳转，从播放页出发也一样（不出迷你播放器，视频暂停卸载）。
 * 事件的 `detail` 对象跨不了隔离世界，所以目标地址由隔离世界写在 `<html data-bwt-navigate>` 上，这里读完即删。
 */
window.addEventListener('bwt-navigate', () => {
  const root = document.documentElement
  const url = root.dataset.bwtNavigate
  delete root.dataset.bwtNavigate
  if (!url)
    return
  document.querySelector('ytd-app')?.dispatchEvent(new CustomEvent('yt-navigate', {
    bubbles: true,
    composed: true,
    detail: { endpoint: { commandMetadata: { webCommandMetadata: { url } } } },
  }))
})

/**
 * Dock「刷新」：触发 YouTube 自带的软刷新（第三百七十七轮）。
 *
 * `ytd-app` 的动作表里 `yt-signal-action-soft-reload-page` → `handleSignalActionSoftReloadPage()` → `reloadData()`，
 * 即带 `disableCache` 重新请求当前页，不整页重载。这类动作要经 `yt-action` 事件、名字写在 `detail.actionName` 里才会被分发；
 * 直接派发同名 DOM 事件无效（实测）。`detail` 对象跨不了隔离世界，所以在这里构造。
 */
window.addEventListener('bwt-soft-reload', () => {
  document.querySelector('ytd-app')?.dispatchEvent(new CustomEvent('yt-action', {
    bubbles: true,
    composed: true,
    detail: { actionName: 'yt-signal-action-soft-reload-page', args: [], optionalAction: false, returnValue: [] },
  }))
})
