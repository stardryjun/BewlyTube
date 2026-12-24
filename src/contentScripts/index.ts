import '~/styles'
import 'uno.css'

import { createApp, watch } from 'vue'
import browser from 'webextension-polyfill'

import { reapplyYoutubeTheme, releaseYoutubeTheme } from '~/composables/useDark'
import { BEWLYTUBE_MOUNTED, YOUTUBE_NAVIGATE_FINISH } from '~/constants/globalEvents'
import { settings } from '~/logic'
import { setupApp } from '~/logic/common-setup'
import RESET_CSS from '~/styles/reset.css?raw'
import {
  isFullTakeoverPage,
  isHomePage,
  isInIframe,
  isReportHistoryPage,
  isShellTakeoverPage,
} from '~/utils/main'

import { syncBrowseHeaderMarks } from './browseHeaderMarks'
import { observeBrowseSubtype, syncBrowseSubtypeMarks } from './browseSubtypeMarks'
import { setupChipWheelProxy } from './chipWheelProxy'
import { setupCommentSortLabel } from './commentSortLabel'
import { removeCustomCSS } from './customCSS'
import { removeCustomFont } from './customFont'
import { setupDropdownStyleFix } from './dropdownStyleFix'
import { applyFavicon, restoreFavicon } from './favicon'
import { setupFrameTheming } from './frameTheme'
import { setupHistoryAsideCover } from './historyAsideCover'
import { setupHistoryChannelLink } from './historyChannelLink'
import { setupLiveChatTheme } from './liveChatTheme'
import { setupNativeIconParts } from './nativeIconParts'
import { setupPlayButtonSwap } from './playButtonSwap'
import { setupPlaylistLayoutSwitch } from './playlistLayoutSwitch'
import { setupPlaylistSortBars } from './playlistSortBars'
import { consumeRestoreAfterReload, hideRestoreButton, showRestoreButton } from './restoreButton'
import { syncRichGridMarks } from './richGridMarks'
import { setupShelfArrowSync } from './shelfArrowSync'
import { isShellSwitchInFlight, playDepartureSwitch, playShellSwitch } from './shellSwitchMotion'
import { isTabPurgeTarget, purgeTabSliders, restoreTabSliders, setupTabSliderListeners, syncFeedPlaylistsChips } from './tabSliderGuard'
import { setupThumbnailToggleSync } from './thumbnailToggleSync'
import { setupUserBridge } from './userBridge'
import App from './views/App.vue'
import { setupWatchAskButton } from './watchAskButton'
import { setupWatchAutoplayGuard } from './watchAutoplayGuard'
import { setupWatchPlayerHeight } from './watchPlayerHeight'

setupUserBridge()
setupFrameTheming()
setupDropdownStyleFix()
setupThumbnailToggleSync()
setupShelfArrowSync()

const CONTAINER_ID = 'bewlytube'

/**
 * YouTube's own home feed containers, hidden while BewlyTube is mounted.
 *
 * ⚠️ 第二条**必须限定在首页的 `ytd-browse` 里面**。频道页（视频作者的个人主页）
 * 的信息流用的是同一个 `ytd-rich-grid-renderer` 标签，裸写会把它一起设成
 * `display: none`；而 YouTube 是 SPA，`ytd-browse` 在导航之间会被复用，
 * 于是从首页点进频道页时，那个 inline 样式跟着过去了，频道页的视频区一片空白
 * （用户第三十四轮反馈的 bug）。`main.scss` 里同名的 CSS 规则也做了同样的收窄。
 */
const NATIVE_HOME_SELECTORS = [
  'ytd-browse[page-subtype="home"]',
  'ytd-browse[page-subtype="home"] ytd-rich-grid-renderer',
]

