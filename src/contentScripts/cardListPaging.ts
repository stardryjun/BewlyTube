/**
 * 横向卡片货架翻页量随卡片宽度重算（第四百九十一轮）。运行在主世界：要调 ytd-horizontal-card-list-renderer 的原生方法。
 *
 * 原生翻页：每点一次箭头，#items 平移「单卡占位 × 一屏完整可见张数」，单卡占位 minComponentWidth =
 * 第一张卡的 offsetWidth + margin-right，只在 checkComponentWidthResize() 里重算。
 * 外壳把这种货架改成一排 4 张、宽度随容器变化（channelPage.scss 第 5 节「横向卡片货架」），而组件初始化时
 * 频道页内容区的内边距还在过渡，容器更宽：实测 /gaming 初始化时按 1351px 容器算出 326，稳定后卡片只有 306，
 * 一页平移 1304px，第二页第一张偏出货架左缘 15px；窗口 resize 事件也不会让它重算。
 *
 * 这里在第一张卡尺寸变化时调一次原生 checkComponentWidthResize()，与原生自己重算时做的事相同。
 * 交还原生页面时不调用。不发请求、不改原生数据。
 */
import { isNativeHandback } from '~/utils/main'

const sizeObserver = new ResizeObserver((entries) => {
  if (isNativeHandback())
    return
  for (const entry of entries) {
    const list = entry.target.closest('ytd-horizontal-card-list-renderer') as any
    const pc = list?.polymerController ?? list
    if (typeof pc?.checkComponentWidthResize === 'function')
      pc.checkComponentWidthResize()
  }
})

/** 每个货架当前观察的第一张卡（卡片重新渲染后换成新的那张） */
const observedFirst = new WeakMap<Element, Element>()

function attach() {
  for (const list of Array.from(document.querySelectorAll('ytd-horizontal-card-list-renderer'))) {
    const first = list.querySelector('#items')?.firstElementChild
    const prev = observedFirst.get(list)
    if (!first || first === prev)
      continue
    if (prev)
      sizeObserver.unobserve(prev)
    observedFirst.set(list, first)
    sizeObserver.observe(first)
  }
}

export function setupCardListPaging() {
  let queued = false
  new MutationObserver(() => {
    if (queued)
      return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      attach()
    })
  }).observe(document.documentElement, { childList: true, subtree: true })
  attach()
}
