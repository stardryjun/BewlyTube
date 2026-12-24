<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

import AccountMenu from '~/components/AccountMenu.vue'
import SearchBar from '~/components/SearchBar/SearchBar.vue'
import { useSearchOverlay } from '~/composables/useSearchOverlay'
import { settings } from '~/logic'
import { brandTopBarLogoSvg, TOP_BAR_LOGO_WIDTH } from '~/utils/brand'

defineProps<{
  isTopBarHidden?: boolean
}>()

const emit = defineEmits<{
  (e: 'logoClick'): void
  (e: 'submitSearch', q: string, newTab: boolean): void
  (e: 'accountNavigate', view: 'subscriptions' | 'playlists'): void
  (e: 'openSettings'): void
}>()

const searchQuery = defineModel<string>('searchQuery', { default: '' })

// 品牌标志（第五百 / 五百零七轮）：图标 + 拆成 bewly / 斜杠 / tube 三层的字标，合成一张 SVG（utils/brand.ts），
// 搜索浮层与切换原生时能收进 / 滑出斜杠（utils/brandMotion.ts）；`.top-bar__logo-icon` 是切换动画的落点
const logoMarkSvg = brandTopBarLogoSvg()
const logoVars = { '--logo-w': `${TOP_BAR_LOGO_WIDTH}px` }

// 搜索浮层打开时顶栏要盖过 Dock（遮罩在顶栏里），自动隐藏也暂停
const { phase: searchOverlayPhase, notFound: searchOverlayNotFound } = useSearchOverlay()

/** 修饰键 / 中键点击交给浏览器按链接默认行为处理（新标签页等），普通左键才走站内逻辑 */
function onLogoClick(e: MouseEvent) {
  if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)
    return
  e.preventDefault()
  emit('logoClick')
}

function onSubmitSearch(q: string, newTab: boolean) {
  emit('submitSearch', q, newTab)
}

function onAccountNavigate(view: 'subscriptions' | 'playlists') {
  emit('accountNavigate', view)
}

function onOpenSettings() {
  emit('openSettings')
}

// ── 创建按钮与弹窗体系 ──
const isCreateOpen = ref(false)
const createBtnRef = ref<HTMLElement>()
const createPopRef = ref<HTMLElement>()

function toggleCreateMenu() {
  isCreateOpen.value = !isCreateOpen.value
}

// ── 真实通知数量与角标 ──
const unreadNotificationCount = ref(0)
/** 原生角标写成「9+」时为 true（原生超过 8 条不给确切数字） */
const unreadNotificationOverflow = ref(false)
let notificationTimer: ReturnType<typeof setInterval> | null = null
let notificationObserver: MutationObserver | null = null

function ensureNotificationScrollable() {
  const container = document.querySelector<HTMLElement>('ytd-multi-page-menu-renderer div#container.menu-container')
  if (container && container.style.overflow !== 'auto') {
    container.style.overflow = 'auto'
  }
}

function checkNotificationCount() {
  // 通知面板打开时原生已把未读数清零；这里顺带保证面板可滚动
  if (isNativeNotificationOpen())
    ensureNotificationScrollable()

  // 原生通知按钮的未读数以角标文字为唯一真源（第四百三十一轮实测）：
  // - 原生按钮的未读数存在 polymerController.unseenCount，由 /youtubei/v1/notification/get_unseen_count 轮询写入，
  //   超过 8 条写成字符串「9+」；原生 onClick 时清零。它只在主世界可见，但会渲染成 yt-icon-badge-shape 里的文字，
  //   这里是内容脚本隔离世界，只能读这段文字。
  // - 不能要求角标「可见」：原生顶栏被外壳隐藏，offsetParent 恒为 null（旧逻辑因此永远读到 0）。
  // - data.notificationCount / ytInitialData 只是首屏初值，且隔离世界读不到。
  // ⚠️ 严禁从已展开的通知列表 ytd-notification-renderer.unread 统计历史消息：历史条目会常驻 .unread 类。
  const text = document.querySelector('ytd-notification-topbar-button-renderer yt-icon-badge-shape')?.textContent?.trim() || ''
  if (!text) {
    unreadNotificationCount.value = 0
    return
  }
  const n = Number.parseInt(text, 10)
  unreadNotificationCount.value = Number.isNaN(n) ? 1 : n
  unreadNotificationOverflow.value = text.endsWith('+')
}