/**
 * 「整页接管」用的类 —— YouTube 的 `ytd-app` 整个藏掉，内容全由我们画。
 *
 * ⚠️ 还有第二种接管：**`SHELL_CLASS`（`bewlytube-shell`）** —— 只藏 YouTube 的
 * 顶栏和左侧栏、把内容留着。它第五十三~九十六轮用在举报记录页上，第九十七轮删过一次，
 * **第一百零五轮为播放页取回来**。两种结构的分工：
 *
 * | | 整页接管（首页 / 举报记录） | 外壳接管（播放页） |
 * |---|---|---|
 * | `ytd-app` | 整个藏掉 | 只藏顶栏和左侧栏 |
 * | 内容 | **我们画**（从 DOM 读数据） | **留 YouTube 的** |
 * | 应用根 | 不透明 | **透明**（要让内容透出来） |
 * | ⚠️ 能不能播那个圆形裁剪动画 | 能 | **不能**（透明的根裁不出东西，见 `§9.59 ③`） |
 *
 * 播放页之所以**不能**用整页接管：播放器是 YouTube 的、必须留在原地，
 * 而它住在 `ytd-app` 里面 —— 藏掉 `ytd-app` 就等于藏掉播放器。
 * 详见 `docs/10 §9.67`。
 */
const DESIGN_CLASS = 'bewlytube-design'
const SHELL_CLASS = 'bewlytube-shell'

/**
 * 交还页面给 YouTube 时挂在应用根上的类（第五十九轮）。
 * 它只做一件事：**让我们的顶栏立刻让位** —— 不让它和 YouTube 刚恢复的顶栏叠在一起。
 * 详见 `playShellSwitch` 的 `toOriginal` 分支。
 */
const HANDBACK_CLASS = 'bewlytube-app--handback'

/**
 * 这一页只换壳（藏它的顶栏和左侧栏，内容留着）—— 播放页，以及"不接管"时的首页。
 *
 * ⚠️ 判据本身在 `utils/main.ts` —— **那份是唯一真源**（第一百二十六轮收拢）。
 * 这里只负责把设置读出来喂给它，**不要再往这个函数里加逻辑**：
 * 这个判据原来散在三份实现里（这里 / `App.vue` / `useDark.ts`），
 * 加「首页的不完全接管」时漏改了 `useDark.ts` 那份，
 * 出的就是仓库所有的人报的「深浅模式只能改 dock」。
 * 所以这里留一个薄包装只是为了少写 `settings.value.takeoverHomePage`——
 * 新代码请直接用导入的 `isShellTakeoverPage` / `isFullTakeoverPage`。
 */
function isShellPage() {
  return isShellTakeoverPage(settings.value.takeoverHomePage)
}

function isTargetPage() {
  return (isFullTakeoverPage(settings.value.takeoverHomePage) || isShellPage()) && !isInIframe()
}

/**
 * YouTube 的**产品介绍页**，不是"浏览 YouTube"的页面。
 *
 * 我们的入口挂在这些地方只是噪音 —— 用户是来看 Premium 卖点的，
 * 右下角蹲一个「回到 BewlyTube」没有任何意义
 * （仓库所有者第四十九轮：「更多页面里的除了举报记录的页面我觉得不需要 bewly 界面，
 * 所以右下角的快捷按钮可以没有」）。
 *
 * ⚠️ 举报记录（`/report_history`）**不在这个名单里**：它虽然也是"工具页"，
 * 但仓库所有者点名要留。音乐 / TV / Studio / Kids 是**别的域名**，
 * 下面的 `hostname` 判断已经把她们挡在外面了。
 */
const NO_RESTORE_BUTTON_PATHS = ['/premium']

function needsRestoreButton() {
  return !isInIframe()
    && location.hostname === 'www.youtube.com'
    && !NO_RESTORE_BUTTON_PATHS.some(p => location.pathname.startsWith(p))
}

/**
 * 这个页面能不能**原地**在 BewlyTube 和原版之间来回切。
 *
 * 可以 = 我们接管了它（整页接管或外壳接管）→ 切换只是翻一个设置、**不跳转**；
 * 不可以 = 频道页那些我们还没接管的 → 只能回首页
 * （那个 TODO 见 `showRestoreButton` 的点击处理）。
 */
function canTakeOverHere() {
  return isFullTakeoverPage(settings.value.takeoverHomePage) || isShellPage()
}

let app: ReturnType<typeof createApp> | null = null
let containerEl: HTMLElement | null = null

