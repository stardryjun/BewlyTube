import browser from 'webextension-polyfill'

import type { ApiError } from '~/models/api'

/**
 * 内容脚本这一侧的消息接口：跨源请求一律经后台服务工作线程发出，页面组件不直接 fetch 远端。
 * 现在只剩搜索建议一个接口（第 487 轮删除旧官方 API 链路）。
 */
export type Result<T> = { ok: true, data: T } | { ok: false, error: ApiError }

/** 后台一直不回话时等多久（见 `withTimeout`）。 */
const BACKGROUND_TIMEOUT = 20_000

class BackgroundTimeoutError extends Error {}

/**
 * 这个内容脚本是不是已经成了"孤儿"（扩展被重新加载过）。
 *
 * 重新加载扩展之后，**已经打开的页面**里那个内容脚本不会自动消失，但它和扩展的联系断了：
 * `browser.runtime.id` 变 `undefined`，任何 `sendMessage` 都抛
 * "Extension context invalidated."。
 *
 * 以前这种错误落进 `UNKNOWN`，界面显示"加载播放列表时出错了" ——
 * 用户既不知道原因、也不知道该怎么办（其实刷新一下页面就好）。
 */
function isContextInvalidated(e: unknown): boolean {
  try {
    if (!browser.runtime?.id)
      return true
  }
  catch {
    // 访问 `browser.runtime` 本身就抛 —— 那更是坐实了
    return true
  }
  return e instanceof Error && /Extension context invalidated/i.test(e.message)
}

/**
 * 给 `sendMessage` 套一层超时。
 *
 * 为什么必须有：MV3 的 Service Worker 没起来时，`runtime.sendMessage`
 * **既不 resolve 也不 reject**，Promise 永远挂着。首页于是永远停在骨架屏上 ——
 * 用户只能看到「没有视频」，拿不到任何可读的错误（第二十七轮实际遇到的）。
 *
 * 超时不解决根因，它的作用是把**静默挂起**变成**一句能读的话**。
 */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new BackgroundTimeoutError(
        `扩展后台 ${ms / 1000} 秒内没有响应 —— Service Worker 可能没有运行，去 chrome://extensions 重新加载一次扩展`,
      ))
    }, ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}

/**
 * Never rejects and never resolves to `undefined`: a missing/odd background response is
 * turned into a structured error, so callers can always render *something* instead of
 * failing silently (which is exactly how the first BYO-key attempt appeared to "do nothing").
 */
async function send<T>(
  contentScriptQuery: string,
  payload: Record<string, any> = {},
  timeout = BACKGROUND_TIMEOUT,
): Promise<Result<T>> {
  try {
    const res = await withTimeout(
      browser.runtime.sendMessage({ contentScriptQuery, ...payload }),
      timeout,
    ) as Result<T> | undefined

    if (!res || typeof res !== 'object' || !('ok' in res)) {
      return {
        ok: false,
        error: { code: 'UNKNOWN', message: `No usable response from the extension background for ${contentScriptQuery}` },
      }
    }
    return res
  }
  catch (e) {
    return {
      ok: false,
      error: {
        code: e instanceof BackgroundTimeoutError
          ? 'NETWORK'
          : (isContextInvalidated(e) ? 'CONTEXT_INVALIDATED' : 'UNKNOWN'),
        message: e instanceof Error ? e.message : String(e),
      },
    }
  }
}

export const api = {
  ping: () => send<string>('PING'),
  search: {
    getSuggestions: (q: string) => send<string[]>('SEARCH.getSuggestions', { q }),
  },
}