/** 原生「创建」菜单与通知面板共用同一个弹层容器，只能靠菜单的 menu-style 区分 */
const NATIVE_CREATION_MENU = 'ytd-multi-page-menu-renderer[menu-style="multi-page-menu-style-type-creation"]'
const NATIVE_NOTIFICATION_MENU = 'ytd-multi-page-menu-renderer[menu-style="multi-page-menu-style-type-notifications"]'

const CREATE_KEYWORDS: Record<'upload' | 'live' | 'post', string[]> = {
  upload: ['上传', 'Upload'],
  live: ['直播', 'live', 'Live'],
  post: ['帖子', '发帖', 'post', 'Post'],
}

/**
 * 外壳的创建菜单只是入口：点其中一项时，借原生「创建」菜单完成实际动作。
 * 原生菜单在样式里始终隐藏（common.scss），这里打开它、点中对应项后它会自行关闭。
 *
 * 第三百三十四轮修：原来只等 50ms、且点的是外层组件 —— 首次打开菜单未渲染完、或点外层不触发跳转时，
 * 原生菜单就一直开着，又被当成通知面板的样式钉在右上角，再点通知就叠出「双层通知」。
 * 现在：轮询最多 2 秒等菜单项出现，点内层真正响应点击的 `a#endpoint`；到点仍没点中就主动关掉原生菜单。
 */
function handleCreateAction(event: MouseEvent, type: 'upload' | 'live' | 'post') {
  isCreateOpen.value = false

  const nativeCreateBtn = document.querySelector<HTMLElement>(
    'button[aria-label*="创建"], button[aria-label*="Create"], ytd-masthead ytd-topbar-menu-button-renderer button',
  )
  if (!nativeCreateBtn)
    return

  // 同步阻止默认跳转，避免异步回调中 preventDefault 失效导致页面刷新
  event.preventDefault()
  nativeCreateBtn.click()

  const keywords = CREATE_KEYWORDS[type]
  const started = Date.now()
  const tryClick = () => {
    const items = Array.from(document.querySelectorAll<HTMLElement>(`${NATIVE_CREATION_MENU} ytd-compact-link-renderer`))
    const target = items.find(el => keywords.some(k => el.textContent?.includes(k)))
    if (target) {
      (target.querySelector<HTMLElement>('a#endpoint, a') ?? target).click()
      return
    }
    if (Date.now() - started > 2000) {
      window.dispatchEvent(new CustomEvent('bwt-close-native-creation-menu'))
      return
    }
    window.setTimeout(tryClick, 50)
  }
  window.setTimeout(tryClick, 30)
}

/**
 * 原生通知弹层当前是否打开。
 * 只能看 DOM：内容脚本在隔离世界，读不到 Polymer 的 `opened` 属性（见 mainWorld.ts）。
 * 关闭时 iron-dropdown 带 `aria-hidden="true"` 且 `display: none`（第三百二十七轮实测）。
 */
function isNativeNotificationOpen(): boolean {
  const dropdown = document.querySelector<HTMLElement>(`tp-yt-iron-dropdown:has(${NATIVE_NOTIFICATION_MENU})`)
  return !!dropdown && dropdown.getAttribute('aria-hidden') !== 'true' && dropdown.style.display !== 'none'
}

/**
 * 按下时记住面板原本是不是开着。
 * 点击到达时原生弹层可能已经把这次点击当成「点了外面」自行关掉，再联动原生按钮就会**关了又开**，
 * 开合动画叠在一起就是仓库所有者看到的「出现两个通知」（第三百二十七轮实测：第二次点铃铛面板始终关不掉）。
 * 关掉开合动画由 mainWorld.ts 统一负责。
 */
