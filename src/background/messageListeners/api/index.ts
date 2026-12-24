import type { ApiError } from '~/models/api'

/**
 * 后台消息接口。
 *
 * 全站原生外壳接管（第 274 轮）之后，扩展只剩一个跨源请求：顶栏搜索框的搜索建议。
 * 旧的官方 API 适配器、API Key 与 OAuth 链路已于第 487 轮删除。
 */

/** 每个接口都回 `{ ok }` 信封，页面据此决定显示什么 */
async function wrap<T>(fn: () => Promise<T>) {
  try {
    return { ok: true as const, data: await fn() }
  }
  catch (e) {
    const error: ApiError = { code: 'UNKNOWN', message: e instanceof Error ? e.message : 'Unknown error' }
    return { ok: false as const, error }
  }
}

/**
 * 搜索建议。`client=firefox` 返回纯 JSON（不带 JSONP 包裹）。
 * 请求失败按「没有建议」处理，不打断输入。
 */
async function getSearchSuggestions(q: string): Promise<string[]> {
  if (!q.trim())
    return []
  try {
    const res = await fetch(`https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(q)}`)
    const parsed = await res.json() as [string, string[]]
    return (parsed[1] ?? []).slice(0, 10)
  }
  catch {
    return []
  }
}

export const ALL_API_HANDLERS = {
  'PING': async () => ({ ok: true as const, data: 'PONG' }),
  'SEARCH.getSuggestions': (payload: { q: string }) => wrap(() => getSearchSuggestions(payload.q)),
}
