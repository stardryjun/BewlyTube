import { settings } from '~/logic'
import { isNativeHandback, isShellTakeoverPage } from '~/utils/main'

/**
 * 我们替 YouTube 挂 `<html light>` 时留下的标记。
 *
 * 为什么需要它：YouTube **自己本来就会挂 `dark`**（设备深色时 `/watch` 上实测有），
 * 所以不能靠"有没有 `dark`"判断是谁干的。`light` 在我们查过的页面上
 * YouTube 都没挂过，但万一它哪天开始自己管这个属性，
 * 有这个标记才不会把**它自己的** `light` 误删掉。
 */
const YOUTUBE_THEME_MARKER = 'bwt-forced-theme'

/**
 * 按我们的主题设置 YouTube 自己的明暗。**只挂 / 摘属性，不碰它的 CSS 变量。**
 *
 * - 要浅色 → 挂 `light`（YouTube 自带的浅色开关，117 个变量）
 * - 要深色 → 摘掉我们挂的 `light`，**并显式补上 `dark`**
 *
 * ⚠️ **必须显式挂 `dark`，不能只摘 `light`**（第八十三轮修的真 bug，仓库所有人当时
 * 报的是「深浅交替只改了 dock 栏的颜色」）。实测：挂着 `light` 时页面底色 `#fff`，
 * **只摘掉 `light` 之后还是 `#fff`** ——「摘掉 `light` 就会回落到深色」这个假设是错的，
 * 这一页的基色是浅的。
 *
 * ⚠️ **这一对函数第九十七轮删过一次**（当时唯一的使用者举报记录页改成了整页接管，
 * 那一页每一个像素都归我们画，没有东西需要同步）。**第一百零五轮为播放页取回来** ——
 * 播放页是「外壳接管」：YouTube 的播放器 / 评论 / 推荐**留着可见**，
 * 那部分的配色归它自己管，它跟的是自己的**设备主题**（＝系统），不跟我们的
 * `settings.theme`。不同步的话，我们浅色 + 系统深色时，中间那一大块会是纯黑的。
 *
 * 完整推导（为什么就是这两个属性、117 个变量怎么数的）留在 `docs/10 §9.51`；
 * **为什么必须挂两层元素**留在下面 `youtubeThemeTargets` 的注释里（第一百一十一轮）。
 */
/**
 * 我们替 YouTube 挂主题属性的地方。
 *
 * ⚠️ **`ytd-app` 这一层不是可选项**（第一百一十一轮实测，修的是仓库所有人报的
 * 「深色下评论区的作者名胶囊白底白字」）。原委：
 *
 * YouTube 用 `[dark]` / `[light]` 两个属性选择器切换令牌，其中有一条是
 * `:root:root { --t6216186c28b3834b: #f1f1f1 }` —— **声明在根元素自己身上**（特异性 0,2,0）。
 * 而 `[dark] { --t6216186c28b3834b: #0f0f0f }` 特异性只有 0,1,0。
 * 两条都是给「上传者评论的那个作者名胶囊」用的：
 *   · 底色（`--tffc2fd3a644f6275`）**没有** `:root:root` 版本 → 翻得动；
 *   · 文字色（`--t6216186c28b3834b`）**有** → 被 `:root:root` 永远钉在 `#f1f1f1`。
 * 浅色下恰好是「黑底白字」，看着没错；深色下底色翻成 `#f1f1f1`，文字却还是 `#f1f1f1`
 * —— **白底白字，什么也看不见。**
 *
 * 破解的关键在于 **CSS 自定义属性是继承的**：`[dark]` 只要声明在**后代**元素上，
 * 它就是那个子树上离得最近的定义，压得过根元素上的 `:root:root`。
 * 实测四种挂法：
 *
 * | 属性挂在哪 | 名字色变量 | 胶囊底色 | 结果 |
 * |---|---|---|---|
 * | 只有 `html[dark]`（**改之前我们就是这么干的**） | `#f1f1f1` | `#f1f1f1` | ❌ 白底白字 |
 * | `body[dark]` | `#0f0f0f` | `#f1f1f1` | ✅ |
 * | `ytd-app[dark]` | `#0f0f0f` | `#f1f1f1` | ✅ |
 * | `html[dark]` + `ytd-app[dark]` | `#0f0f0f` | `#f1f1f1` | ✅ |
 *
 * 取 `ytd-app` 而不是 `body`：它正好是 YouTube 内容的根，作用范围只圈住 YouTube 自己
 * 那棵树，碰不到我们挂在 `body` 上的宿主 `#bewlytube`。
 * `:root:root` 一共只压了 6 个变量、其中 4 个和 `[dark]` 冲突，**影响面是有界的**。
 *
 * ⚠️ 这里没有任何哈希名 —— 我们只是**把同一个公开属性多挂一层**，
 * 走的是 YouTube 自己的机制。哪天它修了这条特异性、或者改名，这段也只是变得多余，
 * **不会反过来弄坏什么**。
 */
function youtubeThemeTargets(): HTMLElement[] {
  const targets: HTMLElement[] = [document.documentElement]
  const app = document.querySelector<HTMLElement>('ytd-app')
  if (app)
    targets.push(app)
  return targets
}

/**
 * 当前我们要求 YouTube 处于哪个主题；`releaseYoutubeTheme` 会把它清空。
 * 只给下面那段"补挂"用 —— 见 `scheduleYoutubeThemeRetry`。
 */
let youtubeThemeWanted: 'dark' | 'light' | null = null
let youtubeThemeRetryTimer: ReturnType<typeof setTimeout> | null = null
let youtubeThemeRetryLeft = 0
/** 补挂的节奏：每 250ms 试一次，最多 40 次（约 10 秒）。 */
const YOUTUBE_THEME_RETRY_MS = 250
const YOUTUBE_THEME_RETRY_MAX = 40

function writeYoutubeTheme() {
  const wanted = youtubeThemeWanted
  if (!wanted)
    return

  // 先把**上一次我们自己加的那个**撤掉，别越堆越多
  for (const el of youtubeThemeTargets()) {
    const previous = el.getAttribute(YOUTUBE_THEME_MARKER)
    if (previous === 'dark')
      el.removeAttribute('dark')
    else if (previous === 'light')
      el.removeAttribute('light')
    el.removeAttribute(YOUTUBE_THEME_MARKER)
  }

  for (const el of youtubeThemeTargets()) {
    // 深色显式挂 `dark`（第八十三轮的结论：只摘 `light` 回不到深色）；
    // 浅色挂 `light` 就够：它在样式表里排在 `[dark]` 后面，压得过它。
    el.setAttribute(wanted, '')
    el.setAttribute(YOUTUBE_THEME_MARKER, wanted)
  }
}