function hideNativeHome() {
  for (const selector of NATIVE_HOME_SELECTORS) {
    document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
      el.style.display = 'none'
    })
  }
}

function showNativeHome() {
  for (const selector of NATIVE_HOME_SELECTORS) {
    document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
      el.style.display = ''
    })
  }
}

/** 样式表最多加载几次才放弃 */
const STYLE_RETRY_LIMIT = 3
/**
 * 兜底超时：毫秒级秒开，杜绝白屏等待感。
 */
const STYLE_REVEAL_TIMEOUT = 250

/**
 * 把样式表挂进 shadow root，返回"到底加载成功了没有"。
 */
function attachStylesheet(shadow: ShadowRoot, before: Node): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let attempt = 0
    let checkTimer: number | null = null

    const finish = (ok: boolean) => {
      if (checkTimer) {
        window.clearInterval(checkTimer)
        checkTimer = null
      }
      resolve(ok)
    }

    const tryLoad = () => {
      attempt += 1
      const base = browser.runtime.getURL('dist/contentScripts/style.css')

      const link = document.createElement('link')
      link.setAttribute('rel', 'stylesheet')
      link.setAttribute('href', attempt > 1 ? `${base}?retry=${attempt}&t=${Date.now()}` : base)

      link.addEventListener('load', () => finish(true), { once: true })
      link.addEventListener('error', () => {
        link.remove()
        if (attempt < STYLE_RETRY_LIMIT) {
          setTimeout(tryLoad, 60 * attempt)
          return
        }
        finish(false)
      }, { once: true })

      shadow.insertBefore(link, before)

      // 实时与首帧检测 link.sheet，只要样式就绪毫秒级秒开
      if (link.sheet) {
        finish(true)
        return
      }

      requestAnimationFrame(() => {
        if (link.sheet)
          finish(true)
      })

      checkTimer = window.setInterval(() => {
        if (link.sheet)
          finish(true)
      }, 16)
    }

    tryLoad()
  })
}

/**
 * @param asOriginal 挂载时先按哪种状态套类。默认跟随当前设置；从原生页面点恢复按钮、应用还没挂着时
 * 传 `true`（第四百五十四轮）：先以「原生」状态挂上（容器隐藏、页面不动），等界面就绪再由调用方播切换动画。
 * @returns 界面可以显示（样式表就位或等到超时）时兑现；没有挂载时立即兑现 `false`。
 */
function mount(asOriginal = settings.value.useOriginalYouTubePage): Promise<boolean> {
  if (app || document.getElementById(CONTAINER_ID))
    return Promise.resolve(false)
  if (!isTargetPage())
    return Promise.resolve(false)

  const container = document.createElement('div')
  container.id = CONTAINER_ID

  // Shadow DOM 隔离 YouTube 原生样式：宿主文档通过 manifest.ts 仅注入 adapted.css（:root 令牌与原生页适配），
  // 此处通过 attachStylesheet 仅加载 style.css（:host(#bewlytube) 令牌、Vue 组件与 UnoCSS）。
  const shadowDOM = container.attachShadow({ mode: 'open' })

  const resetStyleEl = document.createElement('style')
  resetStyleEl.textContent = RESET_CSS
  shadowDOM.appendChild(resetStyleEl)

  const root = document.createElement('div')
  root.id = 'bewlytube-wrapper'
  root.className = 'bewlytube-wrapper'
  shadowDOM.appendChild(root)

  // 样式表要插在 root 前面（reset 之后、内容之前）—— 重试时也是插在同一个位置
  const styleReady = attachStylesheet(shadowDOM, root)

  container.style.opacity = '0'
  // Kept short on purpose: while the app is translucent YouTube would show through it
  container.style.transition = 'opacity 0.15s'

  // Mount immediately instead of waiting for <body>/DOMContentLoaded: YouTube's
  // DOMContentLoaded lands around ~1.9s, and until the app paints the user would be
  // staring at an empty background. The app is a fixed full-viewport overlay, so it can
  // live on <html> until <body> exists (and stays there afterwards — it is a sibling).
  const mountTarget = document.body ?? document.documentElement
  mountTarget.appendChild(container)
  containerEl = container
  // `applyOriginalPagePreference` already decides whether YouTube's own feed should be
  // hidden; calling `hideNativeHome()` here as well would re-hide it right after the user
  // asked for the original page — which is what made the native home load blank.
  applyOriginalPagePreference(asOriginal)

  app = createApp(App)
  setupApp(app)
  app.mount(root)

  // 样式表就位（或重试到底）之后再显示，避免闪一下没样式的界面。
  //
  // ⚠️ 原来这里的兜底是 `setTimeout(reveal, 300)` —— **它才是 bug 的另一半**：
  // 300ms 一到就把界面放出来了，哪怕样式表根本没加载上。宁可多等一会儿，
  // 也不能让用户看到一堆没有尺寸和圆角的裸图片。
  let revealed: (ok: boolean) => void = () => {}
  const ready = new Promise<boolean>((resolve) => {
    revealed = resolve
  })
  const reveal = () => {
    container.style.opacity = '1'
    revealed(true)
  }
  void styleReady.then((ok) => {
    if (!ok) {
      console.error(
        `[BewlyTube] 样式表重试 ${STYLE_RETRY_LIMIT} 次仍加载失败，界面会是没有样式的。`
        + '请到 chrome://extensions 重新加载扩展，然后刷新这个页面。',
      )
    }
    reveal()
  })
  setTimeout(reveal, STYLE_REVEAL_TIMEOUT)

  window.dispatchEvent(new CustomEvent(BEWLYTUBE_MOUNTED))
  return ready
}

