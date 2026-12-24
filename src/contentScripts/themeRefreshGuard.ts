/**
 * 外壳主题与系统主题不一致时，站内跳转不再被 YouTube 改成整页重载（第四百零八轮）。运行在主世界。
 *
 * 现象：外壳选深色、系统为浅色（或反过来）时，点播放列表页的「视频 / Shorts」筛选、Dock 跳转等，
 * 页面都会整页刷新到 `?themeRefresh=1`，筛选参数随之丢失（第三百七十五轮已查实，记在 docs/11 第二节第 4 条）。
 *
 * 根因（YouTube `m=late,app` 的导航函数，名字随版本混淆）：
 *   B = el() && document.documentElement.hasAttribute("dark") !== FS()
 *   B 为真 → 放弃单页跳转，带 { themeRefresh: 1 } 冷加载
 * 其中 `el()` = YouTube 自己的主题设置为「跟随设备」（PREF 里深色 / 浅色两个标志都没开），
 * `FS()` = `matchMedia("(prefers-color-scheme: dark)").matches`。
 * 也就是说 YouTube 认定「跟随设备时，<html dark> 必须等于系统是否深色」。
 * 而 `composables/useDark.ts` 为了让 YouTube 内容跟外壳主题走，会在 <html> 上强挂 `dark` / `light`
 * 并写上 `bwt-forced-theme` 标记 —— 两者不一致时，每次跳转都满足 B。
 *
 * 处理：只给 <html> 这一个元素的 `hasAttribute("dark")` 包一层——带有我们的强挂标记时，
 * 返回 YouTube「跟随设备」时本该有的值（系统是否深色）。
 * CSS 的 `[dark]` 选择器不走这个函数，页面外观不受影响；没有标记（未强挂，或 YouTube 自己显式选了主题）时原样返回。
 */

/** 与 composables/useDark.ts 的 YOUTUBE_THEME_MARKER 保持一致（那边依赖 Vue，不在主世界里 import） */
const YOUTUBE_THEME_MARKER = 'bwt-forced-theme'

const root = document.documentElement
const nativeHasAttribute = root.hasAttribute
const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)')

root.hasAttribute = function (this: Element, name: string): boolean {
  if (name === 'dark' && systemDark && nativeHasAttribute.call(this, YOUTUBE_THEME_MARKER))
    return systemDark.matches
  return nativeHasAttribute.call(this, name)
}