/**
 * `ytd-app` 还没生出来时，隔一会儿再挂一次。
 *
 * ⚠️ **这段是必须的**：我们挂在 `document_start`（`index.ts` 的 `mount()` 有说明，
 * 不等 `DOMContentLoaded` —— YouTube 那个要等到约 1.9 秒），而 `ytd-app` 是
 * YouTube 自己的 JS 建出来的。也就是说**首次进入播放页时它一定还不存在**。
 * 少了这段，修好的毛病会变成"刷新之后照旧、手动切一次主题才好"。
 *
 * ⚠️ **用 `setTimeout` 而不是 `requestAnimationFrame`** —— 第一百零八轮的教训：
 * rAF 在后台标签页不触发，等它等于把功能挂死。`setTimeout` 有上限、会自己停。
 */
function scheduleYoutubeThemeRetry() {
  if (youtubeThemeRetryTimer || youtubeThemeRetryLeft >= YOUTUBE_THEME_RETRY_MAX)
    return
  youtubeThemeRetryTimer = setTimeout(() => {
    youtubeThemeRetryTimer = null
    youtubeThemeRetryLeft++
    writeYoutubeTheme()
    const app = document.querySelector<HTMLElement>('ytd-app')
    if (!app || app.getAttribute(YOUTUBE_THEME_MARKER) !== youtubeThemeWanted)
      scheduleYoutubeThemeRetry()
  }, YOUTUBE_THEME_RETRY_MS)
}

function applyYoutubeTheme(dark: boolean) {
  youtubeThemeWanted = dark ? 'dark' : 'light'
  youtubeThemeRetryLeft = 0
  writeYoutubeTheme()

  const app = document.querySelector<HTMLElement>('ytd-app')
  if (!app || app.getAttribute(YOUTUBE_THEME_MARKER) !== youtubeThemeWanted)
    scheduleYoutubeThemeRetry()
}

/**
 * 离开外壳接管的页面时调用：把我们替 YouTube 挂的属性摘掉。
 *
 * ⚠️ **不做这一步会漏到别的页面上**：YouTube 是单页应用，导航不重载文档，
 * 属性会跟着走 —— 播放页上为了配合浅色主题挂的 `light`，
 * 会一路带到首页 / 频道页，把用户自己的深色 YouTube 强行变白。
 */
/**
 * 当前解析出来的应用主题。**由 `useDark()` 里一个 watcher 维护**。
 *
 * 存这一份是为了让**拿不到 composable 作用域**的地方（`index.ts` 的
 * `syncTakeoverState`）也能问"现在该给 YouTube 用哪个主题"。
 * 初始 `null` = 还没解析过（`useDark()` 还没跑），这时谁都不许动 YouTube 的属性。
 */
let resolvedAppTheme: 'dark' | 'light' | null = null

/**
 * **进入外壳接管页时**，把当前主题重新挂给 YouTube 一次。
 *
 * ⚠️ **不补这一步，播放页会「只换了一半主题」**（第一百一十二轮实测，
 * 修的是仓库所有人报的「深浅切换以后有一部分页面没有切换，一般一刷新就好」）。
 *
 * 原委：我们替 YouTube 挂 `dark` / `light` 属性是**两条独立的路径** ——
 *   · 我们自己的界面跟 `settings.theme`（`--bwt-*` 令牌）；
 *   · YouTube 的播放器 / 评论 / 推荐跟 `<html>` + `<ytd-app>` 上的属性。
 * 而属性只在**主题发生变化**时挂（`useDark` 里的 watcher）。
 * YouTube 又是单页应用、导航不重载文档 —— 于是：
 *
 * 1. 在**别的**页面切深浅 → 那一下只改了首页自己的令牌；播放页还没进，属性没挂；
 * 2. 或者从播放页走开（`syncTakeoverState` 会调 `releaseYoutubeTheme()` **把属性摘掉**）
 *    再回来 —— **进入时什么都没有补**。
 *
 * 两条路都会让播放页的 YouTube 内容按**它自己**的主题画（跟的是系统），
 * 而我们的顶栏 / Dock 按**我们的设置**画。**两部分对不上**，
 * 而且不会自己好 —— 直到下一次切主题、或者刷新页面
 * （刷新时 `useDark` 的 `immediate` watcher 会在播放页上重新挂一遍）。
 *
 * **所以它只在"我们的主题 ≠ 系统主题"时才看得见** —— 这就是仓库所有人说的"有时候"。
 */
export function reapplyYoutubeTheme() {
  // 交还原生时 YouTube 用它自己的主题（第四百五十一轮）
  if (!resolvedAppTheme || isNativeHandback())
    return
  applyYoutubeTheme(resolvedAppTheme === 'dark')
}

export function releaseYoutubeTheme() {
  // 先叫停可能还在跑的补挂，否则它会把刚摘掉的东西又挂回去
  youtubeThemeWanted = null
  if (youtubeThemeRetryTimer) {
    clearTimeout(youtubeThemeRetryTimer)
    youtubeThemeRetryTimer = null
  }

  // 挂在哪几个元素上、为什么是这几个，见 `youtubeThemeTargets` 的注释
  for (const el of youtubeThemeTargets()) {
    const forced = el.getAttribute(YOUTUBE_THEME_MARKER)
    if (!forced)
      continue
    // **只摘我们自己加的那一个** —— 另一个可能是 YouTube 自己的状态，别动它
    if (forced === 'dark')
      el.removeAttribute('dark')
    else
      el.removeAttribute('light')
    el.removeAttribute(YOUTUBE_THEME_MARKER)
  }
}

