/**
 * 给频道页「全是竖版短视频」的 `ytd-rich-grid-renderer` 打 `data-bwt-all-slim`，
 * 替代 channelPage.scss 里的 `ytd-rich-grid-renderer:not(:has(ytd-rich-item-renderer:not([is-slim-media])))`
 * （第五百四十八轮，docs/15 P0-3）。
 *
 * 实测（第五百四十八轮，ego lite 首页，逐组删去编译后 adapted.css 中的 :has() 规则对比）：
 * 这一条规则虽然前面限定了 `ytd-browse[page-subtype="channels"]`，首页信息流里任意位置增删一个节点仍要强制重算约 80 ms；
 * 只删这一条即降到约 0.9 ms，其余卡片 / 胶囊 / 货架 / lockup / 菜单上的 :has() 各组删去后均无明显变化。
 * 原因：Chrome 判断 :has() 失效时不看祖先限定，信息流网格子树里的每次增删都要重查一遍它。
 *
 * 语义与原选择器一致：网格里没有任何非 `[is-slim-media]` 的卡片（含空网格）即打标。
 * 只看频道页的网格，其他页面一律摘掉标记。
 */

const NON_SLIM_ITEM = 'ytd-rich-item-renderer:not([is-slim-media])'

let grids: HTMLCollectionOf<Element> | null = null

export function syncRichGridMarks() {
  grids ??= document.getElementsByTagName('ytd-rich-grid-renderer')
  for (let i = 0; i < grids.length; i++) {
    const grid = grids[i]
    const onChannel = grid.closest('ytd-browse')?.getAttribute('page-subtype') === 'channels'
    const allSlim = onChannel && !grid.querySelector(NON_SLIM_ITEM)
    // 只在值变化时写，避免每帧白白触发一次网格子树的样式重算
    if (grid.hasAttribute('data-bwt-all-slim') !== allSlim)
      grid.toggleAttribute('data-bwt-all-slim', allSlim)
  }
}
