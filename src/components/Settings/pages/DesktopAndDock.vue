<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { AppPage } from '~/enums/appEnums'
import { settings } from '~/logic'
import {
  dockItemDef,
  isDefaultDockOrder,
  normalizeDockItemsConfig,
  reorderDockItems,
  resetDockItemsOrder,
} from '~/logic/dock'

import SettingsItem from '../SettingsItem.vue'

const { t } = useI18n()

/**
 * Dock 项 + 「更多」面板条目的显隐与排序。
 *
 * 读的时候一定要过 `normalizeDockItemsConfig()` —— 老用户存的配置里没有新加的项，
 * 直接遍历存储值的话，设置页会"少几行"，而那几行正好是用户想开的那几个。
 */
const dockItemStates = computed(() =>
  normalizeDockItemsConfig(settings.value.dockItemsConfig)
    .map(i => ({ config: i, def: dockItemDef(i.page)! }))
    .filter(i => !!i.def),
)

/** 占 Dock 格子的项，支持拖拽排序 */
const sortableDockItems = computed(() =>
  dockItemStates.value.filter(i => !i.def.inMorePanel),
)

/** 位于「更多」面板里的项（目前仅下载内容），不占 Dock 格子，不参与拖拽排序 */
const morePanelItems = computed(() =>
  dockItemStates.value.filter(i => !!i.def.inMorePanel),
)

const isDefaultOrder = computed(() =>
  isDefaultDockOrder(settings.value.dockItemsConfig),
)

function setDockItemVisible(page: AppPage, visible: boolean) {
  settings.value.dockItemsConfig = normalizeDockItemsConfig(settings.value.dockItemsConfig)
    .map(i => (i.page === page ? { ...i, visible } : i))
}

function onResetDockOrder() {
  settings.value.dockItemsConfig = resetDockItemsOrder(settings.value.dockItemsConfig)
}

/**
 * 指针拖拽排序（第五百三十三轮）：
 * 在 Shadow DOM 内用 Pointer Events 替代原生 HTML5 DnD，避免跨影子根与 backdrop-filter 下的幽灵图错位；
 * 超过 4px 阈值后进入拖拽态，实时按各行纵向中点位置重排，Dock 图标同步联动。
 */
const DRAG_THRESHOLD = 4
const draggingPage = ref<AppPage | null>(null)
const listRef = ref<HTMLElement>()
let pendingPage: AppPage | null = null
let activePointerId: number | null = null
let startY = 0
let savedUserSelect = ''

function onRowPointerDown(e: PointerEvent, page: AppPage) {
  if (e.button !== 0)
    return
  // 点击右侧开关区域时不触发拖拽
  if ((e.target as HTMLElement | null)?.closest('.dock-sort-row__control'))
    return

  e.preventDefault()
  pendingPage = page
  activePointerId = e.pointerId
  startY = e.clientY
  window.addEventListener('pointermove', onWindowPointerMove, true)
  window.addEventListener('pointerup', onWindowPointerEnd, true)
  window.addEventListener('pointercancel', onWindowPointerEnd, true)
}

function onWindowPointerMove(e: PointerEvent) {
  if (activePointerId !== null && e.pointerId !== activePointerId)
    return
  if (!pendingPage)
    return

  if (!draggingPage.value) {
    if (Math.abs(e.clientY - startY) < DRAG_THRESHOLD)
      return
    draggingPage.value = pendingPage
    savedUserSelect = document.body.style.userSelect
    document.body.style.userSelect = 'none'
  }

  const container = listRef.value
  if (!container)
    return

  const rows = Array.from(container.querySelectorAll<HTMLElement>('[data-dock-page]'))
  let targetPage: AppPage | null = null
  for (const row of rows) {
    const rect = row.getBoundingClientRect()
    const midY = rect.top + rect.height / 2
    if (e.clientY < midY) {
      targetPage = row.dataset.dockPage as AppPage
      break
    }
  }
  if (!targetPage && rows.length > 0)
    targetPage = rows[rows.length - 1].dataset.dockPage as AppPage

  if (targetPage && targetPage !== draggingPage.value) {
    settings.value.dockItemsConfig = reorderDockItems(
      settings.value.dockItemsConfig,
      draggingPage.value,
      targetPage,
    )
  }
}

function cleanupDrag() {
  window.removeEventListener('pointermove', onWindowPointerMove, true)
  window.removeEventListener('pointerup', onWindowPointerEnd, true)
  window.removeEventListener('pointercancel', onWindowPointerEnd, true)
  if (draggingPage.value)
    document.body.style.userSelect = savedUserSelect
  draggingPage.value = null
  pendingPage = null
  activePointerId = null
}