function unmount() {
  restoreFavicon()
  removeCustomCSS()
  removeCustomFont()
  showNativeHome()
  document.documentElement.classList.remove(DESIGN_CLASS)
  document.getElementById(CONTAINER_ID)?.remove()
  containerEl = null
  app = null
}

/**
 * "Use YouTube's own home page" (settings): hand the page back to YouTube without
 * tearing the app down, so flipping the switch back is instant.
 */
function applyOriginalPagePreference(useOriginal: boolean) {
  // `isTargetPage()` is load-bearing. `DESIGN_CLASS` hides YouTube's entire app
  // (`html.bewlytube-design ytd-app { display: none }`), so adding it anywhere other
  // than the pages we have taken over blacks out those pages — which is exactly what made
  // video links open a blank page: the SPA kept the class from the home page, and
  // `applyOriginalPagePreference(false)` then re-added it on `/watch`.
  //
  // 接管页归 `useOriginal` 管 —— 仓库所有者第五十八轮明确：
  // 「很明显原生页我想的是**管全站**，要做动画」。第五十七轮我把它收窄成
  // "只管首页"，是理解错了，这里退回来。
  //
  // ⚠️ **两种接管要分开**（第一百零五轮恢复）：整页接管挂 `DESIGN_CLASS`、
  // 外壳接管（播放页）挂 `SHELL_CLASS`。挂错了的后果不对称 ——
  // `DESIGN_CLASS` 会把 `ytd-app` 整个藏掉，挂在播放页上就是**整页空白**（含播放器）。
  const takeover = isTargetPage() && !useOriginal
  const shell = takeover && isShellPage()

  if (containerEl)
    containerEl.style.display = takeover ? '' : 'none'
  document.documentElement.classList.toggle(DESIGN_CLASS, takeover && !shell)
  document.documentElement.classList.toggle(SHELL_CLASS, shell)
  document.documentElement.classList.toggle('bewlytube-original', !takeover)

  // 交还原生时把我们替 YouTube 挂的 dark / light 摘掉，让它回到自己的主题（第四百五十一轮）。
  // 之前只有导航时的 `syncTakeoverState` 会摘，在设置里拨开关（不导航）时一直留着
  if (shell)
    reapplyYoutubeTheme()
  else
    releaseYoutubeTheme()

  // `hideNativeHome()` sets an inline `display: none` on YouTube's own feed, and inline
  // styles outlive the class toggle — without restoring it the native page stays blank.
  if (takeover) {
    // ⚠️ **外壳接管不能藏它** —— 那一页要的正是"把 YouTube 的内容留着"，
    // 藏掉信息流等于把要显示的东西藏起来。
    //
    // ⚠️ 反过来，外壳接管还要**显式恢复一次**（第一百二十六轮）：
    // `hideNativeHome()` 设的是**内联**样式，而内联样式活得比类切换久 ——
    // 从整页接管切到不完全接管（改设置、**不刷新**）时，
    // 信息流身上还留着上一次的内联 `display: none`，首页照样是空的。
    if (shell)
      showNativeHome()
    else
      hideNativeHome()
    applyFavicon()
    hideRestoreButton()
  }
  else {
    showNativeHome()
    restoreFavicon()
    restoreTabSliders(() => containerEl)
    /**
     * ⚠️ 这个按钮**不只在首页**（仓库所有者第四十三轮：「从原版回到 bewly 的按钮只有
     * 首页有 —— 这不太对，其他 youtube 页面也该有」）。
     *
     * 之前只判断 `isTargetPage()`（＝首页且非 iframe），于是从首页点进一个视频之后
     * 就再也找不到回 BewlyTube 的入口了 —— 而"点进视频"恰恰是最常发生的动作。
     * 现在只要在"浏览 YouTube"的页面上就给这个入口，点它回首页。
     * 第四十九轮又收窄了一次：见 `needsRestoreButton()`。
     */
    if (needsRestoreButton()) {
      showRestoreButton({
        canTakeOverHere,
        onDeparture: () => {
          void playDepartureSwitch(() => containerEl)
        },
      })
    }
    else {
      hideRestoreButton()
    }
  }
}

