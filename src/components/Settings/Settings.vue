<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { onBeforeUnmount, onMounted } from 'vue'

import About from './pages/About.vue'
import Appearance from './pages/Appearance.vue'
import BewlyTubePages from './pages/BewlyTubePages.vue'
import DesktopAndDock from './pages/DesktopAndDock.vue'
import General from './pages/General.vue'

/**
 * Full-screen settings overlay (docs/02 §3.5): a hover-expanding icon rail on the left,
 * scrollable page on the right, Esc or a backdrop click to close.
 */
const emit = defineEmits<{ close: [] }>()

type MenuType = 'General' | 'DesktopAndDock' | 'Appearance' | 'BewlyTubePages' | 'About'

const menuItems: { value: MenuType, labelKey: string, icon: string, iconActivated: string }[] = [
  { value: 'General', labelKey: 'settings.nav_general', icon: 'i-mingcute:settings-3-line', iconActivated: 'i-mingcute:settings-3-fill' },
  { value: 'DesktopAndDock', labelKey: 'settings.nav_desktop_dock', icon: 'i-mingcute:imac-line', iconActivated: 'i-mingcute:imac-fill' },
  { value: 'Appearance', labelKey: 'settings.nav_appearance', icon: 'i-mingcute:paint-brush-line', iconActivated: 'i-mingcute:paint-brush-fill' },
  { value: 'BewlyTubePages', labelKey: 'settings.nav_pages', icon: 'i-mingcute:table-2-line', iconActivated: 'i-mingcute:table-2-fill' },
  { value: 'About', labelKey: 'settings.nav_about', icon: 'i-mingcute:information-line', iconActivated: 'i-mingcute:information-fill' },
]

const activatedMenuItem = ref<MenuType>('General')
const railExpanded = ref(false)

const pages = {
  General,
  DesktopAndDock,
  Appearance,
  BewlyTubePages,
  About,
}

const currentPage = computed(() => pages[activatedMenuItem.value])
const currentLabelKey = computed(
  () => menuItems.find(i => i.value === activatedMenuItem.value)?.labelKey ?? 'settings.nav_general',
)

useEventListener(window, 'keydown', (e: KeyboardEvent) => {
  if (e.key === 'Escape')
    emit('close')
})

onMounted(() => {
  document.documentElement.classList.add('bwt-modal-open')
})

onBeforeUnmount(() => {
  document.documentElement.classList.remove('bwt-modal-open')
})

/**
 * 侧栏的容器圆角跟 Dock 完全一致 —— 靠的是 `.bwt-nav` 里那一条同心公式
 * （容器圆角 = 项圆角 + 内边距），本组件**不再自己算**。
 *
 * 第二十八轮之前这里有一段脚本：用 `ResizeObserver` 实测元素尺寸，
 * 把半径写进 `--rail-radius`。它的失效方式很隐蔽 —— 换圆角风格时
 * **元素尺寸没变**（项宽固定 40px），`ResizeObserver` 不触发，
 * `--rail-radius` 就停在旧值上，于是"改圆角要退出重进设置面板才统一"。
 * 圆的交并、封顶全部交给 CSS 的 `calc()` + `min()`，改令牌即时生效。
 */
</script>

<template>
  <div class="settings" @wheel.stop>
    <div class="settings__backdrop" @click="emit('close')" @wheel.prevent />

    <div class="settings__window">
      <!-- Icon rail; expands on hover like the source repo's aside -->
      <aside
        class="rail bwt-nav"
        :class="{ 'rail--expanded': railExpanded }"
        @mouseenter="railExpanded = true"
        @mouseleave="railExpanded = false"
      >
        <button
          v-for="item in menuItems" :key="item.value"
          class="rail__item bwt-pill"
          :class="{ 'bwt-pill--active': item.value === activatedMenuItem }"
          :title="$t(item.labelKey)"
          @click="activatedMenuItem = item.value"
        >
          <span class="rail__icon" :class="item.value === activatedMenuItem ? item.iconActivated : item.icon" />
          <span class="rail__label">{{ $t(item.labelKey) }}</span>
        </button>
      </aside>

      <section class="panel">
        <header class="panel__header">
          <h2 class="panel__title">
            {{ $t(currentLabelKey) }}
          </h2>
          <button class="panel__close" :title="$t('settings.close')" @click="emit('close')">
            <span class="i-mingcute:close-line" />
          </button>
        </header>

        <div class="panel__body">
          <component :is="currentPage" />
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.settings {
  position: fixed;
  inset: 0;
  z-index: 10000;
  overscroll-behavior: contain;
}