function onWindowPointerEnd(e: PointerEvent) {
  if (activePointerId !== null && e.pointerId !== activePointerId)
    return
  cleanupDrag()
}

function onHandleKeydown(e: KeyboardEvent, page: AppPage, index: number) {
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')
    return
  const items = sortableDockItems.value
  const targetIndex = e.key === 'ArrowUp' ? index - 1 : index + 1
  if (targetIndex < 0 || targetIndex >= items.length)
    return
  e.preventDefault()
  settings.value.dockItemsConfig = reorderDockItems(
    settings.value.dockItemsConfig,
    page,
    items[targetIndex].config.page,
  )
}

onBeforeUnmount(cleanupDrag)

const DOCK_POSITIONS = computed(() => [
  { value: 'left' as const, label: t('settings.desktop_dock.dock_position_left') },
  { value: 'right' as const, label: t('settings.desktop_dock.dock_position_right') },
  { value: 'bottom' as const, label: t('settings.desktop_dock.dock_position_bottom') },
])

const TOP_BAR_ICON_BADGES_OPTIONS = computed(() => [
  { value: 'number' as const, label: t('settings.desktop_dock.top_bar_icon_badges_opt_number') },
  { value: 'dot' as const, label: t('settings.desktop_dock.top_bar_icon_badges_opt_dot') },
  { value: 'none' as const, label: t('settings.desktop_dock.top_bar_icon_badges_opt_none') },
])
</script>

<template>
  <div>
    <SettingsItemGroup :title="$t('settings.desktop_dock.group_dock')">
      <SettingsItem :title="$t('settings.desktop_dock.dock_position')">
        <Select v-model="settings.dockPosition" :options="DOCK_POSITIONS" />
      </SettingsItem>

      <SettingsItem :title="$t('settings.desktop_dock.auto_hide_dock_title')">
        <Radio :model-value="settings.autoHideDock" @update:model-value="(v: boolean) => { settings.autoHideDock = v; if (v) { settings.halfHideDock = false; settings.dockHidePreference = 'auto' } }" />
      </SettingsItem>

      <SettingsItem :title="$t('settings.desktop_dock.half_hide_dock_title')">
        <Radio :model-value="settings.halfHideDock" @update:model-value="(v: boolean) => { settings.halfHideDock = v; if (v) { settings.autoHideDock = false; settings.dockHidePreference = 'half' } }" />
      </SettingsItem>

      <SettingsItem
        :title="$t('settings.desktop_dock.disable_glow_title')"
        :desc="$t('settings.desktop_dock.disable_glow_desc')"
      >
        <Radio v-model="settings.disableGlow" />
      </SettingsItem>

      <SettingsItem :title="$t('settings.desktop_dock.hide_light_dark_switch')">
        <Radio v-model="settings.disableLightDarkModeSwitcherOnDock" />
      </SettingsItem>

      <!-- 第五百二十五轮：刷新常驻、回到顶部离开顶部后出现 -->
      <SettingsItem
        :title="$t('settings.desktop_dock.separate_back_to_top')"
        :desc="$t('settings.desktop_dock.separate_back_to_top_desc')"
      >
        <Radio v-model="settings.backToTopAndRefreshButtonsAreSeparated" />
      </SettingsItem>
    </SettingsItemGroup>

    <SettingsItemGroup :title="$t('settings.desktop_dock.group_dock_items')">
      <SettingsItem :desc="$t('settings.desktop_dock.dock_items_desc')">
        <button
          class="dock-reset-btn bwt-pill"
          :disabled="isDefaultOrder"
          @click="onResetDockOrder"
        >
          <span class="i-mingcute:refresh-2-line" />
          <span>{{ $t('settings.desktop_dock.dock_items_reset_order') }}</span>
        </button>
      </SettingsItem>

      <div
        ref="listRef"
        class="dock-sort-list"
        :class="{ 'dock-sort-list--dragging': !!draggingPage }"
      >
        <TransitionGroup name="dock-sort">
          <div
            v-for="(item, index) in sortableDockItems"
            :key="item.config.page"
            :data-dock-page="item.config.page"
            class="dock-sort-row"
            :class="{ 'dock-sort-row--dragging': draggingPage === item.config.page }"
            @pointerdown="onRowPointerDown($event, item.config.page)"
          >
            <button
              type="button"
              class="dock-sort-row__handle"
              :title="$t('settings.desktop_dock.dock_item_drag_hint')"
              :aria-label="$t('settings.desktop_dock.dock_item_drag_hint')"
              @keydown="onHandleKeydown($event, item.config.page, index)"
            >
              <svg viewBox="0 0 12 16" width="12" height="16" aria-hidden="true">
                <circle cx="3.5" cy="3" r="1.25" fill="currentColor" />
                <circle cx="8.5" cy="3" r="1.25" fill="currentColor" />
                <circle cx="3.5" cy="8" r="1.25" fill="currentColor" />
                <circle cx="8.5" cy="8" r="1.25" fill="currentColor" />
                <circle cx="3.5" cy="13" r="1.25" fill="currentColor" />
                <circle cx="8.5" cy="13" r="1.25" fill="currentColor" />
              </svg>
            </button>

            <span class="dock-sort-row__icon" :class="item.def.icon" aria-hidden="true" />
            <span class="dock-sort-row__title">{{ $t(item.def.labelKey) }}</span>

            <div class="dock-sort-row__control">
              <Radio
                :model-value="item.config.visible"
                @update:model-value="(v: boolean) => setDockItemVisible(item.config.page, v)"
              />
            </div>
          </div>
        </TransitionGroup>
      </div>

      <SettingsItem
        v-for="item in morePanelItems"
        :key="item.config.page"
        :title="$t(item.def.labelKey)"
        :desc="$t('settings.desktop_dock.dock_item_in_more_panel')"
      >
        <Radio
          :model-value="item.config.visible"
          @update:model-value="(v: boolean) => setDockItemVisible(item.config.page, v)"
        />
      </SettingsItem>
    </SettingsItemGroup>

    <SettingsItemGroup :title="$t('settings.desktop_dock.group_top_bar')">
      <SettingsItem
        :title="$t('settings.desktop_dock.top_bar_icon_badges_title')"
        :desc="$t('settings.desktop_dock.top_bar_icon_badges_desc')"
      >
        <Select v-model="settings.topBarIconBadges" :options="TOP_BAR_ICON_BADGES_OPTIONS" />
      </SettingsItem>

      <SettingsItem
        :title="$t('settings.desktop_dock.auto_hide_top_bar_title')"
        :desc="$t('settings.desktop_dock.auto_hide_top_bar_desc')"
      >
        <Radio v-model="settings.autoHideTopBar" />
      </SettingsItem>
    </SettingsItemGroup>
  </div>
