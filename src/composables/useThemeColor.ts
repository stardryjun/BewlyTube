import { settings } from '~/logic'

/**
 * Applies the user's theme colour (docs/02 §1.4).
 *
 * It has to be written in two places: `document.documentElement` for the document-scope
 * tokens, and the shadow host itself, because `:host(#bewlytube)` sets the same custom
 * property *on* the host and would otherwise win over the inherited document value.
 */
export function useThemeColor() {
  function apply(color: string) {
    if (!color)
      return
    document.documentElement.style.setProperty('--bwt-theme-color', color)
    document.getElementById('bewlytube')?.style.setProperty('--bwt-theme-color', color)
  }

  watch(() => settings.value.themeColor, apply, { immediate: true })

  // The host is created by the content script; re-apply once it exists
  onMounted(() => apply(settings.value.themeColor))

  return { apply }
}
