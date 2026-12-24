import browser from 'webextension-polyfill'

import { setupApiMsgLstnrs } from './messageListeners'

browser.runtime.onInstalled.addListener(() => {
  // eslint-disable-next-line no-console
  console.info('BewlyTube installed')
})

// Setup all message listeners
setupApiMsgLstnrs()