.settings__backdrop {
  position: absolute;
  inset: 0;
  background: rgb(0 0 0 / 35%);
  backdrop-filter: blur(2px);
}

.settings__window {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  gap: 12px;
  width: 90%;
  height: 90%;
  max-width: 1000px;
  max-height: 900px;
}

/* Same design element as the dock: surface, glow and item material come from `.bwt-nav` /
   `.bwt-pill`. Only the label expansion is local. */
.rail {
  flex-direction: column;
  gap: 8px;
  flex-shrink: 0;
  align-self: center;
  /* 圆角**不在这里写** —— 交给 `.bwt-nav` 的同心公式（项圆角封顶到半高 + 内边距 8px）。
     项宽 40px + 内边距 16px = 56px，折叠态正好是胶囊；展开后横线变长、圆角不动。
     这里曾经由脚本实测写入 `--rail-radius`，那正是"改圆角不即时生效"的根因（见 <script setup>）。 */
  overflow: hidden;
}

.rail__item {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 8px;
  font-size: 14px;
  overflow: hidden;
  white-space: nowrap;
  transition:
    transform 300ms cubic-bezier(0.34, 2, 0.6, 1),
    background 300ms ease,
    color 300ms ease,
    box-shadow 600ms ease,
    width 300ms ease;
  width: 40px;
}

.rail--expanded .rail__item {
  width: 190px;
}

.rail__icon {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 24px;
  font-size: 20px;
}

.rail__label {
  opacity: 0;
  transition: opacity 200ms ease;
}

.rail--expanded .rail__label {
  opacity: 1;
}

.panel {
  position: relative;
  isolation: isolate;
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: none;
  border-radius: var(--bwt-radius);
  box-shadow: var(--bwt-shadow-4);
  overflow: hidden;
}

/* 与 Dock / 顶栏同一套毛玻璃：半透明面板底 + 模糊 + 发丝描边。
   模糊挂在 ::before 上、不挂在 .panel 本身（第四百七十二轮，同顶栏第 333 轮）：
   .panel 带 backdrop-filter 时会截断里面下拉框（Select）面板的取样，下拉底下的设置项文字不糊 */
.panel::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  background: var(--bwt-material-fill);
  backdrop-filter: var(--bwt-material-blur);
  box-shadow: var(--bwt-glass-edge);
  pointer-events: none;
}

.panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid var(--bwt-border-color);
}

.panel__title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--bwt-text-1);
}

.panel__close {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: var(--bwt-control-radius);
  background: transparent;
  color: var(--bwt-text-2);
  font-size: 18px;
  cursor: pointer;
  transition: background 200ms ease;
}

.panel__close:hover {
  background: var(--bwt-fill-2);
}

.panel__body {
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 8px 20px 32px;
}

/* 关闭时面板淡出：第五百六十七轮只用于拨「使用 YouTube 原生首页」去原生（仓库所有者：「面板消失不要那么突兀」），
   第五百六十八轮起 Esc、点遮罩、关闭按钮都用这一段（仓库所有者：「给所有关闭都加上这个淡出效果」）。
   类由 App.vue 外层 <Transition name="settings-fade-out"> 挂上。
   时长与「更多」面板的 more-fade 同为 180ms。
   ⚠️ 透明度加在各块玻璃自己身上（遮罩、侧栏、面板的 ::before 与内容），不加在 .settings / .settings__window 上：
   祖先透明度 < 1 会成为背景根，里面的 backdrop-filter 当帧就取不到页面、模糊会跳一下。
   缩放用独立的 scale 属性，与居中用的 transform 叠加，不是背景根。 */
.settings-fade-out-leave-active {
  pointer-events: none;
}

.settings-fade-out-leave-active .settings__backdrop,
.settings-fade-out-leave-active .rail,
.settings-fade-out-leave-active .panel::before,
.settings-fade-out-leave-active .panel__header,
.settings-fade-out-leave-active .panel__body {
  transition: opacity 180ms ease;
}

.settings-fade-out-leave-active .settings__window {
  transition: scale 180ms cubic-bezier(0.25, 1, 0.5, 1);
}

.settings-fade-out-leave-active .panel {
  transition: box-shadow 180ms ease;
}

.settings-fade-out-leave-to .settings__backdrop,
.settings-fade-out-leave-to .rail,
.settings-fade-out-leave-to .panel::before,
.settings-fade-out-leave-to .panel__header,
.settings-fade-out-leave-to .panel__body {
  opacity: 0;
}

.settings-fade-out-leave-to .settings__window {
  scale: 0.96;
}

.settings-fade-out-leave-to .panel {
  box-shadow: none;
}
</style>
