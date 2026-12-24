import browser from 'webextension-polyfill'

import { ALL_API_HANDLERS } from './api'

/**
 * Message protocol (docs/03 §4): the content script sends
 * `{ contentScriptQuery: 'NAMESPACE.method', ...params }` and every network request
 * happens here in the background — page components never fetch remote APIs directly.
 */
type Handler = (payload: any) => Promise<any>

export function setupApiMsgLstnrs() {
  browser.runtime.onMessage.addListener(async (message: any) => {
    const query = message?.contentScriptQuery
    if (!query)
      return undefined

    const handler = (ALL_API_HANDLERS as Record<string, Handler>)[query]
    if (!handler) {
      console.error(`Cannot find this contentScriptQuery: ${query}`)
      return undefined
    }

    return handler(message)
  })
}