let notificationWasOpen = false

/**
 * 点过铃铛后，在鼠标离开之前不显示它的悬停提示（浏览器自带的 title 提示框）：
 * 提示文字也是「通知」，正好浮在面板标题上方，看起来像出现了两个「通知」标题。
 * 第三百二十八轮未能实机证实（系统层提示框抓不到），属于低成本规避。
 */
const notificationTitleSuppressed = ref(false)

function onNotificationPointerDown() {
  notificationWasOpen = isNativeNotificationOpen()
  notificationTitleSuppressed.value = true
}

function onClickNotification() {
  // 点击后角标立即消失；原生按钮被点击时自己也会把未读数清零，之后的轮询读到的就是 0
  unreadNotificationCount.value = 0

  if (notificationWasOpen) {
    notificationWasOpen = false
    window.dispatchEvent(new CustomEvent('bwt-close-notification-panel'))
    return
  }

  // 联动触发原生 YouTube 通知面板
  const nativeBtn = document.querySelector<HTMLElement>(
    '#notification-button button, ytd-notification-topbar-button-renderer button, ytd-notification-topbar-button-renderer yt-icon-button button',
  )
  if (nativeBtn) {
    nativeBtn.click()
    // 打开面板后稍作延时检测是否已读
    setTimeout(checkNotificationCount, 1200)
    // 确保滚动容器具有 overflow = 'auto' 供 Polymer 正确识别
    setTimeout(ensureNotificationScrollable, 100)
    setTimeout(ensureNotificationScrollable, 500)
    return
  }
  // 兜底直接打开订阅通知信息流
  window.open('https://www.youtube.com/feed/subscriptions', '_blank', 'noopener,noreferrer')
}

const externalLink = computed(() => {
  const newTab = settings.value.searchResultsOpenMode === 'newTab'
  return {
    target: newTab ? '_blank' : undefined,
    rel: newTab ? 'noreferrer' : undefined,
  }
})

function onDocumentPointerDown(e: PointerEvent) {
  if (!isCreateOpen.value)
    return
  const path = e.composedPath()
  if (createBtnRef.value && path.includes(createBtnRef.value))
    return
  if (createPopRef.value && path.includes(createPopRef.value))
    return
  isCreateOpen.value = false
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown)

  // 立即检查一次未读通知数
  checkNotificationCount()

  // 轮询检查（3秒）
  notificationTimer = setInterval(checkNotificationCount, 3000)

  // 监听原生通知按钮 DOM 变化
  try {
    const target = document.querySelector('ytd-notification-topbar-button-renderer')
      || document.querySelector('ytd-masthead #end')
      || document.querySelector('ytd-masthead')
    if (target) {
      notificationObserver = new MutationObserver(() => {
        checkNotificationCount()
      })
      notificationObserver.observe(target, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['aria-label', 'class'],
      })
    }
  }
  catch {}

  onBeforeUnmount(() => {
    document.removeEventListener('pointerdown', onDocumentPointerDown)
    if (notificationTimer) {
      clearInterval(notificationTimer)
      notificationTimer = null
    }
    if (notificationObserver) {
      notificationObserver.disconnect()
      notificationObserver = null
    }
  })
})
</script>

