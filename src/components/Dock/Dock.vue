<script setup lang="ts">
import { useElementSize, useWindowSize } from '@vueuse/core'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { ORIGINAL_PAGE_URLS } from '~/composables/useAppNavigation'
import { useDark } from '~/composables/useDark'
import type { AppPage } from '~/enums/appEnums'
import { settings } from '~/logic'
import { dockItemDef, visibleDockItems } from '~/logic/dock'

import { WATCH_LATER_ARC, WATCH_LATER_TRIANGLE_FILL, WATCH_LATER_TRIANGLE_LINE } from './watchLaterIcon'

const props = defineProps<{
  isAtTop: boolean
  canUndo?: boolean
  isItemActive: (key: string) => boolean
}>()

const emit = defineEmits<{
  (e: 'select', key: string): void
  (e: 'openSettings'): void
  (e: 'scrollAction'): void
  /** 「刷新」与「回到顶部」分开时（第五百二十五轮）各自的动作 */
  (e: 'refresh'): void
  (e: 'backToTop'): void
  (e: 'undoRefresh'): void
}>()

const { isDark, isThemeSwitching, toggleDark } = useDark()
const isInteracting = ref(false)

/**
 * 从 Dock 点了深浅切换、切换还没结束（第三百七十四轮）。
 * 切换期间 View Transition 让 `:hover` 不命中，按钮的悬停放大和图标倾斜会瞬间塌掉、结束后再重播一遍；
 * 这段时间改由这个 JS 状态把悬停态撑住（docs/02 §5.3 坑②：判据用明确的 JS 状态，不靠悬停推断）。
 */
const isThemeHold = ref(false)
watch(isThemeSwitching, (switching) => {
  if (!switching)
    isThemeHold.value = false
})

/**
 * Dock 上的按钮。
 * 由 settings.dockItemsConfig 驱动，在 logic/dock.ts 为唯一真源。
 */
const dockItems = computed(() =>
  visibleDockItems(settings.value.dockItemsConfig)
    .map(i => ({ ...dockItemDef(i.page)!, page: i.page }))
    .filter(i => !!i.icon),
)

/**
 * Dock 隐藏模式：
 * - half: 半隐藏（屏幕边缘露出一半胶囊 50%）
 * - full: 全隐藏（完全移出屏幕 100%，由贴边感应条唤出）
 * - none: 常驻固定（Pinned）
 */
const dockHideMode = computed(() => {
  if (settings.value.halfHideDock)
    return 'half'
  if (settings.value.autoHideDock)
    return 'full'
  return 'none'
})

const dockCanCollapse = computed(() => dockHideMode.value !== 'none')

const dockRailRef = ref<HTMLElement>()

/**
 * Dock 在窗口变小的时候等比例缩放
 */
const { width: dockWidth, height: dockHeight } = useElementSize(dockRailRef)
const { width: windowWidth, height: windowHeight } = useWindowSize()

const dockScale = computed(() => {
  if (!dockWidth.value || !dockHeight.value)
    return 1

  const maxAllowedHeight = windowHeight.value - 180
  const maxAllowedWidth = windowWidth.value - 180

  const heightScale = dockHeight.value > maxAllowedHeight
    ? maxAllowedHeight / dockHeight.value
    : 1
  const widthScale = dockWidth.value > maxAllowedWidth
    ? maxAllowedWidth / dockWidth.value
    : 1

  return Math.min(Math.max(Math.min(heightScale, widthScale), 0.4), 1)
})

const dockScaleVars = computed(() => ({
  '--bwt-dock-scale': String(dockScale.value),
}))

const DOCK_THICKNESS = 56
const isDockHovered = ref(false)
let hoverTimer: number | null = null

function syncShellInsets() {
  const root = document.documentElement
  const scaledThickness = Math.round(DOCK_THICKNESS * dockScale.value) + 16
  const visibleInset = `${Math.min(Math.max(scaledThickness, 10), 72)}px`
  // 普通常驻模式留出完整避让；半隐藏留 14px；全隐藏留 0px
  const inset = dockHideMode.value === 'none'
    ? visibleInset
    : (dockHideMode.value === 'half' ? '14px' : '0px')
  root.style.setProperty('--bwt-shell-inset-left', settings.value.dockPosition === 'left' ? inset : '0px')
  root.style.setProperty('--bwt-shell-inset-right', settings.value.dockPosition === 'right' ? inset : '0px')
  root.style.setProperty('--bwt-shell-inset-bottom', settings.value.dockPosition === 'bottom' ? inset : '0px')
  root.style.setProperty('--bwt-dock-width', inset)
  root.classList.toggle('bwt-dock-pinned', dockHideMode.value === 'none')
  root.classList.toggle('bwt-dock-unpinned', dockHideMode.value !== 'none')
  root.classList.toggle('bwt-dock-left', settings.value.dockPosition === 'left')
  root.classList.toggle('bwt-dock-right', settings.value.dockPosition === 'right')
  root.classList.toggle('bwt-dock-bottom', settings.value.dockPosition === 'bottom')
}

watch(dockScale, syncShellInsets)

function onMouseEnter() {
  if (hoverTimer) {
    clearTimeout(hoverTimer)
    hoverTimer = null
  }
  isDockHovered.value = true
}