/**
 * 把页面上**别人的**「独立快照」临时取消掉，返回一个还原函数。
 *
 * ── 为什么需要它（第一百一十轮实测的根因）──────────────────────────────
 *
 * 修的是仓库所有者报的「**深浅切换的时候 Dock 被视频挡住**」。
 *
 * View Transition 拍快照的规则是：**有 `view-transition-name` 的元素各拍一张**，
 * 剩下的全部并进 `root` 那一张总快照。而这些快照**不是平铺的** ——
 * `root` 排在伪元素树的第一位，**其余命名快照按元素在文档里的顺序叠在它上面**。
 *
 * YouTube 给自己的三块内容都起了名字，同一页上实测到的快照几何：
 *
 *   | 快照 | 来源元素 | 位置 / 尺寸 |
 *   |---|---|---|
 *   | `player-resize` | `div#player-container` | (26, 76) 起 1027 × 577 |
 *   | `metadata` | `div#below` | (26, 665) 起 1027 × 860 |
 *   | `secondary-column` | `div#secondary` | (1068, 64) 起 427 × 4083 |
 *
 * 前两张合起来把 **x ≥ 26 的整条左半屏从上到下糊死**。而我们的 Dock 在 x 12~68 ——
 * 只有 12~26 那 **14px** 露在外面，其余全被压住。这就是"被视频挡住"的真身。
 *
 * ── 为什么不是「也给我们的浮层起个名字反压回去」──────────────────────
 *
 * **试过，做不到**（同一轮实测）：`view-transition-name` 写在 **shadow 树里**的元素上
 * **根本不生成快照**。
 *   · 内联写上去之后 `getComputedStyle(dock).viewTransitionName` 读出来就是 `bwt-dock`
 *     —— 属性确实生效了；
 *   · 但 `::view-transition-group(bwt-dock)` **不存在**（对照读数是 `width: auto`）；
 *   · 对照组：同样一句内联属性写在 **light DOM** 的一个方块上，快照 200 × 120 @ (300, 300)
 *     正常生成。
 * 宿主 `#bewlytube` 倒是能生成（它在 light DOM），但它自身高度是 0，快照是张空图。
 *
 * ⚠️ 也就是说 `main.scss` 里那条 `html.bewlytube-shell .dock { view-transition-name: bwt-dock }`
 * **两个层面都不成立**：选择器跨不过 shadow 边界，就算跨过去了也生不出快照。
 *
 * ── 所以改成从源头处理 ──────────────────────────────────────────────
 *
 * 切换期间把别人的名字**全部临时抹成 `none`**，整页就只剩 `root` 一张快照，
 * 我们的浮层和 YouTube 的内容回到同一张图里，层叠关系就是我们平时那套（正常的）。
 * 圆形裁剪动画挂在 `::view-transition-new(root)` 上，**完全不受影响** ——
 * 仓库所有人明确要求过不要为这个放弃圆形动画。
 *
 * ⚠️ 用 `!important` 写内联，是因为对方的名字可能来自它自己的样式表。
 * ⚠️ 只有**有东西可见**时才扫：整页接管的页面上 `ytd-app` 整个是 `display: none`
 * （`main.scss` 里那条），里面的元素不进渲染树、也拍不出快照，扫了纯属浪费。
 * 实测全表扫描约 49ms（6278 个元素），能省则省。
 */
function suppressForeignSnapshots(): () => void {
  const ytdApp = document.querySelector('ytd-app')
  if (!ytdApp || getComputedStyle(ytdApp).display === 'none')
    return () => {}

  // 绝不在全树 querySelectorAll('*') 并逐个调用 getComputedStyle（重排灾难！）；
  // 采用临时高优先级样式标签压制所有非 root 元素的 view-transition-name 快照，0 毫秒性能开销！
  const styleEl = document.createElement('style')
  styleEl.setAttribute('data-bwt-temp', 'suppress-foreign-snapshots')
  styleEl.textContent = `
    *:not(:root) {
      view-transition-name: none !important;
    }
  `
  document.head.appendChild(styleEl)

  let restored = false
  return () => {
    if (restored)
      return
    restored = true
    styleEl.remove()
  }
}

/** `visibilitychange` 监听是否已挂上（`useDark()` 可能被调用多次，重复挂会叠加） */
let visibilityHookInstalled = false

/** 正被 `nudgePadding` 临时撑开、尚未还原的元素（模块级，多个 useDark 实例共享） */
const nudged = new WeakSet<HTMLElement>()

const isThemeSwitching = ref(false)

/**
 * 系统是否深色（第四百一十四轮由 vueuse `usePreferredDark()` 改为模块级自管）。
 *
 * 为什么不再用 `usePreferredDark()`：它在媒体查询 `change` 时**立刻**改值，页面跟着瞬间换色，
 * 没有机会把这次变化放进 `startViewTransition` 的回调里做圆形扩散遮罩。
 * 现在由下面 `useDark()` 里唯一一个 `change` 监听决定什么时候写入：
 * 外壳主题为「跟随系统」且可以做动画时，在 View Transition 回调里写；否则直接写。
 * 模块级共享，多处 `useDark()` 读到的是同一个值。
 */
const SYSTEM_DARK_QUERY = '(prefers-color-scheme: dark)'
const systemPrefersDark = ref(typeof window !== 'undefined' && window.matchMedia(SYSTEM_DARK_QUERY).matches)

/** 系统深浅 `change` 监听是否已挂上（同 `visibilityHookInstalled`，只挂一次） */
let systemSchemeHookInstalled = false