<template>
  <header
    class="top-bar"
    :class="{
      'top-bar--hidden': isTopBarHidden,
      'top-bar--overlay': searchOverlayPhase !== 'closed',
      'top-bar--not-found': searchOverlayNotFound,
    }"
  >
    <a
      class="top-bar__logo"
      href="https://www.youtube.com/"
      :title="$t('top_bar.logo_home')"
      :aria-label="$t('app.name')"
      :style="logoVars"
      @click="onLogoClick"
    >
      <!-- 素材来自 src/assets/brand（utils/brand.ts 处理过 id），不是外部输入 -->
      <!-- eslint-disable-next-line vue/no-v-html -->
      <span class="top-bar__logo-mark" v-html="logoMarkSvg" />
    </a>

    <SearchBar v-model="searchQuery" @submit="onSubmitSearch" />

    <!-- 右侧操作区：创建、铃铛（通知）与个人面板 -->
    <div class="top-bar__actions">
      <!-- 1. 创建按钮 -->
      <div class="top-bar__action-wrapper">
        <button
          ref="createBtnRef"
          class="top-bar__btn top-bar__btn--create"
          :class="{ 'top-bar__btn--active': isCreateOpen }"
          :title="$t('top_bar.create')"
          @click="toggleCreateMenu"
        >
          <span class="i-mingcute:add-circle-line top-bar__btn-icon" />
          <span class="top-bar__btn-label">{{ $t('top_bar.create') }}</span>
        </button>

        <!-- 创建下拉快捷小面板（Bewly 纯净气泡风格，100% 对齐 YouTube 原生操作，杜绝 404） -->
        <Transition name="dropdown">
          <div
            v-if="isCreateOpen"
            ref="createPopRef"
            class="top-bar__popover bwt-panel"
            data-bwt-overlay
          >
            <a
              class="top-bar__pop-item"
              href="https://www.youtube.com/upload"
              v-bind="externalLink"
              @click="e => handleCreateAction(e, 'upload')"
            >
              <span class="i-mingcute:upload-2-line top-bar__pop-icon" />
              <span class="top-bar__pop-text">{{ $t('top_bar.upload_video') }}</span>
            </a>
            <a
              class="top-bar__pop-item"
              href="https://studio.youtube.com/channel/UC/livestreaming"
              v-bind="externalLink"
              @click="e => handleCreateAction(e, 'live')"
            >
              <span class="i-mingcute:live-location-line top-bar__pop-icon" />
              <span class="top-bar__pop-text">{{ $t('top_bar.go_live') }}</span>
            </a>
            <a
              class="top-bar__pop-item"
              href="https://studio.youtube.com/"
              v-bind="externalLink"
              @click="e => handleCreateAction(e, 'post')"
            >
              <span class="i-mingcute:edit-3-line top-bar__pop-icon" />
              <span class="top-bar__pop-text">{{ $t('top_bar.create_post') }}</span>
            </a>
          </div>
        </Transition>
      </div>

      <!-- 2. 铃铛（通知）按钮 -->
      <button
        class="top-bar__btn top-bar__btn--icon-only"
        :title="notificationTitleSuppressed ? undefined : $t('top_bar.notifications')"
        @pointerdown="onNotificationPointerDown"
        @pointerleave="notificationTitleSuppressed = false"
        @click="onClickNotification"
      >
        <span class="i-mingcute:notification-line top-bar__btn-icon" />

        <!-- 真实未读通知角标（支持数字徽标、小红点或不显示） -->
        <template v-if="unreadNotificationCount > 0">
          <span
            v-if="settings.topBarIconBadges === 'number'"
            class="top-bar__badge-count"
          >
            {{ unreadNotificationOverflow ? `${unreadNotificationCount}+` : unreadNotificationCount }}
          </span>
          <span
            v-else-if="settings.topBarIconBadges === 'dot'"
            class="top-bar__badge-dot"
          />
        </template>
      </button>

      <!-- 3. 头像与账号区 -->
      <AccountMenu @navigate="onAccountNavigate" @open-settings="onOpenSettings" />
    </div>
  </header>
</template>

<style lang="scss" scoped>
.top-bar {
  /* Floating layer rather than a flex row: the feed scrolls *under* it, which is the only
     way the frosted glass has anything to blur (docs/02 §3.3).
     层级必须高过搜索页筛选栏等流内悬浮工具条（z-index: 16），避免搜索下拉菜单被挡住 */
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 50;
  transition:
    transform 300ms ease,
    margin-top 300ms ease;
  display: flex;
  align-items: center;
  gap: 16px;
  flex-shrink: 0;
  height: var(--bwt-top-bar-height);
  padding: 0 20px;
  box-shadow: var(--bwt-shadow-1);
}