function onMouseLeave() {
  if (!dockCanCollapse.value)
    return
  if (isThemeSwitching.value || isInteracting.value)
    return
  if (hoverTimer)
    clearTimeout(hoverTimer)
  hoverTimer = window.setTimeout(() => {
    if (isThemeSwitching.value || isInteracting.value)
      return
    isDockHovered.value = false
    hoverTimer = null
  }, 420)
}

watch(isThemeSwitching, (switching) => {
  if (switching) {
    if (hoverTimer) {
      clearTimeout(hoverTimer)
      hoverTimer = null
    }
  }
})

watch([dockCanCollapse, () => settings.value.halfHideDock, () => settings.value.autoHideDock], () => {
  syncShellInsets()
})

watch(() => settings.value.dockPosition, () => {
  syncShellInsets()
})

/**
 * 跨整页重载保留 Dock 的展开状态（第三百七十四轮）。
 *
 * 点 Dock 导航有时仍是整页重载（播放页上没有原生入口；外壳与系统主题不一致时 YouTube 自己会带
 * `?themeRefresh=1` 重载）。Dock 跟着重建，`isDockHovered` 回到 false，指针还停在按钮上 Dock 却缩回去了。
 * 卸载前若是展开的（可收起模式下），就记一个时间戳；新页面挂载时 5 秒内的记录视为同一次操作，直接以展开态出现，
 * 等指针第一次移动、且不在 Dock 上时，再走原来的收起逻辑。
 */
const DOCK_HANDOFF_KEY = 'bwt-dock-expanded-at'
const DOCK_HANDOFF_TTL = 5000

function saveDockHandoff() {
  try {
    if (dockCanCollapse.value && isDockHovered.value)
      sessionStorage.setItem(DOCK_HANDOFF_KEY, String(Date.now()))
    else
      sessionStorage.removeItem(DOCK_HANDOFF_KEY)
  }
  catch {}
}

function onFirstPointerMove(e: PointerEvent) {
  document.removeEventListener('pointermove', onFirstPointerMove, true)
  if (dockRailRef.value && !e.composedPath().includes(dockRailRef.value))
    onMouseLeave()
}

function restoreDockHandoff() {
  let savedAt = 0
  try {
    savedAt = Number(sessionStorage.getItem(DOCK_HANDOFF_KEY)) || 0
    sessionStorage.removeItem(DOCK_HANDOFF_KEY)
  }
  catch {}
  // 不在这里判 dockCanCollapse：此刻 settings 还在从 chrome.storage 异步读取，halfHideDock 仍是默认 false。
  // 常驻模式下 isDockHovered 为 true 不影响任何样式，onMouseLeave 在常驻模式下也会直接返回
  if (!savedAt || Date.now() - savedAt > DOCK_HANDOFF_TTL)
    return
  isDockHovered.value = true
  document.addEventListener('pointermove', onFirstPointerMove, true)
}

restoreDockHandoff()

onMounted(() => {
  syncShellInsets()
  window.addEventListener('pagehide', saveDockHandoff)
})

onBeforeUnmount(() => {
  if (hoverTimer)
    clearTimeout(hoverTimer)
  window.removeEventListener('pagehide', saveDockHandoff)
  document.removeEventListener('pointermove', onFirstPointerMove, true)
})

watch(
  () => [settings.value.autoHideDock, settings.value.halfHideDock] as const,
  ([auto, half]) => {
    if (auto)
      settings.value.dockHidePreference = 'auto'
    else if (half)
      settings.value.dockHidePreference = 'half'
  },
  { immediate: true },
)

function onToggleDockItems() {
  settings.value.dockItemsCollapsed = !settings.value.dockItemsCollapsed
}

/**
 * 图钉点击的一次性动效（第三百七十五轮）：每点一次计数加一，作为图标的 key 让它重建，动画从头播。
 * 初值 0 不挂动画类，页面加载时不会自己播一遍。
 */
const pinStamp = ref(0)

/**
 * 在顶部点「刷新」时图标转一圈（第三百七十七轮）。刷新不再滚动页面，按钮停在原地，需要一个点击反馈。
 * 用类名开关、动画结束时撤掉，不改 key（第三百七十六轮的 key 撞车就出在用计数作 key 上）
 */
const isRefreshSpinning = ref(false)

function onScrollAction() {
  if (props.isAtTop)
    isRefreshSpinning.value = true
  emit('scrollAction')
}

function onRefresh() {
  isRefreshSpinning.value = true
  emit('refresh')
}

function onToggleDockPin() {
  pinStamp.value++
  if (dockCanCollapse.value) {
    settings.value.autoHideDock = false
    settings.value.halfHideDock = false
  }
  else {
    if (settings.value.dockHidePreference === 'auto') {
      settings.value.autoHideDock = true
      settings.value.halfHideDock = false
    }
    else {
      settings.value.halfHideDock = true
      settings.value.autoHideDock = false
      settings.value.dockHidePreference = 'half'
    }
  }
}

let lastPressTime = 0

/**
 * 只有「不带修饰键的左键」才由 Dock 自己做站内跳转。
 * 右键、中键、Ctrl / ⌘ / Shift / Alt + 点击交给浏览器按链接默认行为处理（右键菜单、新标签页、新窗口）。
 * 第 288 轮起导航项在 pointerdown 就跳转且不分按键，右键一按下页面就走了，右键菜单出不来。
 */
function isPlainPrimaryPress(e: MouseEvent) {
  return e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey
}

function onNavPointerDown(e: PointerEvent, page: AppPage) {
  if (isPlainPrimaryPress(e))
    handlePress(() => emit('select', page), true)
}