export function useDark() {
  const isPreferredDark = systemPrefersDark
  const currentSystemColorScheme = computed(() => isPreferredDark.value ? 'dark' : 'light')
  /**
   * ⚠️ **方案 A 已撤销**（第六十一轮做，第六十五轮撤）—— 留个记号，别再想它。
   *
   * A 是"外壳接管页的壳跟系统走、不跟 `settings.theme`"（为了消灭
   * 「浅色玻璃控件浮在纯黑内容上」）。代价是**那一页的主题开关彻底失效**
   * —— 点了什么都不发生（实测：`html` 类名、`dark` 属性、两边底色、按钮文案全不动）。
   * 仓库所有者判定不可接受：「这下举报页面的深浅切换彻底坏了」。
   *
   * **教训（仍然通用）**：用户显式设了主题，"为了配色协调而忽略它"的聪明办法
   * 一律不成立。当时之所以要纠结，是因为外壳页上有**一半颜色不归我们管**
   * （YouTube 渲染的那部分）—— 第九十七轮整页接管之后，这一页上
   * **没有一块颜色不归我们管**，纠结的前提消失了。
   * 来龙去脉见 `docs/10 §9.50`、`§9.51`。
   */
  const currentAppColorScheme = computed((): 'dark' | 'light' => {
    return settings.value.theme !== 'auto'
      ? settings.value.theme
      : currentSystemColorScheme.value
  })
  const isDark = computed(() => currentAppColorScheme.value === 'dark')

  // 把解析出来的主题留给 `reapplyYoutubeTheme()`（它在 composable 作用域之外）——
  // 为什么需要它，见那个函数的注释。
  watch(isDark, (v) => {
    resolvedAppTheme = v ? 'dark' : 'light'
  }, { immediate: true })

  // Watch for changes in the 'settings.value.theme' variable and add the 'dark' class to the 'mainApp' element
  // to prevent some Unocss dark-specific styles from failing to take effect
  watch(
    () => [settings.value.theme, isPreferredDark.value],
    () => {
      setAppAppearance()
    },
    { immediate: true },
  )

  /**
   * 把 **YouTube 自己**的明暗一起切过去。
   *
   * 为什么非做不可：上面那些 `class="dark"` 是**我们自己的**开关，只驱动 `--bwt-*` 令牌。
   * 而「外壳接管」的页面上 YouTube 的内容**留着可见**
   * （`SHELL_CLASS` 只藏它的顶栏和左侧栏）—— 播放器 / 评论 / 推荐是它渲染的，
   * 那部分跟的是 YouTube 自己的主题，它认的是 `<html>` 上的属性，不是 class。
   *
   * ⚠️ **只在「外壳接管」的页面上做**。整页接管的页面（首页 / 举报记录）上
   * `ytd-app` 整个是隐藏的，切不切无所谓；而「使用 YouTube 原版」开着时，
   * 用户要的正是 YouTube 自己的样子，那时去改它的主题是越权。
   *
   * 🚨 **守卫必须是 `isShellTakeoverPage`，不能是 `isWatchPage`**（第一百二十六轮）。
   *
   * 这里原来是 `if (!isWatchPage()) return` —— 第一百零五轮写的，那时只有播放页是外壳接管。
   * 第一百二十五轮给首页加了第二种形态（不完全接管）之后这条没跟着改，后果是：
   * **首页上点明暗按钮，我们自己的 `.dark` 类变了（顶栏和 Dock 跟着变），
   * 而 YouTube 那一大片信息流一动不动** —— 仓库所有人报的「深浅模式只能改 dock」，
   * 半深半浅比原来更糟。
   *
   * ⚠️ 顺带记一笔**实测结论**（第一百二十六轮，同一页面上翻属性对照）：
   * YouTube 的渲染**跟得上**属性变化 —— 把 `<html dark>` 换成 `<html light>`、
   * 同时给 `ytd-app` 也换一份，整片信息流（背景 / 文字 / chips）**当帧就变**，
   * 计算样式与像素一致，**不存在"陈旧光栅"**。所以这条路径只要判据对了就能用，
   * 不需要刷新页面，也不需要别的补丁。
   */
  function setYoutubeDark(on: boolean) {
    if (!isShellTakeoverPage(settings.value.takeoverHomePage) || isNativeHandback())
      return
    applyYoutubeTheme(on)
  }

  /**
   * Watch for changes in the 'settings.value.theme' variable and add the 'dark' class to the 'mainApp' element
   * to prevent some Unocss dark-specific styles from failing to take effect
   */
  function setAppAppearance() {
    /**
     * 标记「主题已经解析过了」。`main.scss` 里那条 `@media (prefers-color-scheme: dark)`
     * 兜底规则靠这个类把自己关掉 —— 它只在**应用挂载之前**那个窗口里该生效，
     * 挂载之后一切以解析出来的主题为准。
     *
     * 不这样做的话：用户的系统和应用主题不一致时（比如系统深色 + 应用浅色），
     * 那条 media 规则会一直盖着正式那条，页面底色永远是兜底值而不是 `--bwt-homepage-bg`
     * —— 仓库所有者第五十八轮报的「深浅转换不对」里有它一份。
     */
    document.documentElement.classList.add('bwt-theme-resolved')

    // 先把 YouTube 自己的暗色切过去（原因见 `setYoutubeDark` 的注释）
    setYoutubeDark(isDark.value)

    if (isDark.value) {
      document.querySelector('#bewlytube')?.classList.add('dark')
      document.documentElement.classList.add('dark')
      nextTick(() => {
        document.body?.classList.add('dark')
      })
    }
    else {
      document.querySelector('#bewlytube')?.classList?.remove('dark')
      document.documentElement.classList.remove('dark')
      nextTick(() => {
        document.body?.classList.remove('dark')
      })
    }

    refreshGlassTextures()
  }

  /**
   * 主题一变，**强制重建应用里所有毛玻璃的采样纹理**（第一百二十九轮）。
   *
   * 🚨 **不调它会出现什么**（仓库所有人第一百二十九轮的报障）：
   * 深浅切换之后，顶栏 / Dock 那块玻璃**还是旧主题的颜色** ——
   * 浅色页面上一块深色（他形容成"黑块"），深色页面上一条浅色。
   * 而且那块颜色会**跟着 pin / unpin 动**。
   *
   * **实测确认的机制**（同一页面上做的对照，证据见 `docs/10 §9.90`）：
   *   · 切换后**计算样式全是对的** —— 全部 `--bwt-*` 令牌、`ytd-app` 背景、
   *     连 Dock 自己的 `background: rgba(255,255,255,0.14)` 都是新的；
   *   · 但画出来是旧主题的颜色 —— 因为毛玻璃**自己不画颜色，显示的是采样到的背后内容**，
   *     而那份采样是旧的；
   *   · 把 `backdrop-filter` 关掉 → **立刻显示正确的颜色**（说明背后的像素是新的）。
   *
   * **为什么"跟着 pin / unpin 动"**：采样区域**就是元素的边界盒**，尺寸一变采样区域跟着变
   * —— 所以那块旧颜色的大小和位置也跟着变。这是这一条最硬的证据：
   * 换成 YouTube 自己的合成层不会长这样。
   *
   * ## ⚠️ 为什么是"扰动尺寸"而不是"关掉再打开毛玻璃"
   *
   * **先试的是后者，没用**（这是本轮踩的坑，写在这儿免得再走一遍）：
   * 往影子根里插一条 `*{backdrop-filter:none}`、跨两帧再摘掉 ——
   * 实测**纹理没有重建**，摘下之后又采回旧的那份。
   * 原因：**`backdrop-filter` 的值变化只影响绘制（paint），不会让采样纹理失效**。
   *
   * 有用的是**布局（layout）级别的变化** —— 实测（同一个陈旧页面上做的对照）：
   *   · 给 Dock 的 `padding-bottom` 加 1px、隔一帧还原 → **Dock 立刻恢复正确颜色**；
   *   · 再给顶栏的 `padding-top` 同样来一次 → **顶栏也恢复正确**。
   * 尺寸变了，采样区域就必须重新生成，纹理于是拿到当前的颜色。
   *
   * ⚠️ **只扫影子根不是偷懒**：我们的毛玻璃元素（顶栏 / Dock / 设置面板）全在里面，
   * 外面是 YouTube 的页面 —— 那条 `*` 查询**不能**漏到文档里去。
   *
   * ⚠️ **代价**：那一帧里每个玻璃元素会往右多 1px 的 padding，元素内部内容挪一个像素。
   * 一帧（约 16ms）、且只在主题切换的那一刻发生 —— 那时页面本来就在大变。
   * 这个代价远小于"留一块错误颜色直到刷新"。
   */
  function refreshGlassTextures() {
    const shadowRoot = document.getElementById('bewlytube')?.shadowRoot
    // 交还原生时我们的玻璃不显示，也不去扰动 YouTube 的容器（第四百五十一轮）
    if (!shadowRoot || isNativeHandback())
      return

    /**
     * ⚠️ **必须推迟一帧再做，不能在调用点同步做**（第一百三十轮修的回归）。
     *
     * 这个函数是由 `setAppAppearance()` 调的，而 `setAppAppearance()` 会跑在
     * **`startViewTransition` 的更新回调里**。在那儿同步改布局的后果是：
     * 浏览器要等回调返回才能拍"新"快照，而改布局把这一刻**推迟了** ——
     * 仓库所有人第一百三十轮报的「**视频页更改深浅，视频会卡一帧**」就是它。
     *
     * 推迟一帧之后：快照已经拍完，屏幕上显示的是快照伪元素，
     * **这一帧的 1px 扰动根本看不见**，同时也不再阻塞快照拍摄。
     * （跨标签页同步那条路没有 View Transition，推迟一帧同样只是让它晚 16ms 生效。）
     */
    requestAnimationFrame(() => {
      /**
       * ## 第一步：先让 **YouTube 自己的容器**重绘（第一百三十二轮）
       *
       * 仓库所有人第一百三十二轮批准了这条路：「我觉得你的第一个方案可以试一试」。
       *
       * ⚠️ **为什么要多做这一步**：我们的玻璃采样的是**背后的内容**，
       * 而播放页上顶栏背后是 **YouTube 的播放器合成层** —— 那份纹理本身可能就没更新。
       * 那种情况下，**怎么重新采样我们的玻璃都没用**（采的对象是旧的）。
       *
       * 这就是第一百二十九轮那个修法"对 Dock 有效、对顶栏无效"的原因：
       *   · Dock 在屏幕最左，背后是**页面背景** —— 那份是新的；
       *   · 顶栏横跨全宽，背后是**播放器** —— 那份是旧的。
       * 证据与推导见 `docs/10 §9.92 三`。
       *
       * 手段和对自己元素做的一样：给容器加 1px 的 `padding-left`，跨一帧再还原 ——
       * **布局变了它就必须重新光栅化**。两个标签都是 YouTube 公开的页面容器，
       * 我们对它们本来就有 CSS 规则（让位那三条），不算新增依赖。
       */
      /**
       * 🎯 **`#cinematics` 就是那个"黑框"**（第一百三十八轮查实的）。
       *
       * 它是 **YouTube 自己的环境光层**（ambient mode）—— 实测：
       * `#cinematics` 的盒子 = `#movie_player` 的盒子（735×240），而 `video` 只有 427 宽，
       * 两侧各 154px 是视频撑不满播放器留下的黑边。所以那一块黑色**是两个矩形**：
       * 一个是播放器黑边、另一个是这一层。
       *
       * 它满足仓库所有人描述的**每一条**：
       *   · 「**反射视频的光**」—— 它本来就跟着画面变色（像毛玻璃，但不是我们的）；
       *   · 「在**视频内容下方、黑边之上**」—— z-index 排在 `html5-video-container`(10) 之下；
       *   · 「**钉死在那、不跟着滚**」—— 播放页滚动时 YouTube 会把播放器**吸顶**；
       *   · 「窄屏时居中」「随窗口大小变」—— 它跟着播放器走；
       *   · 「**关掉液态玻璃还在反光**」—— 它压根不是我们的层。
       *
       * 它出问题的原因和别的合成层一样：**主题切换后没有重新光栅化**，
       * 于是停在旧主题的颜色上（深色主题下它是暗的 → 浅色页面上就是一块"黑框"）。
       * ⚠️ 环境光层已在 main.scss 中通过 CSS 在浅色模式下强制隐藏，此处不再对其进行内联扰动。
       */
      const youtubeTargets = Array.from(
        document.querySelectorAll<HTMLElement>('ytd-watch-flexy, ytd-browse'),
      )
      const restoreYoutube = nudgePadding(youtubeTargets, 'paddingLeft')

      requestAnimationFrame(() => {
        /**
         * ## 第二步：YouTube 已经画过一帧了，现在轮到我方的玻璃重新采样
         *
         * ⚠️ **顺序不能反、也不能合成一帧**：玻璃采的是"背后已经画好的东西"，
         * 必须等 YouTube 那一帧真的提交之后再去动它，否则采到的还是旧内容。
         * 所以是三层 rAF（扰动 YouTube → 扰动玻璃 → 一起还原）。
         */
        const SHADOW_GLASS_SELECTOR = [
          '.bwt-nav',
          '.bwt-panel',
          '.search-overlay__scrim',
          '.search-bar__field',
          '.search-bar__dropdown',
          '.top-bar__btn',
          '.top-bar__popover',
          '.dock-actions__btn',
          '.settings__backdrop',
          '.select__trigger',
          '.select__menu',
          '.more-container',
          '[data-bwt-glass]',
        ].join(', ')
        const glasses: HTMLElement[] = []
        // 第 539 轮实测：全树 querySelectorAll('*') 遍历 191～277 个节点读 getComputedStyle 需 2.3～9.4ms，
        // 改为只查询已知毛玻璃容器（首页 6 个、开设置 10 个），仍校验 backdropFilter !== 'none' 以跳过关闭毛玻璃的节点。
        for (const el of Array.from(shadowRoot.querySelectorAll<HTMLElement>(SHADOW_GLASS_SELECTOR))) {
          const filter = getComputedStyle(el).backdropFilter
          if (filter && filter !== 'none')
            glasses.push(el)
        }
        const restoreGlass = nudgePadding(glasses, 'paddingRight')

        const restoreAll = () => {
          restoreYoutube()
          restoreGlass()
        }

        // 再跨一帧才还原：必须先让浏览器**真的画一帧**带新尺寸的，纹理才会重建。
        // 同一帧里改回去的话，那一帧根本没提交，等于白做。
        requestAnimationFrame(restoreAll)

        /**
         * ⚠️ **兜底：`setTimeout` 再来一次**（第一百三十四轮）。
         *
         * `requestAnimationFrame` 在**后台标签页不触发**，而这条路径恰恰常在后台走
         * （用户在首页切深浅，后台的播放页跟着同步）。少了这道兜底，
         * 那三个元素身上的内联 `transition: none` 就会一直留着 ——
         * 这正是「dock 从隐藏到出现的动画没了」的成因。
         *
         * `restoreAll` 是**幂等**的（写回 padding 原值 + 把内联 transition 清空），
         * 重复调一次不会有副作用。
         */
        setTimeout(restoreAll, 400)
      })
    })
  }

  /**
   * 给一批元素各加 1px 的 padding，返回一个"还原回去"的函数。
   *
   * ⚠️ `getComputedStyle` 会强制一次布局 —— 这里是**故意**的：
   * 必须读到当前的 padding 值，否则还原时会写错（把别人设的值覆盖掉）。
   *
   * ⚠️ 用 padding 而不是 `transform` / `opacity` 这类：**只有布局级别的变化
   * 才会让合成层的纹理失效**，绘制级别的不够（第一百二十九轮的实测结论）。
   */
  function nudgePadding(elements: HTMLElement[], prop: 'paddingLeft' | 'paddingRight'): () => void {
    const touched: Array<{ el: HTMLElement, prev: string }> = []
    for (const el of elements) {
      /**
       * 🚨 **还没还原的元素不能再扰动一次**（第三百二十五轮，修的是「Dock 歪了」）。
       *
       * 切深浅时这条路径会连着走两次（切换本身 + 页面重新可见时的补刷），
       * 第二次进来时元素身上还挂着上一次的 +1px —— 如果照常读 `el.style[prop]` 当原值，
       * 记下的就是"已经加过 1px 的值"，还原只能还原到它，于是每切一次多留 1px。
       * 实测：`.dock` 的内联 `padding-right` 积到了 17px（样式表是 8px），
       * 图标整体被挤向左边 4.5px。与下面 transition 那条是同一类坑。
       */
      if (nudged.has(el))
        continue
      const prev = el.style[prop]
      const current = Number.parseFloat(getComputedStyle(el)[prop]) || 0

      /**
       * ⚠️ **扰动期间必须先把过渡关掉**（第一百三十二轮，动手时就发现的坑）。
       *
       * `ytd-watch-flexy` / `ytd-browse` 上有**我们自己加的** `padding 320ms` 过渡
       * （让位那三条规则）。不关掉的话，这次 1px 扰动会变成一段 **320ms 的动画**，
       * 我们一帧后就还原、于是再动画一次 —— **视频会来回晃**，比不修还糟。
       */
      el.style.transition = 'none'
      el.style[prop] = `${current + 1}px`
      nudged.add(el)
      touched.push({ el, prev })
    }

    return () => {
      for (const { el, prev } of touched) {
        if (!nudged.has(el))
          continue
        nudged.delete(el)
        el.style[prop] = prev
        /**
         * 🚨 **这里必须写空串，不能写回"原来的值"**（第一百三十四轮，修的是
         * 「dock 从隐藏到出现的动画没了」）。
         *
         * 第一版是记下 `el.style.transition` 再写回去的。问题在于**还原有可能没跑到**
         * （`requestAnimationFrame` 在**后台标签页不触发** —— 而这个函数恰恰常在
         * 后台页面上被调到：用户在首页切深浅，后台的播放页跟着同步）。
         * 一旦漏掉一次，内联的 `'none'` 就留在元素上了；更糟的是**下一次它会把这个
         * `'none'` 当成"原值"再存一遍** —— 于是**再也回不来**，表现为
         * `.dock` 的过渡被永久关掉、隐藏/显示变成瞬间跳变（他形容成"弹出来"）。
         *
         * 实测证据：`.dock` 的 `el.style.transition === 'none'`、
         * 计算出的 `transition-duration` 是 **0s**。
         *
         * 写空串 ＝ 移除内联覆盖、回到样式表里那条 `transform 320ms …` ——
         * 不管之前被写成什么，这一步都是对的。
         */
        el.style.transition = ''
      }
    }
  }

  /**
   * 🎯 **页面重新变可见时，再刷一次**（第一百三十九轮查实的那个"只切了一半"）。
   *
   * 仓库所有人的描述：「**屏幕右边、顶栏、dock 是白的，其他地方都是黑的**」——
   * 也就是**我们的界面跟着切了、YouTube 的内容没跟着切**。
   * 而他很早以前就说过一条关键的旁证：「**一般一刷新就好了**」。
   *
   * 两条合起来只剩一个解释：**后台标签页不重绘**。
   * 他的操作路径本身就带着这个条件 —— 他自己说的「打开新视频（视频没加载好）
   * 然后**改主页深浅**」：切深浅时**那个播放页在后台**，它的内容没有被重新上色；
   * 切回前台时只重绘了一部分，剩下的大面积停在旧像素上。
   * （我们的界面在应用根里、又比较小，重绘是完整的，所以"顶栏和 Dock 是对的"。）
   *
   * 修法：可见性一变回 `visible`，就走一遍和主题切换同一套的强制重绘
   * —— 扰动 YouTube 的容器 + 我们的玻璃元素。刷新页面之所以有效，
   * 就是因为它逼着浏览器把这些层全部重画一遍；这里做的是同一件事，只是不用刷新。
   *
   * ⚠️ 只注册一次：`useDark()` 可能被调用多次，重复挂监听会叠加。
   */
  if (!visibilityHookInstalled) {
    visibilityHookInstalled = true
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        reapplyYoutubeTheme()
        refreshGlassTextures()
      }
    })
  }

  /**
   * 带圆形扩散遮罩的深浅切换：从 (x, y) 开始，新主题以圆形扩散铺满屏幕。
   * `update` 在 View Transition 回调里执行，负责真正改变主题（点击：改设置；系统切换：写入系统深浅）。
   * 第四百一十四轮从 `toggleDark` 拆出，系统深浅切换与点击切换共用这一套。
   */
  function animateAppearance(x: number, y: number, update: () => void) {
    isThemeSwitching.value = true
    const finishThemeSwitch = () => {
      setTimeout(() => {
        isThemeSwitching.value = false
      }, 350)
    }

    const isAppearanceTransition = typeof document !== 'undefined'
    // @ts-expect-error: Transition API
      && document.startViewTransition
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!isAppearanceTransition) {
      update()
      finishThemeSwitch()
    }
    else {
      const endRadius = Math.hypot(
        Math.max(x, innerWidth - x),
        Math.max(y, innerHeight - y),
      )
      // https://github.com/vueuse/vueuse/pull/3129
      const style = document.createElement('style')
      const styleString = `
            *, *::before, *::after
            {-webkit-transition:none!important;-moz-transition:none!important;-o-transition:none!important;-ms-transition:none!important;transition:none!important}`
      style.appendChild(document.createTextNode(styleString))
      document.head.appendChild(style)

      // Since the above normal dom style cannot be applied in shadow dom style
      // We need to add this style again to the shadow dom
      const shadowDomStyle = document.createElement('style')
      const shadowDomStyleString = `
            *, *::before, *::after
            {-webkit-transition:none!important;-moz-transition:none!important;-o-transition:none!important;-ms-transition:none!important;transition:none!important; will-change: background}`
      shadowDomStyle.appendChild(document.createTextNode(shadowDomStyleString))

      const appShadowRoot = document.getElementById('bewlytube')?.shadowRoot
      const appWrapper = appShadowRoot?.getElementById('bewlytube-wrapper')
      // The wrapper only needs this style to suppress transitions during the theme flip;
      // if it is not mounted (or already torn down), skip it instead of breaking the toggle.
      if (appWrapper)
        appWrapper.appendChild(shadowDomStyle)

      /**
       * ⚠️ **必须在 `startViewTransition` 之前**：快照是在这之后马上拍的，
       * 晚一步就赶不上了（原因见 `suppressForeignSnapshots` 的注释）。
       */
      const restoreForeignSnapshots = suppressForeignSnapshots()
      /**
       * ⚠️ **不能只靠 `transition.finished` 还原**。第一百零八轮吃过一次教训：
       * 只要有个环节永远不 resolve，临时改的东西就永远撤不掉（当时是
       * `requestAnimationFrame` 在后台标签页不触发，把整个深浅切换卡死）。
       * 所以这里**两条路都铺**：正常结束走 `finished`，兜底走定时器。
       *
       * `restoreForeignSnapshots` 自带幂等保护，谁先到都行。
       */
      const restoreTimer = setTimeout(restoreForeignSnapshots, 2000)
      const settleForeignSnapshots = () => {
        clearTimeout(restoreTimer)
        restoreForeignSnapshots()
      }
      const dropTempStyles = () => {
        style.remove()
        shadowDomStyle.remove()
      }

      const transition = document.startViewTransition(async () => {
        update()
        await nextTick()
      })

      transition.finished.then(settleForeignSnapshots, settleForeignSnapshots)

      /**
       * ⚠️ 转换被**跳过**时（`ready` 拒绝）根本不会有那条裁剪动画，也就没有它的 finish 事件
       * —— 不在这儿收一次，那段"禁用所有 transition"的样式会**永远留在页面上**。
       * 第一百零八轮仓库所有人报的「各种动画的过渡也没了」就是这个（当时是另一个原因
       * 导致转换卡死，但只要转换没能正常走完，后果都一样）。
       */
      transition.ready.catch(() => {
        dropTempStyles()
        settleForeignSnapshots()
        finishThemeSwitch()
      })

      transition.ready.then(() => {
        /**
         * ⚠️ **快照已经拍完了，马上把名字还回去**（第一百一十四轮）。
         *
         * 那些 `view-transition-name` 只在**拍照那一瞬间**需要是 `none`，
         * 多留一秒都是风险：这个属性会把元素拎到自己的合成层上，
         * 改它 = 让浏览器重新分层 + 重新光栅化。原来的写法一直留到
         * `transition.finished`（动画跑完，300ms 起步），中间横跨了整场转换。
         *
         * 仓库所有人第一百一十四轮报的「**切换以后左栏一直停在旧主题、
         * 一刷新才好、像渐变晕染一样**」就是这个形态：**DOM 和计算样式都是新的，
         * 屏幕上却是旧的光栅**（实测：那个点上没有任何深色元素，
         * `html` 是 `rgb(242,242,248)`、`ytd-app` 是白色，可像素是黑的；
         * 滚动一下让它重新光栅化，立刻就好了）。
         *
         * `ready` 在**新旧两张快照都拍完之后**才 resolve，所以这时候还名字是安全的
         * —— 命名快照的集合在拍照那一刻就定死了，中途还回去不会再生成新的。
         * 下面那个 2 秒定时器仍然留着做兜底。
         */
        settleForeignSnapshots()

        const clipPath = [
          `circle(0px at ${x}px ${y}px)`,
          `circle(${endRadius}px at ${x}px ${y}px)`,
        ]
        /**
         * ⚠️ **两个方向走同一条路**（第五十三轮重写）。
         *
         * 以前是"切深色动 `old`、切浅色动 `new`"，而底下的 z-index 又跟着 `.dark`
         * 换 —— 前提是"动画开始时 `.dark` 已经挂到 `<html>` 上了"。那个前提依赖
         * Vue 的更新时机，一旦慢半拍，两个方向就会表现不一致
         * （仓库所有者报的「变亮的动画会盖住视频封面，变暗的不会」就是它）。
         *
         * 现在**恒定动画 `::view-transition-new(root)`**（新主题那张快照），
         * 让它从点击的位置扩到铺满：
         *   · 切深色 → 扩开的是深色快照；
         *   · 切浅色 → 扩开的是浅色快照。
         * 两条路径的代码完全一样，**从构造上就不可能再不对称**。
         */
        const animation = document.documentElement.animate(
          {
            // 从点击的位置「长」到铺满 —— 新主题扫进来
            clipPath,
          },
          {
            duration: 300,
            easing: 'ease-in-out',
            /* ⚠️ `fill: 'forwards'` 是必须的，少了它**动画最后会闪一下**。
               默认 `fill: 'none'`：动画一结束，裁剪就被撤掉、回到"没有 clip-path"，
               于是**旧快照会整屏弹回来**，直到浏览器拆掉整个 view-transition 伪元素树。
               表现就是用户说的「快要全部完成的时候界面会闪一下」。
               这里始终动画 `new`，扩到最大时裁剪本来就等于全屏，
               所以这条对两个方向都成立。

               ⚠️ **分清"跑完了"和"卡住了"**（第一百一十二~一百一十三轮）：
               `fill: 'forwards'` 会让这条动画在**正常结束之后**仍然挂在
               `document.getAnimations()` 里（`finished` 状态，4 秒后都还在），
               看着像"伪元素没被拆掉、快照还盖在页面上"。**但那个状态是无害的** ——
               实测：盖一块整屏红块，画面整屏变红，快照并没有在画，
               它只是个没人回收的孤儿动画对象。
               **真正有害的是它「没跑完就停住」**：那时伪元素树不会拆，
               快照就真的盖在页面上、还被裁成一个圆。下面 `clipGuard` 管的是**这一种**。 */
            fill: 'forwards',
            pseudoElement: '::view-transition-new(root)',
          },
        )
        /**
         * ⚠️ **裁剪动画卡住 = 整个页面卡住**，所以必须有这个兜底（第一百一十三轮实测）。
         *
         * 那一下裁剪是**驱动整场转换的生命周期**的：浏览器要等它跑完才拆掉
         * `::view-transition` 那棵伪元素树。它要是停住不动，树就一直挂着 ——
         * 而树里的 `::view-transition-new(root)` 是一张**按圆形裁剪过的、切换前的快照**，
         * 于是屏幕上就出现一条**圆弧边界**：圈内是旧主题、圈外是新主题。
         *
         * 仓库所有人报的就是这个：「**有一部分页面没有切换**」「左上区域是深色、
         * 其他区域是浅色」，而且「**有些情况下那个渐变动效还挺好看**」——
         * 那条圆弧看着就像一道径向渐变。他还发现**切回原版也消不掉**，
         * 这正说明它不是我们 DOM 里的颜色问题，而是**一层盖在页面上的快照**。
         *
         * 实测（同页）：把裁剪动画 `pause()` 在 1600/4000ms，
         * `::view-transition-new(root)` 的裁剪是 `circle(640px at 400px 300px)`，
         * 往页面上盖一块**不写 `z-index`** 的整屏红块（必须留空 ——
         * `::view-transition` 是 `position:absolute; z-index:auto`，任何正 z-index 都在它上面），
         * **红块只在圆圈外面露出来** —— 冻结的快照确实在画，且只画在圆里。
         * 随后 `animation.cancel()` → **整屏立刻变红**，快照被拆干净、实时页面露出来。
         *
         * 什么时候会卡住：动画靠文档的时间轴推进，**标签页一切到后台，时间轴就停**
         * （仓库所有人的复现是"视频页在后台刷新时，我在首页切深浅"）。
         * ⚠️ 这里用 `setTimeout` 而不是 `requestAnimationFrame`：
         * 后台标签页里 `setTimeout` 只是被节流（≥1 秒）但**照样会触发**，rAF 则完全不触发
         * —— 第一百零八轮的教训。
         *
         * 只有**没跑完**才撤：正常结束的话浏览器自己会拆树，这里什么都不用做。
         */
        const CLIP_GUARD_MS = 1200
        const clipGuard = setTimeout(() => {
          if (animation.playState === 'finished')
            return
          /**
           * ⚠️ **撤动画之后必须连临时样式一起收**（第一百一十四轮补）。
           *
           * 动画一旦 `cancel()`，它的 `finish` 事件就**永远不会来** ——
           * 而下面那个 `finish` 监听器正是负责删掉 `style` / `shadowDomStyle` 的。
           * 只 cancel 不删的话，那段 `* { transition: none !important }` 会**永远留在页面上**：
           * 整站所有过渡动画从此消失。
           * 这正是第一百零八轮「各种动画的过渡也没了」的形态 —— 我在第一百一十三轮
           * 加兜底的时候自己又踩了一遍。
           */
          animation.cancel()
          dropTempStyles()
          settleForeignSnapshots()
        }, CLIP_GUARD_MS)

        animation.addEventListener('finish', () => {
          clearTimeout(clipGuard)
          dropTempStyles()
          settleForeignSnapshots()
          finishThemeSwitch()
          /**
           * ⚠️ **跑完就撤掉，别让它继续"生效中"**（第一百一十七轮）。
           *
           * `fill: 'forwards'` 是当初为了不闪一下加的（见上面的注释），但它有个代价：
           * 动画跑完之后**仍然处于"生效中"**，那个 `clip-path` 一直挂着，
           * 而 `clip-path` **不是可合成属性**，只能留在主线程重绘的路径上。
           *
           * 仓库所有人报的「切完深浅以后**有一部分页面停在旧主题**、一滚动就好、
           * 像渐变晕染」实测是**陈旧光栅**（DOM 和计算样式都是新的，屏幕上却是旧的一帧），
           * 而且已经确认：**不走 View Transition 就不会出现**。
           * 二分已经排除了 `view-transition-name` 那条路（删掉更糟，已加回），
           * 也排除了"YouTube 自己也起了转换"（主世界打桩监听，一次都没拦到）。
           * 剩下这条裁剪动画就是整条路径里唯一会**长期存活**的东西。
           *
           * 跑完再撤是安全的：到那一刻圆已经扩到铺满，裁剪撤掉与不撤**画面完全一致**
           * （§9.72 记的那次"末端闪一下"是 `fill: 'none'` 在动画**结束的瞬间**就撤裁剪，
           * 跟这里的时机不同）。
           */
          animation.cancel()
        }, { once: true })
      })
    }
  }

  function toggleDark(e: MouseEvent) {
    animateAppearance(e.clientX, e.clientY, () => {
      if (currentAppColorScheme.value !== currentSystemColorScheme.value)
        settings.value.theme = 'auto'
      else
        settings.value.theme = isPreferredDark.value ? 'light' : 'dark'
    })
  }

  /**
   * 系统深浅切换也走圆形扩散遮罩与 Dock 日月动画（第四百一十四轮，仓库所有者要求）。
   *
   * - 外壳主题不是「跟随系统」时，系统深浅不影响外壳，只记下新值（YouTube 自己的部分由 `setYoutubeDark` 管）；
   * - 页面在后台时直接写入：View Transition 在后台标签页不会推进（第一百零八轮的教训），
   *   且用户看不到动画，切回前台由 `visibilitychange` 那条重绘兜底；
   * - 圆心取 Dock 深浅按钮的中心（遮罩从那里扩散，与点击切换一致）；按钮不在（隐藏了深浅按钮 / Dock 未挂载）时取屏幕中心。
   */
  if (!systemSchemeHookInstalled && typeof window !== 'undefined') {
    systemSchemeHookInstalled = true
    window.matchMedia(SYSTEM_DARK_QUERY).addEventListener('change', (event) => {
      const next = event.matches
      if (next === systemPrefersDark.value)
        return
      const write = () => {
        systemPrefersDark.value = next
      }
      // 交还原生时不在原生页面上放圆形扩散遮罩（第四百五十一轮），只记下新值
      if (settings.value.theme !== 'auto' || document.visibilityState !== 'visible' || isNativeHandback()) {
        write()
        return
      }
      const button = document.getElementById('bewlytube')?.shadowRoot
        ?.querySelector('.dock__icon--tilt.dock__swap')
        ?.closest('button')
      const rect = button?.getBoundingClientRect()
      const hasButton = !!rect && rect.width > 0 && rect.height > 0
      animateAppearance(
        hasButton ? rect.left + rect.width / 2 : innerWidth / 2,
        hasButton ? rect.top + rect.height / 2 : innerHeight / 2,
        write,
      )
    })
  }

  return {
    isDark,
    isThemeSwitching,
    toggleDark,
  }
}