/* 顶栏的模糊挂在画底色的 ::before 上，**不能挂在 .top-bar 本身**（第三百三十三轮）：
   带 backdrop-filter 的元素会成为后代的「采样边界」，后代的模糊只能采到它内部 ——
   挂在 .top-bar 上时，搜索建议下拉、创建菜单这些伸出顶栏的弹层，
   伸出去的部分背后的页面完全没被模糊（docs/02 §5.3 坑 ⑪），字就难认。 */
.top-bar::before {
  content: "";
  position: absolute;
  inset: 0;
  backdrop-filter: var(--bwt-material-blur);
  background: var(--bwt-material-fill);
  border-bottom: 1px solid var(--bwt-border-color);
  transition:
    background 300ms ease,
    border-color 300ms ease;
  pointer-events: none;
}

:host(#bewlytube.no-glass) .top-bar,
:host(.no-glass) .top-bar,
.top-bar.no-glass,
html.no-glass .top-bar {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

:host(#bewlytube.no-glass) .top-bar::before,
:host(.no-glass) .top-bar::before,
.top-bar.no-glass::before,
html.no-glass .top-bar::before {
  background: var(--bwt-elevated-solid) !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border-bottom: 1px solid var(--bwt-border-color) !important;
  box-shadow: 0 1px 3px rgb(0 0 0 / 6%) !important;
}

/* 顶栏主题色渐变（第五百二十九轮，docs/02 §6 第 44 条）：App.vue 在外壳宿主上挂 bwt-top-bar-gradient 时，
   在玻璃底（::before）之上、内容之下叠一层主题色渐变 */
:host(.bwt-top-bar-gradient) .top-bar::after {
  content: "";
  position: absolute;
  inset: 0;
  background: var(--bwt-theme-gradient-top-bar);
  pointer-events: none;
}

.top-bar > * {
  position: relative;
  z-index: 1;
}

.top-bar--hidden {
  transform: translateY(-100%);
}

.top-bar__logo {
  /* 图标与字标垂直居中（尺寸见 utils/brand.ts）。
     右内边距比左边大 4px（第五百一十一轮）：图标画布左侧自带约 3.7px 透明边，字标右侧几乎贴边，
     左右都是 8 时悬停底板里可见留白左 11.7、右 9.3；改后右侧约 13.3。左内边距不动 —— 切换动画按它算图标落点 */
  display: flex;
  align-items: center;
  padding: 6px 12px 6px 8px;
  border: none;
  border-radius: var(--bwt-control-radius);
  background: transparent;
  color: var(--bwt-logo-color);
  text-decoration: none;
  cursor: pointer;
  user-select: none;
  transition: background 200ms ease;
}

.top-bar__logo:hover {
  background: var(--bwt-fill-1);
}

.top-bar__logo-mark {
  display: block;
  width: var(--logo-w);
  height: 34px;
  flex-shrink: 0;
}

.top-bar__logo-mark :deep(svg) {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

/* 斜杠收起时以自身中心收成一条线 */
.top-bar__logo-mark :deep(.bwt-mark-slash) {
  transform-box: fill-box;
  transform-origin: center;
}

/* 搜索浮层打开时（第五百零七轮）：顶栏盖过 Dock（10000～10001），搜索框这一层盖过右侧按钮，自动隐藏暂停 */
.top-bar--overlay {
  z-index: 10002;
  transform: none;
}

.top-bar--overlay > .search-bar {
  z-index: 2;
}

/* 404 页（第五百零八轮，仓库所有者：「404页没有dock栏」）：浮层常驻，Dock 是这一页唯一的导航，
   顶栏（连同遮罩）放回 Dock 之下，Dock 留在遮罩上面可用 */
.top-bar--overlay.top-bar--not-found {
  z-index: 9000;
}

.top-bar__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
  flex-shrink: 0;
}

.top-bar__action-wrapper {
  position: relative;
}

.top-bar__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 36px;
  padding: 0 12px;
  border: none;
  border-radius: var(--bwt-control-radius);
  /* 与搜索框、下拉框触发器同一块毛玻璃（第三百三十四轮：原为 15% 灰半透明、无模糊） */
  background: var(--bwt-elevated);
  backdrop-filter: var(--bwt-filter-glass-1);
  box-shadow: var(--bwt-glass-edge), var(--bwt-shadow-1);
  color: var(--bwt-text-1);
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
  user-select: none;
  transition:
    background-color 150ms ease,
    color 150ms ease,
    box-shadow 150ms ease;
}

.top-bar__btn:hover {
  background: var(--bwt-elevated-hover);
}

.top-bar__btn--active {
  background: var(--bwt-elevated);
  box-shadow:
    inset 0 0 0 1px var(--bwt-theme-color),
    var(--bwt-shadow-1);
}

.top-bar__btn--create {
  gap: 6px;
}

.top-bar__btn--icon-only {
  position: relative;
  width: 36px;
  padding: 0;
  border-radius: 50%;
}

.top-bar__badge-count {
  position: absolute;
  top: -2px;
  right: -4px;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 9999px;
  background-color: var(--bwt-theme-color);
  color: #ffffff;
  font-size: 10px;
  font-weight: 600;
  line-height: 16px;
  text-align: center;
  box-shadow:
    0 0 0 1.5px var(--bwt-elevated-solid, #ffffff),
    0 2px 4px rgb(0 0 0 / 15%);
  pointer-events: none;
  box-sizing: border-box;
}

.top-bar__badge-dot {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background-color: var(--bwt-theme-color);
  box-shadow:
    0 0 0 1.5px var(--bwt-elevated-solid, #ffffff),
    0 0 6px var(--bwt-theme-color);
  pointer-events: none;
}

.top-bar__btn-icon {
  font-size: 18px;
  flex-shrink: 0;
  color: var(--bwt-text-2);
}

.top-bar__btn:hover .top-bar__btn-icon {
  color: var(--bwt-theme-color);
}

.top-bar__btn-label {
  white-space: nowrap;
}

.top-bar__popover {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 10001;
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 170px;
  padding: 6px;
  border-radius: 18px !important;
  background: var(--bwt-elevated);
  border: none;
  box-shadow: var(--bwt-glass-edge), var(--bwt-shadow-2);
  backdrop-filter: var(--bwt-filter-glass-1);
  user-select: none;
  box-sizing: border-box;
}

.top-bar__pop-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 34px;
  padding: 0 14px;
  border-radius: 9999px !important;
  background: transparent;
  color: var(--bwt-text-1);
  text-decoration: none;
  font-size: 13.5px;
  cursor: pointer;
  box-sizing: border-box;
  transition:
    background-color 180ms ease,
    box-shadow 180ms ease,
    color 180ms ease,
    transform 180ms ease;

  /* 与全站下拉同一组 --bwt-option-* 令牌（第三百七十二轮） */
  &:hover {
    background: var(--bwt-option-hover-fill);
    box-shadow: var(--bwt-option-hover-shadow);
  }
}

.top-bar__pop-icon {
  font-size: 16px;
  color: var(--bwt-text-2);
}

.top-bar__pop-text {
  flex: 1;
  text-align: left;
}

/* 高效轻量进场与离场动画（坚决不滥用 GPU 滤镜模糊，秒级流畅响应） */
.dropdown-enter-active,
.dropdown-leave-active {
  transition:
    opacity 180ms ease,
    transform 180ms cubic-bezier(0.25, 1, 0.5, 1);
  transform-origin: top right;
}

.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: scale(0.96) translateY(-4px);
}
</style>