function onNavClick(e: MouseEvent, page: AppPage) {
  if (!isPlainPrimaryPress(e))
    return
  e.preventDefault()
  handlePress(() => emit('select', page), false)
}

/**
 * 确保 Dock 按钮既享有 pointerdown 瞬时响应，又保证 click 在任何环境下 100% 不丢失
 */
function handlePress(action: () => void, isPointer = false) {
  const now = Date.now()
  if (isPointer) {
    lastPressTime = now
    action()
  }
  else {
    if (now - lastPressTime < 350)
      return
    action()
  }
}

function onOpenSettings() {
  emit('openSettings')
}

function onToggleDark(e: MouseEvent) {
  isInteracting.value = true
  if (hoverTimer) {
    clearTimeout(hoverTimer)
    hoverTimer = null
  }
  isDockHovered.value = true
  isThemeHold.value = true
  toggleDark(e)
  setTimeout(() => {
    isInteracting.value = false
  }, 800)
}
</script>

<template>
  <!-- 全隐藏模式下的贴边感应区，鼠标触碰立即唤出 Dock -->
  <div
    v-if="dockHideMode === 'full' && !isDockHovered"
    class="dock-edge"
    :class="`dock-edge--${settings.dockPosition}`"
    @mouseenter="onMouseEnter"
  />

  <div
    ref="dockRailRef"
    class="dock-rail"
    :style="dockScaleVars"
    :class="[
      `dock-rail--${settings.dockPosition}`,
      {
        'dock-rail--can-collapse': dockCanCollapse,
        'dock-rail--hovered': isDockHovered,
        'dock-rail--half': dockHideMode === 'half',
        'dock-rail--full': dockHideMode === 'full',
      },
    ]"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <div
      class="dock-body"
      :class="[
        `dock-body--${settings.dockPosition}`,
        {
          'dock-body--half-hide': dockHideMode === 'half' && !isDockHovered,
          'dock-body--full-hide': dockHideMode === 'full' && !isDockHovered,
          'dock-body--hovered': isDockHovered,
        },
      ]"
    >
      <nav
        class="dock bwt-nav"
        :class="[
          `dock--${settings.dockPosition}`,
          {
            'dock--items-collapsed': settings.dockItemsCollapsed,
            'dock--theme-switching': isThemeSwitching,
          },
        ]"
      >
        <!-- 收放开关（对调箭头朝向，确保放大与缩小语义直观符合预期） -->
        <button
          class="dock__item bwt-pill"
          :title="settings.dockItemsCollapsed ? $t('app.dock_expand') : $t('app.dock_collapse')"
          @pointerdown="handlePress(onToggleDockItems, true)"
          @click="handlePress(onToggleDockItems, false)"
        >
          <span
            class="i-mingcute:up-line dock__fold-icon"
            :class="{ 'dock__fold-icon--flipped': !settings.dockItemsCollapsed }"
          />
        </button>

        <!-- 会收起的导航项 -->
        <div class="dock__fold">
          <!-- 有原生地址的项渲染成链接，右键 / 中键 / 修饰键点击可在新标签页打开；「更多」没有地址，仍是按钮 -->
          <component
            :is="ORIGINAL_PAGE_URLS[item.page] ? 'a' : 'button'"
            v-for="item in dockItems" :key="item.page"
            :href="ORIGINAL_PAGE_URLS[item.page] || undefined"
            class="dock__item bwt-pill"
            :class="{ 'bwt-pill--active': isItemActive(item.page) }"
            :title="$t(item.labelKey)"
            @pointerdown="onNavPointerDown($event, item.page)"
            @click="onNavClick($event, item.page)"
          >
            <!-- 「更多」画三个独立圆点，悬停时依次放大缩小（docs/02 §6 第 34 条） -->
            <span v-if="item.motion === 'dots'" class="dock__icon dock__dots">
              <i /><i /><i />
            </span>
            <!-- 「稍后观看」用内联矢量：外圈圆弧不动，悬停时播放三角转走、两条竖杠转出变成暂停（docs/02 §6 第 34 条） -->
            <svg
              v-else-if="item.motion === 'pause'"
              class="dock__icon dock__pause"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path class="dock__pause-arc" fill="currentColor" :d="WATCH_LATER_ARC" />
              <path
                class="dock__pause-tri"
                fill="currentColor"
                :d="isItemActive(item.page) ? WATCH_LATER_TRIANGLE_FILL : WATCH_LATER_TRIANGLE_LINE"
              />
              <rect
                class="dock__pause-bar" x="9.2" y="8.3" width="1.9" height="7.4"
                rx="0.95" fill="currentColor"
              />
              <rect
                class="dock__pause-bar" x="13" y="8.3" width="1.9" height="7.4"
                rx="0.95" fill="currentColor"
              />
            </svg>
            <span
              v-else
              class="dock__icon"
              :class="[
                isItemActive(item.page) ? item.iconActivated : item.icon,
                item.motion && `dock__icon--${item.motion}`,
              ]"
            />
          </component>

          <div class="dock__divider" />
        </div>

        <!-- Theme + settings -->
        <button
          v-if="!settings.disableLightDarkModeSwitcherOnDock"
          class="dock__item bwt-pill"
          :class="{ 'dock__item--holding': isThemeHold }"
          :title="isDark ? $t('top_bar.light_mode') : $t('top_bar.dark_mode')"
          @pointerdown="handlePress(() => onToggleDark($event), true)"
          @click="handlePress(() => onToggleDark($event), false)"
        >
          <!-- 日月交替：旧图标转出淡出、新图标带回弹转入，两者叠在同一格里。
               只在深浅切换期间（isThemeSwitching：点击切换，或第四百一十四轮起的系统深浅切换）走 CSS 动画（第四百一十三轮）：页面加载时设置读入同样会让
               isDark 翻转，那次离场的下一帧回调实测不执行，旧图标停在 dock-swap-leave-from、与新图标叠成一团；
               :css="false" 时 Vue 直接完成进离场，不依赖下一帧 -->
          <span class="dock__icon dock__icon--tilt dock__swap">
            <Transition name="dock-swap" :css="isThemeSwitching">
              <span
                :key="isDark ? 'sun' : 'moon'"
                class="dock__swap-icon"
                :class="isDark ? 'i-mingcute:sun-line' : 'i-mingcute:moon-line'"
              />
            </Transition>
          </span>
        </button>

        <button
          class="dock__item bwt-pill"
          :title="$t('top_bar.settings')"
          @pointerdown="handlePress(onOpenSettings, true)"
          @click="handlePress(onOpenSettings, false)"
        >
          <span class="dock__icon dock__icon--spin i-mingcute:settings-3-line" />
        </button>

        <div class="dock__divider" />

        <!-- Pin 按钮：切换固定与自动隐藏 -->
        <button
          class="dock__item bwt-pill"
          :title="dockCanCollapse ? $t('app.pin_dock') : $t('app.auto_hide_dock')"
          @pointerdown="handlePress(onToggleDockPin, true)"
          @click="handlePress(onToggleDockPin, false)"
        >
          <span
            :key="pinStamp"
            class="dock__icon dock__icon--press"
            :class="[
              dockCanCollapse ? 'i-mingcute:pin-line' : 'i-mingcute:pin-fill',
              { 'dock__icon--stamp': pinStamp > 0 },
            ]"
          />
        </button>
      </nav>

      <!-- 外侧回到顶部 / 刷新动作按钮 -->
      <div class="dock-actions">
        <!-- 第五百二十五轮：设置「分离回到顶部与刷新按钮」打开时，刷新常驻，回到顶部只在离开顶部后出现 -->
        <template v-if="settings.backToTopAndRefreshButtonsAreSeparated">
          <button
            class="dock-actions__btn bwt-pill"
            :title="$t('home.refresh')"
            @pointerdown="handlePress(onRefresh, true)"
            @click="handlePress(onRefresh, false)"
          >
            <span
              class="dock__icon dock__icon--refresh i-mingcute:refresh-2-line"
              :class="{ 'dock__icon--refresh-spin': isRefreshSpinning }"
              @animationend="isRefreshSpinning = false"
            />
          </button>
          <Transition name="dock-action-fade">
            <button
              v-if="!isAtTop"
              class="dock-actions__btn bwt-pill"
              :title="$t('home.back_to_top')"
              @pointerdown="handlePress(() => emit('backToTop'), true)"
              @click="handlePress(() => emit('backToTop'), false)"
            >
              <span class="dock__icon dock__icon--rise i-mingcute:arrow-up-line" />
            </button>
          </Transition>
        </template>
        <button
          v-else
          class="dock-actions__btn bwt-pill"
          :title="isAtTop ? $t('home.refresh') : $t('home.back_to_top')"
          @pointerdown="handlePress(onScrollAction, true)"
          @click="handlePress(onScrollAction, false)"
        >
          <!-- 刷新 ↔ 回到顶部换图标时做转场（第三百七十六轮）；两个分支各给固定 key，
               上一轮刷新图标用计数作 key，与 v-else 自动分配的 key 撞成同一个值，图标被原地复用、换不过来 -->
          <span class="dock__swap">
            <Transition :name="isAtTop ? 'dock-to-refresh' : 'dock-to-top'">
              <span
                v-if="isAtTop"
                key="refresh"
                class="dock__icon dock__icon--refresh i-mingcute:refresh-2-line"
                :class="{ 'dock__icon--refresh-spin': isRefreshSpinning }"
                @animationend="isRefreshSpinning = false"
              />
              <span v-else key="top" class="dock__icon dock__icon--rise i-mingcute:arrow-up-line" />
            </Transition>
          </span>
        </button>
        <button
          v-if="settings.enableUndoRefreshButton && canUndo"
          class="dock-actions__btn dock-actions__btn--accent bwt-pill"
          :title="$t('common.undo')"
          @pointerdown="handlePress(() => emit('undoRefresh'), true)"
          @click="handlePress(() => emit('undoRefresh'), false)"
        >
          <span class="i-mingcute:back-line" />
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dock-edge {
  position: fixed;
  z-index: 10001;
  pointer-events: auto;
}

