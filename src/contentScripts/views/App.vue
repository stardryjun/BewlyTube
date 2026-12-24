<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import Dock from '~/components/Dock/Dock.vue'
import Settings from '~/components/Settings/Settings.vue'
import TopBar from '~/components/TopBar/TopBar.vue'
import { useAppNavigation } from '~/composables/useAppNavigation'
import { useDark } from '~/composables/useDark'
import { useStorageLocal } from '~/composables/useStorageLocal'
import { useThemeColor } from '~/composables/useThemeColor'
import { settings } from '~/logic'
import { WALLPAPER_LOCAL_KEY } from '~/logic/wallpaper'
import { i18n } from '~/utils/i18n'

import { syncCustomCSS } from '../customCSS'
import { syncCustomFont } from '../customFont'
import { syncPageBackdrop } from '../pageBackdrop'
import More from './More/More.vue'
import SearchFilters from './Search/SearchFilters.vue'

const { locale } = useI18n()
const { isDark } = useDark()
useThemeColor()

watch(() => settings.value.language, (language) => {
  if (!language)
    return
  locale.value = language
  if (i18n.global.locale.value !== language)
    i18n.global.locale.value = language
  document.documentElement.lang = language === 'cmn-CN' ? 'zh-CN' : 'en'
}, { immediate: true })

const {
  isMoreOpen,
  isResultsPage,
  isShellActive,
  searchQuery,
  onDockSelect,
  isDockItemActive,
  onAccountNavigate,
  setupNavigationListeners,
} = useAppNavigation()

setupNavigationListeners()

const showSettings = ref(false)

/**
 * 在设置里拨开「使用 YouTube 原生首页」时先关掉设置面板，再由切换动画收字标、走圆形遮罩（第五百六十六轮，仓库所有者选定）。
 * 面板底下是全屏模糊遮罩，切换时它底下的东西在动（去原生时字标收起；回接管时实时新画面展开、字标滑出），
 * 模糊就得逐帧重算。实测去掉面板模糊后：去原生前 0.5 秒每 250ms 帧数 36～76 → 68～120；
 * 回接管中段 56～80 → 92～120，约 1 秒后那串约 100ms 的帧消失。
 * 原来面板在原生页里只是随容器藏起来、没关，点恢复按钮回接管时面板跟着回来，同样卡。
 */
watch(() => settings.value.useOriginalYouTubePage, (useOriginal) => {
  if (useOriginal)
    showSettings.value = false
})

function syncGlassClasses() {
  const host = document.getElementById('bewlytube')
  const root = appRoot()
  const targets = [host, document.documentElement, root].filter(Boolean) as HTMLElement[]
  for (const el of targets) {
    el.classList.toggle('no-glass', !settings.value.useFrostedGlass)
    el.classList.toggle('glass-reduced', settings.value.reduceFrostedGlass)
    el.classList.toggle('disable-shadow', settings.value.disableShadow)
    el.classList.toggle('disable-glow', settings.value.disableGlow)
    el.classList.toggle('bwt-top-bar-gradient', settings.value.themeGradientTopBar)

    el.classList.toggle('corner-round', settings.value.cornerStyle === 'round')
    el.classList.toggle('corner-rounded', settings.value.cornerStyle === 'rounded')
    el.classList.toggle('corner-square', settings.value.cornerStyle === 'square')
  }
}

watch(
  [
    () => settings.value.useFrostedGlass,
    () => settings.value.reduceFrostedGlass,
    () => settings.value.disableShadow,
    () => settings.value.disableGlow,
    () => settings.value.cornerStyle,
    () => settings.value.themeGradientTopBar,
  ],
  syncGlassClasses,
  { immediate: true },
)

function appRoot() {
  return document.getElementById('bewlytube')?.shadowRoot?.querySelector<HTMLElement>('.bewlytube-app') ?? null
}

const isTopBarHidden = ref(false)
const isAtTop = ref(true)
let lastScrollTop = 0

// 第五百二十五轮：首页每行个数挂在 <html> 上（样式只在外壳生效时匹配，见 common.scss）；自定义 CSS 见 customCSS.ts
watch(() => settings.value.homeGridColumns, (columns) => {
  const root = document.documentElement
  root.classList.toggle('bwt-home-columns-fixed', columns !== 'auto')
  if (columns === 'auto')
    root.style.removeProperty('--bwt-home-columns')
  else
    root.style.setProperty('--bwt-home-columns', columns)
}, { immediate: true })

function syncFontFromSettings() {
  syncCustomFont({
    mode: settings.value.customizeFont,
    preset: settings.value.fontPreset,
    fontFamily: settings.value.fontFamily,
    fontWeight: settings.value.fontWeight,
    fontSizeScale: settings.value.fontSizeScale,
  })
}

watch(
  [
    () => settings.value.customizeFont,
    () => settings.value.fontPreset,
    () => settings.value.fontFamily,
    () => settings.value.fontWeight,
    () => settings.value.fontSizeScale,
  ],
  syncFontFromSettings,
)
onMounted(syncFontFromSettings)

