import { ref } from 'vue'

/**
 * 搜索浮层的共享状态（第五百零七轮）。浮层由 SearchBar.vue 打开、关闭并播放动画；
 * TopBar.vue 读它把自己抬到 Dock 之上（遮罩要盖住 Dock，搜索框又要在遮罩之上）。
 *
 * - `phase`：closed → opening → open → closing → closed
 * - `notFound`：当前是 YouTube 的 404 页 —— 浮层常驻、不能关闭，页面其余内容隐藏（docs/02 §6 第 43 条）
 */
export type SearchOverlayPhase = 'closed' | 'opening' | 'open' | 'closing'

const phase = ref<SearchOverlayPhase>('closed')
const notFound = ref(false)

export function useSearchOverlay() {
  return { phase, notFound }
}