.dock-edge--left {
  top: 0;
  left: 0;
  width: 16px;
  height: 100vh;
}

.dock-edge--right {
  top: 0;
  right: 0;
  width: 16px;
  height: 100vh;
}

.dock-edge--bottom {
  bottom: 0;
  left: 0;
  width: 100vw;
  height: 16px;
}

.dock-rail {
  position: fixed;
  z-index: 10000;
  display: flex;
  align-items: center;
  pointer-events: none;
}

.dock-rail--can-collapse {
  pointer-events: auto;
}

/* 全隐藏未展开时禁止阻挡页面点击，由 dock-edge 负责唤出 */
.dock-rail--full:not(.dock-rail--hovered) {
  pointer-events: none;
}

.dock-rail--left {
  top: 50%;
  left: 0;
  padding-left: 12px;
  width: 68px;
  max-width: 68px;
  box-sizing: border-box;
  flex-direction: column;
  transform: translateY(-50%) scale(var(--bwt-dock-scale, 1));
  transform-origin: left center;
}

.dock-rail--right {
  top: 50%;
  right: 0;
  padding-right: 12px;
  width: 68px;
  max-width: 68px;
  box-sizing: border-box;
  flex-direction: column;
  transform: translateY(-50%) scale(var(--bwt-dock-scale, 1));
  transform-origin: right center;
}