let switchToken = 0

watch(() => settings.value.useOriginalYouTubePage, (useOriginal) => {
  const token = ++switchToken
  /**
   * ⚠️ **两种接管页都播这个动画**（第一百零七轮改回来）。
   *
   * 上一轮我把它关掉了，理由是「外壳页的应用根是透明的，圆裁不出东西；
   * 而且这一页是'内容不变、只有壳换人画'，正是 `§9.60` 判定不该用遮罩的场景」。
   * **那个判断只对举报记录页成立** —— 那一页换前换后内容一模一样。
   *
   * **播放页不一样：它的壳是真的会动**（我们的顶栏 + Dock 一起缩走 / 展开），
   * 所以圆有东西可裁，动画读起来就是"我们这一层被收走 / 送进来"。
   * 仓库所有人第一百零七轮报的正是「切换回原版没有遮罩动画了」。
   *
   * 动画期间怎么处理那两条顶栏，见 `playShellSwitch` 里两个分支各自的说明。
   */
  /**
   * ⚠️ 切回接管时应用可能**根本没挂着**（第四百五十二轮）：原生模式下每次导航
   * `syncTakeoverState` 都会 `unmount()`，而恢复按钮在可接管页面上只翻这个设置
   * （`wvyrmymr` 起）。以前这里默认应用还在 —— `playShellSwitch` 找不到应用根直接返回，
   * `applyOriginalPagePreference(false)` 只挂上接管类、把原生顶栏藏掉，结果整页没有顶栏也没有 Dock。
   * 应用不在就先挂载。
   *
   * 第四百五十四轮：上一轮这里挂载后直接套接管类、不播动画，仓库所有者报「原版主页刷新以后点 bewly 图标没有动画了」。
   * 现在先以原生状态挂上（`mount(true)`：容器隐藏、恢复按钮留着当动画起点），等样式表就位、
   * 应用根渲染出来，再走和应用一直挂着时同一条 `playShellSwitch` → `applyOriginalPagePreference`。
   */
  const prepare = !useOriginal && !app && isTargetPage()
    ? mount(true).then(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())))
    : Promise.resolve()
  const animate = isTargetPage()
  void prepare.then(() => {
    if (token !== switchToken)
      return
    return animate
      ? playShellSwitch(useOriginal, {
          getContainerEl: () => containerEl,
          isShellPage,
          designClass: DESIGN_CLASS,
          shellClass: SHELL_CLASS,
          handbackClass: HANDBACK_CLASS,
          showNativeHome,
          restoreFavicon,
          applyOriginalPagePreference,
        })
      : undefined
  }).then(() => {
    // A newer switch has taken over; let it do the committing
    if (token !== switchToken)
      return
    applyOriginalPagePreference(useOriginal)
  })
})

