/**
 * 把 `ytd-browse` 的 `page-subtype` 值镜像成按值命名的空属性 `data-bwt-st-<值>`（第五百五十四轮，docs/12 第七节）。
 *
 * 实测（第五百五十四轮，ego lite 首页，注入探针规则后录 Chrome「选择器统计」）：
 * - `ytd-browse[page-subtype="history"] yt-lockup-view-model:has(.x)` 在首页 26 次尝试 0 次被祖先布隆过滤器快速排除；
 * - 同一条写成 `ytd-browse[data-bwt-probe-history] …` 则 26 次全部排除、耗时约 0。
 * 推测 Chrome 的祖先布隆过滤器只记属性名、不记属性值：所有 `ytd-browse` 都有 `page-subtype`，按值区分页面的规则
 * 在每个页面上都要把最右复合（含 `:has()`）完整查一遍。改成按值命名的属性后，别的页面在祖先过滤这一步就排除了。
 *
 * 样式端不改 SCSS：构建期变换 `scripts/split-is-selectors.ts` 把挂在 `ytd-browse` 上的 `[page-subtype="X"]`
 * 改写成 `[data-bwt-st-x]`（特异度同为 0,1,0），两边的属性名都由 `subtypeMarkName()` 生成。
 */

export const SUBTYPE_MARK_PREFIX = 'data-bwt-st-'

/** `page-subtype` 值 → 标记属性名；值含属性名不能用的字符时返回 null（样式端同样不改写这类值） */
export function subtypeMarkName(value: string): string | null {
  const v = value.toLowerCase()
  return /^[a-z0-9_-]+$/.test(v) ? SUBTYPE_MARK_PREFIX + v : null
}

export function syncSubtypeMark(browse: Element) {
  const want = subtypeMarkName(browse.getAttribute('page-subtype') ?? '')
  // 先摘掉旧值的标记（同一个 ytd-browse 换了 page-subtype 时）
  for (let i = browse.attributes.length - 1; i >= 0; i--) {
    const name = browse.attributes[i].name
    if (name.startsWith(SUBTYPE_MARK_PREFIX) && name !== want)
      browse.removeAttribute(name)
  }
  // 只在缺失时写：写属性会让 ytd-browse 子树重算一次样式
  if (want && !browse.hasAttribute(want))
    browse.setAttribute(want, '')
}

/** 动态集合：只在 ytd-browse 增删时才变 */
let browses: HTMLCollectionOf<Element> | null = null

/** 新插入的 ytd-browse 由 childList 观察者的 rAF 回调调用这里补标记 */
export function syncBrowseSubtypeMarks() {
  browses ??= document.getElementsByTagName('ytd-browse')
  for (let i = 0; i < browses.length; i++)
    syncSubtypeMark(browses[i])
}

/**
 * 已有 ytd-browse 改 `page-subtype` 时立即同步：MutationObserver 回调在微任务里执行，先于这一帧的样式计算，
 * 不会出现一帧旧页面样式。只订阅这一个属性，其余属性变化不触发回调。
 */
export function observeBrowseSubtype(root: Node): MutationObserver {
  const observer = new MutationObserver((records) => {
    for (const r of records) {
      const el = r.target as Element
      if (el.localName === 'ytd-browse')
        syncSubtypeMark(el)
    }
  })
  observer.observe(root, { attributes: true, attributeFilter: ['page-subtype'], subtree: true })
  return observer
}