.dock-rail--bottom {
  bottom: 0;
  left: 50%;
  padding-bottom: 12px;
  height: 68px;
  max-height: 68px;
  box-sizing: border-box;
  flex-direction: row;
  transform: translateX(-50%) scale(var(--bwt-dock-scale, 1));
  transform-origin: center bottom;
}

/* 半隐藏模式下的侧边感应扩大热区，确保移近露出的半截胶囊能平滑展开，同时避免未悬停时过度延展遮挡页面左侧控件 */
.dock-rail--left.dock-rail--half:not(.dock-rail--hovered),
.dock-rail--right.dock-rail--half:not(.dock-rail--hovered) {
  pointer-events: none;
}

.dock-rail--half::before {
  content: "";
  position: absolute;
  pointer-events: auto;
  z-index: -1;
}

.dock-rail--left.dock-rail--half:not(.dock-rail--hovered)::before {
  top: -24px;
  bottom: -24px;
  left: -20px;
  width: 64px;
  right: auto;
}

.dock-rail--left.dock-rail--half.dock-rail--hovered::before {
  top: -24px;
  bottom: -24px;
  left: -20px;
  right: -12px;
}

.dock-rail--right.dock-rail--half:not(.dock-rail--hovered)::before {
  top: -24px;
  bottom: -24px;
  right: -20px;
  width: 64px;
  left: auto;
}

.dock-rail--right.dock-rail--half.dock-rail--hovered::before {
  top: -24px;
  bottom: -24px;
  right: -20px;
  left: -12px;
}

.dock-rail--bottom.dock-rail--half::before {
  left: -24px;
  right: -24px;
  bottom: -20px;
  top: -24px;
}

.dock-body {
  position: relative;
  display: flex;
  align-items: center;
  pointer-events: auto;
  transform: translate(0, 0);
  opacity: 1;
  transition:
    transform 300ms cubic-bezier(0.25, 1, 0.5, 1),
    opacity 300ms ease;
  /* 只声明 transform：will-change 里带 opacity 会让 .dock-body 成为背景采样根，
     里面 nav.dock 与小圆钮的 backdrop-filter 就糊不到页面（docs/02 §5.3 坑 ⑪，第三百五十三轮） */
  will-change: transform;
}

.dock-body--left,
.dock-body--right {
  flex-direction: column;
  width: 56px;
}

.dock-body--bottom {
  flex-direction: row;
  height: 56px;
}

/* 半隐藏：屏幕边缘露出一半（50% 胶囊露出） */
.dock-body--left.dock-body--half-hide {
  transform: translateX(calc(-50% - 12px));
}

.dock-body--right.dock-body--half-hide {
  transform: translateX(calc(50% + 12px));
}

.dock-body--bottom.dock-body--half-hide {
  transform: translateY(calc(50% + 12px));
}

/* 半隐藏不再压暗到 0.8（第三百五十三轮）：父层 opacity < 1 会截断子元素的背景采样；
   挂在玻璃自身上也会让 20% 未模糊的背景直接透出来，两种都不是毛玻璃 */

/* 全隐藏：完全隐藏出屏幕视口（移出 100%，透明度归零） */
.dock-body--left.dock-body--full-hide {
  transform: translateX(calc(-100% - 24px));
  opacity: 0;
  pointer-events: none;
}

.dock-body--right.dock-body--full-hide {
  transform: translateX(calc(100% + 24px));
  opacity: 0;
  pointer-events: none;
}

.dock-body--bottom.dock-body--full-hide {
  transform: translateY(calc(100% + 24px));
  opacity: 0;
  pointer-events: none;
}

.dock {
  box-sizing: border-box;
  gap: 8px;
  align-items: center;
  /* 只留毛玻璃标准的一圈发丝描边（--bwt-glass-edge，实色模式下同样生效）；
     原先再叠一圈 1px 实线边框，两圈读起来像玻璃倒角（第三百三十一轮去掉） */
  box-shadow: var(--bwt-glass-edge), var(--bwt-shadow-2);
}

.dock--left,
.dock--right {
  flex-direction: column;
  width: 56px;
  min-width: 56px;
  max-width: 56px;
}

.dock--bottom {
  flex-direction: row;
  height: 56px;
  min-height: 56px;
  max-height: 56px;
}

.dock-actions {
  position: absolute;
  display: flex;
  gap: 8px;
}

.dock-body--left .dock-actions,
.dock-body--right .dock-actions {
  top: calc(100% + 12px);
  left: 50%;
  transform: translateX(-50%);
  flex-direction: column;
  align-items: center;
}

.dock-body--bottom .dock-actions {
  top: 50%;
  left: calc(100% + 12px);
  transform: translateY(-50%);
  flex-direction: row;
  align-items: center;
}

.dock-action-fade-enter-active,
.dock-action-fade-leave-active {
  transition: opacity 200ms ease;
}

