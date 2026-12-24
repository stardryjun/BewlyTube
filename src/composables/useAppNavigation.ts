import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

import { AppPage } from '~/enums/appEnums'

export type View = 'home'

/**
 * Dock 每一项对应的 YouTube 原生官方地址
 */
export const ORIGINAL_PAGE_URLS: Record<AppPage, string> = {
  [AppPage.Home]: 'https://www.youtube.com/',
  [AppPage.Search]: 'https://www.youtube.com/results?search_query=',
  [AppPage.Subscriptions]: 'https://www.youtube.com/feed/subscriptions',
  [AppPage.Playlists]: 'https://www.youtube.com/feed/playlists',
  [AppPage.Liked]: 'https://www.youtube.com/playlist?list=LL',
  [AppPage.History]: 'https://www.youtube.com/feed/history',
  [AppPage.WatchLater]: 'https://www.youtube.com/playlist?list=WL',
  [AppPage.Downloads]: 'https://www.youtube.com/feed/downloads',
  [AppPage.More]: '',
}

export function useAppNavigation() {
  const currentUrl = ref(location.href)
  const isMoreOpen = ref(false)
  const activeView = ref<View>('home')
  const searchQuery = ref('')
  /**
   * 刚点下、还没跳完的 Dock 项（第三百七十四轮）。点下去立刻按它高亮，
   * 不必等 `yt-navigate-finish`（单页跳转要 0.3~1 秒）或整页重载，点击的变色不会丢。
   */
  const pendingPage = ref<AppPage | null>(null)
  let pendingTimer: number | undefined

  function syncCurrentUrl() {
    pendingPage.value = null
    clearTimeout(pendingTimer)
    currentUrl.value = location.href
    // 如果 URL 是 /results，从 searchParams 中提取并同步搜索词至顶栏
    if (location.pathname === '/results') {
      const q = new URLSearchParams(location.search).get('search_query')
      if (q)
        searchQuery.value = q
    }
    activeView.value = 'home'
  }

  /**
   * 判断当前是否处于外壳透传态：
   * 恒为 true，透出下方 YouTube 原生流，由 BewlyTube 顶栏、侧栏与增强层无缝接管
   */
  const isShellActive = computed(() => true)

  /**
   * 判断某个页面与当前 URL 是否匹配
   */
  function isUrlMatchingPage(page: AppPage, url: string): boolean {
    try {
      const parsed = new URL(url)
      const pathname = parsed.pathname
      const list = parsed.searchParams.get('list')

      switch (page) {
        case AppPage.Home:
          return (pathname === '/' || pathname === '')
        case AppPage.Subscriptions:
          return pathname.startsWith('/feed/subscriptions') || pathname.startsWith('/feed/channels')
        case AppPage.Playlists:
          return pathname.startsWith('/feed/playlists')
        case AppPage.Liked:
          return list === 'LL'
        case AppPage.History:
          return pathname.startsWith('/feed/history')
        case AppPage.WatchLater:
          return list === 'WL'
        case AppPage.Downloads:
          return pathname.startsWith('/feed/downloads')
        default:
          return false
      }
    }
    catch {
      return false
    }
  }

  /**
   * 跳到 Dock 项对应的原生页面。
   *
   * 原先一律 `location.href = …` 整页重载：Dock 跟着重建，展开状态丢失、半隐藏的 Dock 直接缩回去。
   * 第三百七十四轮改为点原生侧栏入口，但播放页上没有侧栏入口，仍是整页重载。
   * 第三百七十五轮改为让 `ytd-app` 自己处理 `yt-navigate`（主世界转发，见 mainWorld.ts），
   * 任何页面出发都是原生单页跳转，外壳不重建。
   *
   * 兜底：页面上没有 `ytd-app`，或 4 秒内没跳到目标页，退回整页跳转。
   */
  function navigateTo(page: AppPage, targetUrl: string) {
    pendingPage.value = page
    clearTimeout(pendingTimer)

    if (!document.querySelector('ytd-app')) {
      location.href = targetUrl
      return
    }

    const { pathname, search } = new URL(targetUrl)
    document.documentElement.dataset.bwtNavigate = `${pathname}${search}`
    window.dispatchEvent(new CustomEvent('bwt-navigate'))
    pendingTimer = window.setTimeout(() => {
      if (pendingPage.value === page && !isUrlMatchingPage(page, location.href))
        location.href = targetUrl
    }, 4000)
  }

  /**
   * Dock 点击事件
   */
  function onDockSelect(key: string) {
    const page = key as AppPage

    // 点击「更多」（More）：切换面板开关
    if (page === AppPage.More) {
      isMoreOpen.value = !isMoreOpen.value
      return
    }

    // 点击其他项：关闭更多面板
    isMoreOpen.value = false

    // 点击「首页」（Home）：
    if (page === AppPage.Home) {
      if (location.pathname === '/' || location.pathname === '') {
        window.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }
      navigateTo(page, ORIGINAL_PAGE_URLS[AppPage.Home])
      return
    }

    // 点击其他原生项目（订阅、播放列表、喜欢、稍后观看、下载等）：直达原生地址
    const targetUrl = ORIGINAL_PAGE_URLS[page]
    if (!targetUrl)
      return

    if (isUrlMatchingPage(page, location.href)) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    navigateTo(page, targetUrl)
  }

  /**
   * 精准判定 Dock 各项高亮激活状态
   */
  function isDockItemActive(key: string): boolean {
    const page = key as AppPage

    if (page === AppPage.More)
      return isMoreOpen.value

    if (isMoreOpen.value)
      return false

    if (pendingPage.value)
      return page === pendingPage.value

    return isUrlMatchingPage(page, currentUrl.value)
  }

  function onAccountNavigate(view: 'subscriptions' | 'playlists') {
    const page = view === 'subscriptions' ? AppPage.Subscriptions : AppPage.Playlists
    const targetUrl = ORIGINAL_PAGE_URLS[page]
    if (targetUrl)
      location.href = targetUrl
  }

  function setupNavigationListeners() {
    onMounted(() => {
      syncCurrentUrl()
      window.addEventListener('yt-navigate-finish', syncCurrentUrl)
      window.addEventListener('popstate', syncCurrentUrl)
      window.addEventListener('hashchange', syncCurrentUrl)
    })

    onBeforeUnmount(() => {
      clearTimeout(pendingTimer)
      window.removeEventListener('yt-navigate-finish', syncCurrentUrl)
      window.removeEventListener('popstate', syncCurrentUrl)
      window.removeEventListener('hashchange', syncCurrentUrl)
    })
  }

  const isResultsPage = computed(() => {
    try {
      return new URL(currentUrl.value).pathname.startsWith('/results')
    }
    catch {
      return false
    }
  })

  return {
    activeView,
    currentUrl,
    isMoreOpen,
    isResultsPage,
    searchQuery,
    isShellActive,
    syncCurrentUrl,
    onDockSelect,
    isDockItemActive,
    onAccountNavigate,
    setupNavigationListeners,
  }
}
