/**
 * 内容脚本与后台之间消息接口的错误类型（`utils/api.ts` 与 `background/messageListeners/api`）。
 */
export type ApiErrorCode =
  /** 后台超时没回话（Service Worker 没起来），见 `utils/api.ts` 的 `withTimeout` */
  | 'NETWORK'
  /**
   * 扩展被重新加载之后，已经打开的页面里的内容脚本成了孤儿：
   * `browser.runtime.id` 变成 `undefined`、`sendMessage` 直接抛
   * "Extension context invalidated."。重试没用，刷新页面即可。
   */
  | 'CONTEXT_INVALIDATED'
  | 'UNKNOWN'

export interface ApiError {
  code: ApiErrorCode
  message: string
}
