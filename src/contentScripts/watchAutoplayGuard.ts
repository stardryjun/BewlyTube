/**
 * 「在后台标签页里打开的播放页，先别出声」。
 *
 * 仓库所有人的场景（第七十九轮他补的关键信息）：
 * **右键标题 → 「在新标签页中打开」** —— 浏览器把它开在**后台**，而 YouTube 进来就自动播，
 * 于是当前页面还在，声音已经响了。他要的是「像原版一样，点到那个新标签页再开始播放」。
 *
 * ## 演进与判据
 *
 * - 第一版仅在加载瞬间判 `document.hidden` + `setInterval` 轮询，易漏且受后台定时器节流影响。
 * - 第二版改捕获阶段监听 `play`，但仍只看 `document.hidden`；实测后台标签页刚加载时
 *   `document.hidden` 仍可能为 `false`。
 * - 第三版改为 `!document.hidden && document.hasFocus()`，后台拦截生效，但监听永久常驻，
 *   第五百三十二轮实测发现：页面可见但浏览器窗口失焦（如分屏、切到别的软件）时，
 *   自动连播、广告切正片等触发 `play` 会被误暂停。
 * - **现行做法**：
 *   1. 若脚本启动时页面已处于「可见且有焦点」，直接不挂载监听；
 *   2. 仅当标签页在后台启动时挂载守卫，拦截 `/watch` 页的自动播放；
 *   3. 一旦用户切到该标签页（`visibilitychange` 变可见或窗口获焦），立即卸载全部监听，
 *      并只恢复由守卫自己摁住的那一次播放；此后窗口失焦或连播不再干预。
 */

/** 只在播放页上做事 */
function isWatchPage(): boolean {
  return location.pathname.startsWith('/watch')
}

/**
 * 用户是否真的在看这一页：可见且有焦点。
 * 后台刚加载的标签页 `document.hidden` 可能报 `false`，但 `hasFocus()` 为 `false`。
 */
function isBeingWatched(): boolean {
  return !document.hidden && document.hasFocus()
}

export function createWatchAutoplayGuard(): () => void {
  // 前台打开的标签页直接放行，不挂载任何监听
  if (isBeingWatched())
    return () => {}

  let disposed = false
  /** 我们摁住的那一次 —— 只有靠它才允许恢复 */
  let wePaused = false
  /** 视频元素可能被 YouTube 换掉，记着当前摁的是哪一个 */
  let pausedEl: HTMLVideoElement | null = null

  function pauseIfUnwatched(el: HTMLVideoElement) {
    if (disposed || !isWatchPage() || isBeingWatched() || el.paused)
      return
    el.pause()
    wePaused = true
    pausedEl = el
  }

  function resumeIfWePaused() {
    if (!wePaused)
      return
    wePaused = false
    const el = pausedEl ?? document.querySelector('video')
    pausedEl = null
    if (!el)
      return
    void el.play().catch(() => {
      // 浏览器可能仍然拒绝（没有用户手势）。不重试、不循环骚扰
    })
  }

  function onPlay(event: Event) {
    const el = event.target
    if (el instanceof HTMLVideoElement)
      pauseIfUnwatched(el)
  }

  function onNavigateFinish() {
    if (isWatchPage()) {
      const existing = document.querySelector('video')
      if (existing)
        pauseIfUnwatched(existing)
    }
  }

  function dispose() {
    if (disposed)
      return
    disposed = true
    document.removeEventListener('play', onPlay, true)
    window.removeEventListener('yt-navigate-finish', onNavigateFinish)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    window.removeEventListener('focus', onFocus)
  }

  function onUserActivated() {
    // 先退场再恢复：避免切标签页瞬间 hasFocus 尚未为 true 时把自己的 play() 又摁停，
    // 也避免之后分屏 / 切窗口时连播下一集被误暂停
    dispose()
    resumeIfWePaused()
  }

  function onVisibilityChange() {
    // 后台标签页加载期间可能触发 hidden 变为 false 但仍无焦点的 visibilitychange，
    // 仅当真正可见且有焦点时才退场；若切换瞬间 hasFocus 尚未就绪，由紧随的 window focus 接手
    if (isBeingWatched())
      onUserActivated()
  }

  function onFocus() {
    onUserActivated()
  }

  // ① 从现在起，后台加载期间的自动播放都过一遍判断
  document.addEventListener('play', onPlay, true)

  // ② 页面可能在我们挂上监听之前就已经播起来了（脚本注入有延迟）—— 补一次
  if (isWatchPage()) {
    const existing = document.querySelector('video')
    if (existing)
      pauseIfUnwatched(existing)
  }

  // ③ 后台期间若发生站内路由跳转到播放页，重新核验
  window.addEventListener('yt-navigate-finish', onNavigateFinish)

  // ④ 用户切过来 / 窗口拿到焦点时退场并恢复
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('focus', onFocus)

  return dispose
}

let guardInstalled = false

export function setupWatchAutoplayGuard() {
  if (guardInstalled)
    return
  guardInstalled = true
  createWatchAutoplayGuard()
}