watch(
  [() => settings.value.customizeCSS, () => settings.value.customizeCSSContent],
  ([on, content]) => syncCustomCSS(on, content),
)
onMounted(() => syncCustomCSS(settings.value.customizeCSS, settings.value.customizeCSSContent))

// 第五百二十九轮：页面主题色渐变与壁纸（pageBackdrop.ts）；本地壁纸图片在单独的存储键里
const localWallpaper = useStorageLocal<string>(WALLPAPER_LOCAL_KEY, '', { writeDefaults: false })
watch(
  [
    () => settings.value.themeGradientBackground,
    () => settings.value.wallpaperMode,
    () => settings.value.wallpaperUrl,
    () => settings.value.wallpaperMaskOpacity,
    () => settings.value.wallpaperBlur,
    localWallpaper,
  ],
  () => void syncPageBackdrop({
    gradient: settings.value.themeGradientBackground,
    mode: settings.value.wallpaperMode,
    url: settings.value.wallpaperUrl,
    localImage: localWallpaper.value,
    maskOpacity: settings.value.wallpaperMaskOpacity,
    blur: settings.value.wallpaperBlur,
  }),
  { immediate: true },
)

watch(isTopBarHidden, (hidden) => {
  document.documentElement.classList.toggle('bwt-top-bar-hidden', hidden)
}, { immediate: true })

function onWindowScroll() {
  const top = window.scrollY || document.documentElement.scrollTop
  isAtTop.value = top < 40

  if (!settings.value.autoHideTopBar) {
    isTopBarHidden.value = false
    return
  }

  if (Math.abs(top - lastScrollTop) > 8)
    isTopBarHidden.value = top > lastScrollTop && top > 80
  lastScrollTop = top
}