</template>

<style scoped>
.dock-reset-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  color: var(--bwt-text-1);
  font-size: 13px;
  white-space: nowrap;
}

.dock-reset-btn:hover:not(:disabled) {
  background: var(--bwt-fill-2);
}

.dock-reset-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.dock-sort-list {
  position: relative;
  border-top: 1px solid var(--bwt-border-color);
}

.dock-sort-list--dragging {
  cursor: grabbing;
}

.dock-sort-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 13px 6px;
  margin: 0 -6px;
  border-radius: var(--bwt-radius-half);
  color: var(--bwt-text-1);
  font-size: 15px;
  cursor: grab;
  user-select: none;
  touch-action: none;
  transition:
    background 140ms ease,
    box-shadow 140ms ease;
}

.dock-sort-row + .dock-sort-row {
  border-top: 1px solid var(--bwt-border-color);
}

.dock-sort-row:hover {
  background: var(--bwt-fill-1);
}

.dock-sort-row--dragging {
  position: relative;
  z-index: 2;
  background: var(--bwt-fill-2);
  box-shadow:
    inset 0 0 0 1px var(--bwt-theme-color-50),
    var(--bwt-shadow-1);
  cursor: grabbing;
}

.dock-sort-row--dragging + .dock-sort-row,
.dock-sort-row--dragging {
  border-top-color: transparent;
}

.dock-sort-row__handle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: var(--bwt-radius-half);
  background: transparent;
  color: var(--bwt-text-3);
  cursor: inherit;
  flex-shrink: 0;
  transition: color 140ms ease;
}

.dock-sort-row:hover .dock-sort-row__handle,
.dock-sort-row--dragging .dock-sort-row__handle,
.dock-sort-row__handle:focus-visible {
  color: var(--bwt-text-1);
}

.dock-sort-row__handle:focus-visible {
  outline: 2px solid var(--bwt-theme-color);
  outline-offset: 1px;
}

.dock-sort-row__icon {
  font-size: 18px;
  color: var(--bwt-text-2);
  flex-shrink: 0;
}

.dock-sort-row__title {
  flex: 1;
  min-width: 0;
}

.dock-sort-row__control {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  cursor: default;
}

.dock-sort-list + :deep(.settings-item) {
  border-top: 1px solid var(--bwt-border-color);
}

.dock-sort-move {
  transition: transform 180ms cubic-bezier(0.22, 0.61, 0.36, 1);
}
</style>