.dock-action-fade-enter-from,
.dock-action-fade-leave-to {
  opacity: 0;
}

.dock-actions__btn {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  font-size: 20px;
  /* 回到顶部 / 刷新独立浮在页面上（不在 Dock 容器里），所以它自己就是一块毛玻璃：
     与参考蓝本 back-to-top 按钮一致 —— 半透明面板底 + 模糊 + 发丝描边 + 投影 */
  background: var(--bwt-material-fill);
  backdrop-filter: var(--bwt-material-blur);
  box-shadow: var(--bwt-glass-edge), var(--bwt-shadow-2);
}

.dock-actions__btn:hover {
  transform: scale(1.1);
  color: var(--bwt-theme-color);
}

.dock-actions__btn:active {
  transform: scale(0.9);
}

.dock-actions__btn--accent {
  color: var(--bwt-theme-color);
}

.dock__item {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 40px;
  min-width: 40px;
  max-width: 40px;
  height: 40px;
  min-height: 40px;
  max-height: 40px;
  box-sizing: border-box;
  font-size: 20px;
  text-decoration: none;
  /* 与 .bwt-pill / 参考蓝本 Dock 图标项同一套回弹（第三百七十三轮）：此前这里另写了 220ms、无回弹的曲线，
     把 nav.scss 里的回弹盖掉了，悬停只是生硬地放大 */
  transition:
    transform 300ms cubic-bezier(0.34, 2, 0.6, 1),
    background 300ms ease,
    background-color 300ms ease,
    color 300ms ease,
    box-shadow 600ms ease;
  will-change: transform, box-shadow;
}

.dock__item:hover {
  transform: scale(1.1);
}

/* 按下缩到 0.9（同蓝本）。Dock 的动作在 pointerdown 就执行（handlePress），缩小不会造成 nav.scss 里记的点击死区 */
.dock__item:active {
  transform: scale(0.9);
  transition-duration: 120ms;
}

/* 图标小动效（参考蓝本）：设置齿轮悬停时 2 秒缓缓转半圈；主题日月图标带回弹地倾斜 */
.dock__icon {
  display: inline-block;
}

.dock__icon--spin {
  transition: transform 2000ms ease-out;
}

.dock__item:hover .dock__icon--spin {
  transform: rotate(180deg);
}

.dock__icon--tilt {
  transition: transform 500ms cubic-bezier(0.34, 2, 0.6, 1);
}

.dock__item:hover .dock__icon--tilt {
  transform: rotate(-25deg);
}

/* 深浅切换期间（第三百七十四轮）：
   ① View Transition 期间 :hover 不命中 —— 点过的主题按钮由 JS 状态撑住悬停态，不塌回再重播；
   ② useDark 往影子根注入了 `* { transition: none !important }`（防止颜色渐变被拍进快照）——
      这里只给 Dock 按钮把 transform 过渡还回来，按下 → 松开的回弹不被掐断；颜色过渡照旧禁用 */
.dock__item--holding:not(:active) {
  transform: scale(1.1);
}

.dock__item--holding .dock__icon--tilt {
  transform: rotate(-25deg);
}

.dock--theme-switching .dock__item {
  transition: transform 300ms cubic-bezier(0.34, 2, 0.6, 1) !important;
}

.dock--theme-switching .dock__icon--tilt {
  transition: transform 500ms cubic-bezier(0.34, 2, 0.6, 1) !important;
}

/* ───── 各按钮图标小动效（第三百七十五轮，docs/02 §6 第 34 条）─────
   只动 transform / opacity；一次性的用关键帧（悬停进入时播一遍），持续的用过渡（悬停期间保持） */

/* 日月交替：两张图标叠在同一格，旧的转出淡出，新的带回弹转入 */
.dock__swap {
  display: inline-grid;
}

.dock__swap > * {
  grid-area: 1 / 1;
}

.dock-swap-enter-active {
  transition:
    transform 500ms cubic-bezier(0.34, 2, 0.6, 1),
    opacity 250ms ease;
}

.dock-swap-leave-active {
  transition:
    transform 300ms ease-in,
    opacity 200ms ease;
}

.dock-swap-enter-from {
  transform: rotate(-90deg) scale(0.4);
  opacity: 0;
}

.dock-swap-leave-to {
  transform: rotate(90deg) scale(0.4);
  opacity: 0;
}

/* 日月交替就发生在深浅切换期间，同样要从 `transition: none !important` 里还回来 */
.dock--theme-switching .dock-swap-enter-active {
  transition:
    transform 500ms cubic-bezier(0.34, 2, 0.6, 1),
    opacity 250ms ease !important;
}

.dock--theme-switching .dock-swap-leave-active {
  transition:
    transform 300ms ease-in,
    opacity 200ms ease !important;
}

/* 首页：上跳再回弹 */
@keyframes dock-hop {
  0%,
  100% {
    transform: none;
  }
  35% {
    transform: translateY(-4px);
  }
  65% {
    transform: translateY(1px);
  }
}

.dock__item:hover .dock__icon--hop {
  animation: dock-hop 520ms ease-out;
}

/* 订阅：左右轻摆 */
@keyframes dock-sway {
  0%,
  100% {
    transform: none;
  }
  20% {
    transform: rotate(-12deg);
  }
  45% {
    transform: rotate(9deg);
  }
  70% {
    transform: rotate(-4deg);
  }
}