// The tab icon is built from the theme colour, so it has to follow the picker
watch(() => settings.value.themeColor, () => {
  if (!settings.value.useOriginalYouTubePage)
    applyFavicon()
})

/**
 * YouTube is a single-page app: in-app navigation does not reload the document,
 * so the takeover state has to be re-evaluated on every navigation.
 */
function syncTakeoverState() {
  // Toggle the class first: it is what hides the native page via CSS, so setting it
  // before the (async) mount keeps the native UI from flashing during navigation.
  //
  // ⚠️ **两种接管必须分清**（第五十四轮修过一次，第一百零五轮又回来）：
  // `DESIGN_CLASS` 的规则是 `ytd-app { display: none }` —— **整页藏掉**，
  // 挂在播放页上就是"连播放器一起没了"。
  const target = isTargetPage() && !settings.value.useOriginalYouTubePage
  const shell = target && isShellPage()
  document.documentElement.classList.toggle(DESIGN_CLASS, target && !shell)
  document.documentElement.classList.toggle(SHELL_CLASS, shell)
  document.documentElement.classList.toggle('bewlytube-original', !target)

  /**
   * 离开外壳接管的页面时，把我们替 YouTube 挂的主题属性摘掉。
   *
   * YouTube 是单页应用，导航**不重载文档** —— 属性会一路跟下去。
   * 不摘的话：在播放页上为配合浅色主题挂的 `<html light>`，
   * 会带到首页 / 频道页，把用户自己的深色 YouTube 强行变白。
   * 详见 `useDark.ts` 的 `releaseYoutubeTheme`。
   */
  // ⚠️ **两边都要管**（第一百一十二轮）：
  // 离开时把属性摘掉，**进入时也要重新挂一遍** —— 只摘不挂的话，
  // 从别的页面导航回播放页时 YouTube 的内容会留在它自己的主题上，
  // 而我们的界面已经切过去了，表现就是"只换了一半主题"。详见 `reapplyYoutubeTheme`。
  if (!shell)
    releaseYoutubeTheme()
  else
    reapplyYoutubeTheme()

  if (target)
    mount()
  else if (app)
    unmount()

  if (!target)
    restoreTabSliders(() => containerEl)

  // The user's "use YouTube's own home page" choice always has the final say
  applyOriginalPagePreference(settings.value.useOriginalYouTubePage)
}

/**
 * 「接管首页」开关一改，首页的形态就从整页接管变成外壳接管（或反过来），
 * 必须立刻重算一次 —— 否则用户得刷新页面才看得到效果。
 *
 * `syncTakeoverState` 末尾自己会调 `applyOriginalPagePreference`，所以这里不用再调。
 */
watch(() => settings.value.takeoverHomePage, () => {
  syncTakeoverState()
})

// Set the class synchronously at `document_start` (documentElement already exists),
// so the CSS rule hides YouTube's own chrome before its first paint.
// ⚠️ 同样要分清是哪种接管 —— 见 `syncTakeoverState` 里的说明。
if (isTargetPage()) {
  if (isShellPage())
    document.documentElement.classList.add(SHELL_CLASS)
  else
    document.documentElement.classList.add(DESIGN_CLASS)
}

/**
 * 页面形态的一行诊断。
 *
 * 内容脚本没法在开发机上跑 YouTube —— 出了"接管没生效"这类问题，
 * 唯一能查的就是浏览器控制台。这行只在**非首页**打印，不刷屏。
 */
if (!isHomePage()) {
  // eslint-disable-next-line no-console -- 这条就是给用户复制给我看的诊断信息
  console.info(
    '[BewlyTube] 页面形态',
    {
      path: location.pathname,
      isTargetPage: isTargetPage(),
      isReportHistoryPage: isReportHistoryPage(),
      useOriginalYouTubePage: settings.value.useOriginalYouTubePage,
    },
  )
}

syncTakeoverState()
void consumeRestoreAfterReload()

