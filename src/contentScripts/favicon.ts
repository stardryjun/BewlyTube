import { settings } from '~/logic'
import { brandIconDataUrl } from '~/utils/brand'

const FAVICON_ID = 'bewlytube-favicon'
let originalFavicons: { el: HTMLLinkElement, href: string | null }[] = []
let faviconRetryTimer: number | null = null

/**
 * 标签页图标是一张独立图片，读不到我们的 CSS 变量，所以把当前主题色写进品牌图标的渐变（utils/brand.ts，第五百零一轮）；
 * 主题色变化时 applyFavicon 会重新调用这里。
 */
function faviconHref() {
  return brandIconDataUrl(settings.value.themeColor || '#dc2828')
}

/** YouTube's own icon links, minus the one we injected. */
function youtubeFavicons() {
  if (!document.head)
    return []
  return Array.from(document.head.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]'))
    .filter(el => el.id !== FAVICON_ID)
}

/**
 * Points the tab icon at our logo while the takeover is active.
 *
 * Two things make this less trivial than it looks: we mount at `document_start`, when
 * `<head>` may not exist yet, and YouTube re-adds its own icon on navigation. Both are
 * handled here — the retry covers the first, the re-neutralise pass the second.
 */
export function applyFavicon() {
  if (!document.head) {
    if (faviconRetryTimer === null) {
      faviconRetryTimer = window.setTimeout(() => {
        faviconRetryTimer = null
        if (!settings.value.useOriginalYouTubePage)
          applyFavicon()
      }, 50)
    }
    return
  }

  // Remember YouTube's own icons once, so `restoreFavicon` can put them back verbatim.
  if (!originalFavicons.length) {
    originalFavicons = youtubeFavicons().map(el => ({ el, href: el.getAttribute('href') }))
  }
  for (const el of youtubeFavicons())
    el.removeAttribute('href')

  let link = document.getElementById(FAVICON_ID) as HTMLLinkElement | null
  if (!link) {
    link = document.createElement('link')
    link.id = FAVICON_ID
    link.rel = 'icon'
    link.type = 'image/svg+xml'
    document.head.appendChild(link)
  }

  // Re-applied on every call so a theme-colour change repaints the tab icon too.
  const href = faviconHref()
  if (link.getAttribute('href') !== href)
    link.setAttribute('href', href)
}

export function restoreFavicon() {
  document.getElementById(FAVICON_ID)?.remove()
  for (const { el, href } of originalFavicons) {
    if (href)
      el.setAttribute('href', href)
  }
  originalFavicons = []
}