.dock__item:hover .dock__icon--sway {
  animation: dock-sway 600ms ease-out;
}

/* 播放列表：往右滑再回来 */
@keyframes dock-nudge {
  0%,
  100% {
    transform: none;
  }
  40% {
    transform: translateX(3px);
  }
  70% {
    transform: translateX(-1px);
  }
}

.dock__item:hover .dock__icon--nudge {
  animation: dock-nudge 480ms ease-out;
}

/* 喜欢：大拇指竖起来，再按下去（第三百七十六轮：原为上翘后一直保持） */
.dock__icon--raise {
  transform-origin: 30% 80%;
}

@keyframes dock-raise {
  0%,
  100% {
    transform: none;
  }
  35% {
    transform: rotate(-20deg);
  }
  55% {
    transform: rotate(-15deg);
  }
  80% {
    transform: translateY(1.5px) scale(0.9);
  }
}

.dock__item:hover .dock__icon--raise {
  animation: dock-raise 700ms ease-out;
}

/* 历史记录：闹钟摇铃，左右摆幅逐次减小（第三百八十九轮后改，原为整盘转一圈，像加载转圈；
   第三百九十八轮时钟图标从「稍后观看」移给「历史记录」，动效随图标走）。
   图标是单张遮罩图，表针不能单独转，用整体摆动表达「提醒」 */
@keyframes dock-ring {
  0%,
  100% {
    transform: none;
  }
  12% {
    transform: rotate(-16deg);
  }
  28% {
    transform: rotate(13deg);
  }
  44% {
    transform: rotate(-9deg);
  }
  60% {
    transform: rotate(6deg);
  }
  76% {
    transform: rotate(-3deg);
  }
}

.dock__item:hover .dock__icon--ring {
  animation: dock-ring 620ms ease-in-out;
}

/* 稍后观看（第三百九十九轮，替换第 398 轮的整体压扁弹起）：carplay 图标拆成内联矢量，
   悬停时内部播放三角边转 90° 边缩小淡出，两条竖杠从横躺转立、伸长出现，变成暂停；
   移开时反向变回三角。用过渡而非关键帧，悬停期间停在暂停态 */
.dock__pause {
  /* 与 unocss.config.ts 中 presetIcons 的 1.2em 保持一致（第五百三十四轮，原 1em 比相邻图标小一圈） */
  width: 1.2em;
  height: 1.2em;
  overflow: visible;
  transition: transform 300ms ease;
}

/* 第四百轮：悬停时整个图标放大一点并保持，外圈圆弧绕圆心摆一下（先逆时针、过冲回来、落回原位） */
.dock__item:hover .dock__pause {
  transform: scale(1.15);
  transition: transform 360ms cubic-bezier(0.34, 2, 0.6, 1);
}

.dock__pause-arc {
  transform-origin: 12px 12px;
}

@keyframes dock-arc-swing {
  0%,
  100% {
    transform: none;
  }
  30% {
    transform: rotate(-35deg);
  }
  60% {
    transform: rotate(14deg);
  }
  82% {
    transform: rotate(-4deg);
  }
}

.dock__item:hover .dock__pause-arc {
  animation: dock-arc-swing 640ms ease-out;
}

.dock__pause-tri {
  /* 播放三角的重心（视图坐标），绕它转才不会甩出圆弧 */
  transform-origin: 11.07px 12px;
  transition:
    transform 320ms ease-in,
    opacity 220ms ease 100ms;
}

.dock__pause-bar {
  transform-box: fill-box;
  transform-origin: center;
  transform: rotate(-90deg) scaleY(0.2);
  opacity: 0;
  transition:
    transform 260ms ease-in,
    opacity 160ms ease;
}

.dock__item:hover .dock__pause-tri {
  transform: rotate(90deg) scale(0.3);
  opacity: 0;
  transition:
    transform 320ms ease-in,
    opacity 200ms ease 120ms;
}

.dock__item:hover .dock__pause-bar {
  transform: none;
  opacity: 1;
  transition:
    transform 420ms cubic-bezier(0.34, 2, 0.6, 1) 140ms,
    opacity 200ms ease 140ms;
}

/* 更多：三个圆点依次放大缩小 */
.dock__dots {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}

.dock__dots i {
  display: block;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: currentColor;
}

@keyframes dock-dot {
  0%,
  100% {
    transform: none;
  }
  50% {
    transform: scale(1.6);
  }
}

.dock__item:hover .dock__dots i {
  animation: dock-dot 420ms ease-in-out;
}

.dock__item:hover .dock__dots i:nth-child(2) {
  animation-delay: 120ms;
}

.dock__item:hover .dock__dots i:nth-child(3) {
  animation-delay: 240ms;
}

/* 图钉：悬停时轻轻拔起（上抬 + 侧倾，柔和减速不回弹）；点击时从拔起处按下去、触底轻压扁，再回到悬停姿态。
   原为强回弹歪 10°、点击先放大上抬再压扁并停在歪斜处，动作生硬（第三百八十九轮后改） */
.dock__icon--press {
  transition: transform 260ms cubic-bezier(0.22, 0.61, 0.36, 1);
}

.dock__item:hover .dock__icon--press {
  transform: translateY(-2px) rotate(-12deg);
}

@keyframes dock-stamp {
  0% {
    transform: translateY(-2px) rotate(-12deg);
  }
  35% {
    transform: translateY(2px) rotate(0deg) scale(1.08, 0.86);
  }
  60% {
    transform: translateY(-1px) rotate(-4deg) scale(0.97, 1.04);
  }
  100% {
    transform: translateY(-2px) rotate(-12deg);
  }
}