// 「后台标签页里打开的播放页先别出声」—— 只在真的命中条件时才做任何事，见那个文件的说明
setupWatchAutoplayGuard()
// 播放列表页排序选项铺在左侧卡片底部（第四百零九轮）
setupPlaylistSortBars()
setupPlaylistLayoutSwitch()
setupNativeIconParts()
setupCommentSortLabel()
setupWatchPlayerHeight()
setupWatchAskButton()
setupHistoryChannelLink()
setupHistoryAsideCover()
setupLiveChatTheme()
setupPlayButtonSwap()

window.addEventListener(YOUTUBE_NAVIGATE_FINISH, () => {
  syncTakeoverState()
  purgeTabSliders(() => containerEl)
  syncFeedPlaylistsChips()
})
window.addEventListener('yt-navigate-start', () => {
  syncTakeoverState()
  purgeTabSliders(() => containerEl)
  syncFeedPlaylistsChips()
})
window.addEventListener('popstate', () => {
  syncTakeoverState()
  purgeTabSliders(() => containerEl)
  syncFeedPlaylistsChips()
})

setupTabSliderListeners(() => containerEl)

// YouTube can re-render its feed after we mount; the class handles most of it,
// but inline styles are cleared here as a safety net for late renders.
//
// The `useOriginalYouTubePage` check is load-bearing: in original mode the app object still
// exists (it is only hidden), and without the guard this observer would keep re-hiding the
// native feed the user just asked to get back — the "original page is blank" bug.
// `shellSwitchInFlight` 是这次才补上的守卫。切换动画期间 `playShellSwitch` 会摘掉
// `DESIGN_CLASS`（要让原版页面在遮罩底下露出来），于是本观察者赖以判断的"是否接管中"
// 那一瞬间是假的 —— 它会在动画第 89ms 把 `showNativeHome()` 刚放出来的信息流又藏回去，
// 这就是「切回 BewlyTube 时原版页面视频区一片空白」的真正原因：
// 顶栏侧栏是 YouTube 自己渲染的不受影响，只有信息流被藏了。
//
// ⚠️ **`isFullTakeoverPage()` 这个守卫是第一百二十六轮补的 —— 不补就是首页内容全没了。**
// 本观察者的判据原来只有"我们挂载了没有"和"是不是原版模式"，**没区分是哪种接管**。
// 首页有了「不完全接管」之后，那一形态下 `<main>` 根本不渲染、**内容就是 YouTube 的信息流**，
// 而这里照样把它 `display: none` 掉；YouTube 是单页应用、DOM 一直在变，
// 于是观察者一次次触发、信息流一次次被藏 —— **首页永远是一片空白**。
let mutationRafId: number | null = null
const observer = new MutationObserver(() => {
  if (mutationRafId !== null)
    return
  mutationRafId = requestAnimationFrame(() => {
    mutationRafId = null
    // 页头特征标记（第五百四十七轮，替代 ytd-browse:has()）：在绘制前的同一帧里补上，页头挂载当帧即生效
    syncBrowseHeaderMarks()
    // 频道页纯短视频网格标记（第五百四十八轮，替代 ytd-rich-grid-renderer:not(:has(...))）
    syncRichGridMarks()
    // page-subtype 按值镜像成属性名（第五百五十四轮，让按页面区分的规则能被祖先布隆过滤器排除）：这里补新插入的 ytd-browse
    syncBrowseSubtypeMarks()
    // 仅在首页且开启全接管时，防备晚期渲染的原生 feed，绝不对全站执行沉重 DOM 遍历
    if (app && !isShellSwitchInFlight() && isHomePage() && isFullTakeoverPage(settings.value.takeoverHomePage) && !settings.value.useOriginalYouTubePage)
      hideNativeHome()
    if (location.pathname === '/feed/playlists')
      syncFeedPlaylistsChips()
  })
})
observer.observe(document.documentElement, { childList: true, subtree: true })
// 已有 ytd-browse 改 page-subtype 时在微任务里同步，不等下一帧
syncBrowseSubtypeMarks()
observeBrowseSubtype(document.documentElement)
if (isTabPurgeTarget())
  purgeTabSliders(() => containerEl)

setupChipWheelProxy()