function onLogoClick() {
  isMoreOpen.value = false
  if (location.pathname === '/' || location.pathname === '') {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  else {
    location.href = 'https://www.youtube.com/'
  }
}

/** `newTab`：404 页以外在新标签页打开（第五百二十二轮）；被浏览器拦下时退回当前页跳转 */
function onSubmitSearch(query: string, newTab: boolean) {
  if (!query.trim())
    return
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query.trim())}`
  if (newTab) {
    const tab = window.open(url, '_blank')
    if (tab) {
      tab.opener = null
      return
    }
  }
  location.href = url
}

/**
 * Dock 外侧按钮：在顶部 = 刷新当前页，否则 = 回到顶部。
 *
 * 第二百八十九轮删自制首页时把原来的 `onRefreshFeed()` 一起删了，换成了「滚到页底」，刷新钮从此变成了「到底部」。
 * 第三百七十七轮改为触发 YouTube 自带的软刷新（主世界转发，见 mainWorld.ts `bwt-soft-reload`），
 * 重新拉取当前页内容、不整页重载；页面上没有 `ytd-app` 时退回整页刷新。
 */
function refreshPage() {
  if (document.querySelector('ytd-app'))
    window.dispatchEvent(new CustomEvent('bwt-soft-reload'))
  else
    location.reload()
}

function backToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function onScrollAction() {
  if (isAtTop.value)
    refreshPage()
  else
    backToTop()
}

onMounted(() => {
  syncGlassClasses()
  window.addEventListener('scroll', onWindowScroll, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onWindowScroll)
})
</script>

<template>
  <div
    class="bewlytube-app"
    :class="{
      'dark': isDark,
      'bewlytube-app--shell': isShellActive,
      'no-glass': !settings.useFrostedGlass,
      'glass-reduced': settings.reduceFrostedGlass,
    }"
  >
    <!-- TopBar 组件 -->
    <TopBar
      v-model:search-query="searchQuery"
      :is-top-bar-hidden="isTopBarHidden"
      @logo-click="onLogoClick"
      @submit-search="onSubmitSearch"
      @account-navigate="onAccountNavigate"
      @open-settings="showSettings = true"
    />

    <!-- Dock 组件 -->
    <Dock
      :is-at-top="isAtTop"
      :can-undo="false"
      :is-item-active="isDockItemActive"
      @select="onDockSelect"
      @open-settings="showSettings = true"
      @scroll-action="onScrollAction"
      @refresh="refreshPage"
      @back-to-top="backToTop"
    />

    <!-- 关闭一律淡出（第五百六十八轮；第 567 轮只有拨开关去原生时淡出），样式在 Settings.vue。
         过渡都在面板子元素上、根元素 `.settings` 自己没有过渡 —— Vue 只按根元素的计算时长判断何时移除，
         不写 `:duration` 会当帧移除、淡出不播（第 567 轮实测） -->
    <Transition name="settings-fade-out" :duration="180">
      <Settings v-if="showSettings" @close="showSettings = false" />
    </Transition>

    <!-- 搜索结果页左上角三联筛选栏（设置打开时自动让位，绝不漂浮在设置面板上方） -->
    <Transition name="panel-fade">
      <div
        v-if="isResultsPage && !showSettings"
        class="search-filters-container"
        :class="{ 'search-filters-container--hidden': isTopBarHidden }"
      >
        <SearchFilters />
      </div>
    </Transition>

    <!-- 展开「更多」产品面板时呈现轻量级浮层，点击遮罩可关闭 -->
    <Transition name="more-fade">
      <div
        v-if="isMoreOpen"
        class="more-overlay"
        @click.self="isMoreOpen = false"
      >
        <div class="more-container">
          <More @navigate="onDockSelect" />
        </div>
      </div>
    </Transition>
  </div>
</template>

<style lang="scss" scoped>
.bewlytube-app {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: var(--bwt-text-1);
  background: var(--bwt-homepage-bg, #ffffff);
  font-family:
    system-ui,
    -apple-system,
    "Segoe UI",
    sans-serif;
}

.bewlytube-app--shell {
  background: transparent;
  pointer-events: none;
}

.bewlytube-app :deep(.top-bar),
.bewlytube-app :deep(.dock-rail),
.bewlytube-app .search-filters-container,
.bewlytube-app .settings {
  pointer-events: auto;
}

.search-filters-container {
  position: absolute;
  top: calc(var(--bwt-top-bar-height, 56px) + 14px);
  left: max(96px, calc(var(--bwt-shell-inset-left, 72px) + 24px));
  z-index: 16;
  display: flex;
  align-items: center;
  pointer-events: auto;
  transition:
    top 320ms cubic-bezier(0.22, 0.61, 0.36, 1),
    left 320ms cubic-bezier(0.22, 0.61, 0.36, 1),
    opacity 240ms ease;
}

.search-filters-container--hidden {
  top: 16px;
}

.bewlytube-app--shell :deep([data-bwt-overlay]) {
  pointer-events: auto;
}

.bewlytube-app--handback :deep(.top-bar),
.bewlytube-app--handback :deep(.dock-rail) {
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 120ms ease;
}

.content {
  flex: 1;
  min-height: 0;
  padding-top: var(--bwt-top-bar-height, 64px);
  overflow-y: auto;
  overflow-x: hidden;
  background: var(--bwt-bg, #ffffff);
  pointer-events: auto;
  box-sizing: border-box;
  transition:
    padding-left 320ms cubic-bezier(0.22, 0.61, 0.36, 1),
    padding-right 320ms cubic-bezier(0.22, 0.61, 0.36, 1),
    padding-bottom 320ms cubic-bezier(0.22, 0.61, 0.36, 1) !important;
}

.content--dock-left {
  padding-left: var(--bwt-shell-inset-left, 72px);
}

.content--dock-right {
  padding-right: var(--bwt-shell-inset-right, 72px);
}

.content--dock-bottom {
  padding-bottom: var(--bwt-shell-inset-bottom, 72px);
}

.main-fade-enter-active,
.main-fade-leave-active {
  transition: opacity 200ms cubic-bezier(0.25, 1, 0.5, 1);
}

.main-fade-enter-from,
.main-fade-leave-to {
  opacity: 0;
}

/* 更多面板浮层：去除全屏高斯模糊淡入淡出，消除巨幅视口掉帧卡顿 */
.more-overlay {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgb(0 0 0 / 45%);
  pointer-events: auto;
}

.more-container {
  max-width: 90vw;
  max-height: 85vh;
  overflow-y: auto;
  border-radius: var(--bwt-radius);
  background: var(--bwt-elevated);
  backdrop-filter: var(--bwt-filter-glass-1);
  box-shadow: var(--bwt-glass-edge), var(--bwt-shadow-3);
  transform: scale(1);
}

.panel-fade-enter-active,
.panel-fade-leave-active {
  transition: opacity 180ms ease;
}

.panel-fade-enter-from,
.panel-fade-leave-to {
  opacity: 0;
}

/* 「更多」面板开合（第五百七十三轮）：原先与搜索筛选栏共用 panel-fade，透明度加在 .more-overlay 上。
   祖先透明度 < 1 会成为背景根，.more-container 的 backdrop-filter 整个淡入期间取不到页面，
   面板先是没有模糊的半透明，最后一帧才跳成毛玻璃。
   改为：遮罩只过渡底色，透明度加在面板自己身上（自身的 backdrop-filter 不受自身透明度截断），做法同 Settings.vue 的关闭淡出 */
.more-fade-enter-active,
.more-fade-leave-active {
  transition: background-color 180ms ease;

  .more-container {
    transition:
      opacity 180ms ease,
      transform 180ms cubic-bezier(0.25, 1, 0.5, 1);
  }
}

.more-fade-enter-from,
.more-fade-leave-to {
  background-color: transparent;

  .more-container {
    opacity: 0;
    transform: scale(0.96) translateY(-6px);
  }
}
</style>