.dock__icon--stamp {
  animation: dock-stamp 420ms cubic-bezier(0.22, 0.61, 0.36, 1);
}

/* 外侧刷新钮：悬停转半圈 */
.dock__icon--refresh {
  transition: transform 500ms cubic-bezier(0.34, 1.6, 0.6, 1);
}

.dock-actions__btn:hover .dock__icon--refresh {
  transform: rotate(180deg);
}

/* 回到顶部：箭头上弹，悬停期间保持 */
.dock__icon--rise {
  transition: transform 400ms cubic-bezier(0.34, 2, 0.6, 1);
}

.dock-actions__btn:hover .dock__icon--rise {
  transform: translateY(-3px);
}

/* 点「刷新」：从悬停的半圈处再转满一圈（终点与悬停态重合，不跳） */
@keyframes dock-refresh-spin {
  from {
    transform: rotate(180deg);
  }
  to {
    transform: rotate(540deg);
  }
}

.dock__icon--refresh-spin {
  animation: dock-refresh-spin 650ms cubic-bezier(0.22, 0.61, 0.36, 1);
}

/* 刷新 ↔ 回到顶部换图标的转场（第三百七十六轮），两张图标叠在同一格（.dock__swap）。
   往下滚 → 箭头：刷新图标转着缩小淡出，箭头从下方弹上来；
   回到顶部 → 刷新：箭头往上飞走淡出，刷新图标转着放大进来。
   带 .dock-actions__btn .dock__swap 前缀并放在悬停规则之后：否则悬停态的 transform 与 .dock__icon--rise 的 transition
   优先级更高，转场只剩透明度在变 */
.dock-actions__btn .dock__swap .dock-to-top-enter-active,
.dock-actions__btn .dock__swap .dock-to-refresh-enter-active {
  transition:
    transform 500ms cubic-bezier(0.34, 1.6, 0.6, 1),
    opacity 250ms ease;
}

.dock-actions__btn .dock__swap .dock-to-top-leave-active,
.dock-actions__btn .dock__swap .dock-to-refresh-leave-active {
  transition:
    transform 350ms ease-in,
    opacity 250ms ease;
}

.dock-actions__btn .dock__swap .dock-to-top-leave-to {
  transform: rotate(360deg) scale(0.4);
  opacity: 0;
}

.dock-actions__btn .dock__swap .dock-to-top-enter-from {
  transform: translateY(10px);
  opacity: 0;
}

.dock-actions__btn .dock__swap .dock-to-refresh-leave-to {
  transform: translateY(-12px);
  opacity: 0;
}

.dock-actions__btn .dock__swap .dock-to-refresh-enter-from {
  transform: rotate(-180deg) scale(0.4);
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .dock__icon,
  .dock__icon *,
  .dock__dots i {
    animation: none !important;
    transition: none !important;
  }
}

.dock__divider {
  width: 24px;
  height: 1px;
  margin: 2px auto;
  background: var(--bwt-border-color);
}

.dock--bottom .dock__divider {
  width: 1px;
  height: 24px;
  margin: auto 2px;
}

.dock__fold {
  display: flex;
  flex-direction: inherit;
  align-items: center;
  width: 100%;
  gap: 8px;
  /* 收放用真实尺寸在 0 与 auto 之间过渡（第三百七十三轮）。原先 max-height 0 ↔ 1200px：内容只有约 290px，
     展开 25ms 内就跳到 196px；且展开态 overflow: visible 是立即生效的，按钮第一帧就整排露出来。
     两种状态都 overflow: clip：过程中按钮被平滑裁出；24px 的 clip margin 留给悬停放大、外环与投影，展开后不被切 */
  interpolate-size: allow-keywords;
  height: auto;
  /* 它是 Dock 纵向 flex 容器的子项：默认 min-height: auto 以内容尺寸为下限（overflow: clip 不算滚动容器，下限照样生效），
     高度过渡会被顶在内容高度上、只剩间距在缩，最后一帧才跳到 0（实测 293 → 245 → 0） */
  min-height: 0;
  min-width: 0;
  opacity: 1;
  overflow: clip;
  overflow-clip-margin: 24px;
  transition:
    height 320ms cubic-bezier(0.22, 0.61, 0.36, 1),
    opacity 260ms ease,
    margin 320ms ease,
    gap 320ms ease;
}

.dock--items-collapsed .dock__fold {
  height: 0;
  opacity: 0;
  margin: 0;
  gap: 0;
  pointer-events: none;
}

.dock--bottom .dock__fold {
  height: 100%;
  width: auto;
  transition:
    width 320ms cubic-bezier(0.22, 0.61, 0.36, 1),
    opacity 260ms ease,
    margin 320ms ease,
    gap 320ms ease;
}

.dock--bottom.dock--items-collapsed .dock__fold {
  height: 100%;
  width: 0;
  opacity: 0;
  margin: 0;
  gap: 0;
  pointer-events: none;
}

.dock__fold-icon {
  transition: transform 320ms cubic-bezier(0.22, 0.61, 0.36, 1);
}

.dock__fold-icon--flipped {
  transform: rotate(180deg);
}

.dock--bottom .dock__fold-icon {
  transform: rotate(-90deg);
}

.dock--bottom .dock__fold-icon.dock__fold-icon--flipped {
  transform: rotate(90deg);
}
</style>
