<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { type NativeAccountAction, type NativeUserInfo, prefetchNativeAccountMenu, readNativeUser, runNativeAccountAction } from '~/contentScripts/userBridge'
import { settings } from '~/logic'

/**
 * 顶栏右上角的账号区：
 * 深度复刻 BewlyBewly 个人面板交互质感，内容完全收纳除外观外的 YouTube 原生点击头像选项。
 */
const emit = defineEmits<{
  navigate: [view: 'subscriptions' | 'playlists']
  openSettings: []
}>()

const { t } = useI18n()

const externalLink = computed(() => {
  const newTab = settings.value.searchResultsOpenMode === 'newTab'
  return {
    target: newTab ? '_blank' : undefined,
    rel: newTab ? 'noreferrer' : undefined,
  }
})

const rootRef = ref<HTMLElement>()
const isOpen = ref(false)

const nativeUser = ref<NativeUserInfo>(readNativeUser())

const connected = computed(() => nativeUser.value.loggedIn)
const avatar = computed(() => nativeUser.value.avatar || '')
const displayName = computed(() => nativeUser.value.name || (nativeUser.value.loggedIn ? t('account.title') : ''))
const userHandle = computed(() => nativeUser.value.handle || (nativeUser.value.loggedIn ? t('account.view_channel') : ''))

function onSignIn() {
  window.location.href = `https://accounts.google.com/ServiceLogin?service=youtube&continue=${encodeURIComponent(window.location.href)}`
}

function onSignOut() {
  isOpen.value = false
  window.location.href = 'https://www.youtube.com/logout'
}

/**
 * 「切换账号」「语言」「受限模式」「位置」「键盘快捷键」「发送反馈」：
 * 由主世界打开原生头像菜单并点对应项，直接进入原生子页 / 对话框（第三百八十二轮）。
 * 原写法只是点原生头像按钮（只弹出整张原生菜单）或派发合成按键（被页面忽略），实测均未到达目标。
 */
function nativeAction(action: NativeAccountAction) {
  clearHoverTimers()
  // 面板先不收：原生二级页出现前原生弹层是隐藏的，此时收起会空白一段（切换账号约 1.2s）；
  // 等主世界派发 bwt-account-action-done 再收（第三百八十三轮）
  runNativeAccountAction(action)
}

function onNativeActionDone() {
  clearHoverTimers()
  isOpen.value = false
}

function openSettings() {
  isOpen.value = false
  emit('openSettings')
}

// 显示语言 / 位置 / 受限模式的当前值一律取自原生（主世界桥接），不再写死
const currentLanguageLabel = computed(() => nativeUser.value.languageLabel || '')
const currentLocationLabel = computed(() => nativeUser.value.locationLabel || '')
const currentRestrictedLabel = computed(() => nativeUser.value.restrictedLabel || '')

// `/channel/mine` 实测重定向回首页；`/profile` 会跳到自己的频道。原生菜单加载后用它给的真实频道地址
const channelUrl = computed(() => nativeUser.value.channelUrl || 'https://www.youtube.com/profile')

const panelHost = ref<HTMLElement | null>(null)
const panelRef = ref<HTMLElement>()
const panelStyle = ref<Record<string, string>>({})

/**
 * 打开面板时头像按蓝本放大下移（02 §6 第 35 条）。
 * 顶栏是 z-index 50 的层叠上下文，原地放大会被 z-index 10000 的面板盖住，
 * 所以把一份「浮起头像」与面板一起传送到 .bewlytube-app，固定在顶栏头像原位再做过渡；
 * 浮起头像在场（含收回动画）期间，顶栏原头像隐藏。
 */
const floatStyle = ref<Record<string, string>>({})
const isAvatarLifted = ref(false)

function syncPanelPosition() {
  const el = rootRef.value
  if (!el)
    return
  const rect = el.getBoundingClientRect()
  const top = `${Math.round(rect.bottom + 10)}px`
  const right = `${Math.max(8, Math.round(window.innerWidth - rect.right))}px`
  panelStyle.value = { top, right }
  // 原生头像菜单二级页与本面板同位同宽（common.scss 读这两个变量）
  document.documentElement.style.setProperty('--bwt-account-panel-top', top)
  document.documentElement.style.setProperty('--bwt-account-panel-right', right)
  const img = el.querySelector<HTMLElement>('.account__avatar')
  if (img) {
    const r = img.getBoundingClientRect()
    floatStyle.value = {
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
    }
  }
}

/**
 * 悬停展开 / 移开收起（蓝本 useDelayedHover 为进入 320ms、离开 320ms；
 * 第三百八十三轮仓库所有者嫌弹出慢，进入改 120ms，离开仍 320ms）。
 * 面板传送在别处，不是头像的子元素，所以头像与面板共用一个离开计时器：
 * 进入任一处取消收起，两处都离开 320ms 后才收起，鼠标穿过两者之间的空隙不会收起。
 */
const HOVER_ENTER_DELAY = 120
const HOVER_LEAVE_DELAY = 320
let enterTimer: ReturnType<typeof setTimeout> | undefined
let leaveTimer: ReturnType<typeof setTimeout> | undefined

function clearHoverTimers() {
  clearTimeout(enterTimer)
  clearTimeout(leaveTimer)
}

function openPanel() {
  clearHoverTimers()
  if (isOpen.value)
    return
  syncPanelPosition()
  isOpen.value = true
  // handle、频道地址、受限模式要等原生头像菜单加载过才有；没加载过就静默加载一次（每页至多一次，见 mainWorld.ts）
  if (!nativeUser.value.accountMenuLoaded)
    prefetchNativeAccountMenu()
}

/**
 * 原生头像菜单（二级页）正可见地开着。此时不展开外壳面板（第三百八十六轮）：
 * 外壳面板 z-index 10000 低于原生弹层 100000 且同位，会被压在二级页下面 ——
 * 点「发送反馈」实际点中二级页里的选项、放大头像只从二级页顶边露出一截像「圆角被截断」（实测）。
 * 只看 DOM（隔离世界读不到 Polymer 的 opened）；外壳自己静默打开时挂着 bwt-account-menu-silent，不算。
 */
function isNativeAccountMenuShown(): boolean {
  if (document.documentElement.classList.contains('bwt-account-menu-silent'))
    return false
  const dd = document.querySelector('ytd-active-account-header-renderer')?.closest<HTMLElement>('tp-yt-iron-dropdown')
  return !!dd && dd.getAttribute('aria-hidden') !== 'true' && dd.style.display !== 'none'
}

/** 悬停、点头像展开；原生二级页开着时不展开（二级页「返回」走 bwt-account-reopen → openPanel，不经这里） */
function openPanelFromAvatar() {
  if (isNativeAccountMenuShown())
    return
  openPanel()
}

function onHoverEnter() {
  if (!connected.value)
    return
  clearTimeout(leaveTimer)
  if (isOpen.value)
    return
  clearTimeout(enterTimer)
  enterTimer = setTimeout(openPanelFromAvatar, HOVER_ENTER_DELAY)
}

function onHoverLeave() {
  clearTimeout(enterTimer)
  clearTimeout(leaveTimer)
  leaveTimer = setTimeout(() => {
    isOpen.value = false
  }, HOVER_LEAVE_DELAY)
}

function onDocumentPointerDown(e: PointerEvent) {
  if (!isOpen.value)
    return
  const path = e.composedPath()
  if (rootRef.value && path.includes(rootRef.value))
    return
  if (panelRef.value && path.includes(panelRef.value))
    return
  clearHoverTimers()
  isOpen.value = false
}

function onDocumentScroll() {
  if (isOpen.value)
    syncPanelPosition()
}

function onDocumentKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape')
    isOpen.value = false
}

function handleUserUpdated(e: Event) {
  const detail = (e as CustomEvent<NativeUserInfo>).detail
  if (detail)
    nativeUser.value = detail
  else
    nativeUser.value = readNativeUser()
}

onMounted(() => {
  nativeUser.value = readNativeUser()
  window.addEventListener('bwt-user-updated', handleUserUpdated)
  // 原生二级页点「返回」时由主世界关掉原生弹层并通知这里重新展开（mainWorld.ts）
  window.addEventListener('bwt-account-reopen', openPanel)
  window.addEventListener('bwt-account-action-done', onNativeActionDone)

  const timer1 = setTimeout(() => {
    nativeUser.value = readNativeUser()
  }, 800)
  const timer2 = setTimeout(() => {
    nativeUser.value = readNativeUser()
  }, 2000)

  document.addEventListener('pointerdown', onDocumentPointerDown)
  window.addEventListener('scroll', onDocumentScroll, { passive: true })
  window.addEventListener('keydown', onDocumentKeydown)

  const appEl = rootRef.value?.closest('.bewlytube-app') as HTMLElement | null
  panelHost.value = appEl || document.body

  onBeforeUnmount(() => {
    clearHoverTimers()
    clearTimeout(timer1)
    clearTimeout(timer2)
    window.removeEventListener('bwt-user-updated', handleUserUpdated)
    window.removeEventListener('bwt-account-reopen', openPanel)
    window.removeEventListener('bwt-account-action-done', onNativeActionDone)
    document.removeEventListener('pointerdown', onDocumentPointerDown)
    window.removeEventListener('scroll', onDocumentScroll)
    window.removeEventListener('keydown', onDocumentKeydown)
  })
})
</script>

<template>
  <div ref="rootRef" class="account" :class="{ 'account--open': isOpen && connected }" @mouseenter="onHoverEnter" @mouseleave="onHoverLeave">
    <button
      v-if="!connected"
      class="account__avatar-btn"
      :title="$t('account.sign_in')"
      @click="onSignIn"
    >
      <span class="account__avatar account__avatar--placeholder i-mingcute:user-3-line" />
    </button>

    <button
      v-else
      class="account__avatar-btn"
      :class="{ 'account__avatar-btn--lifted': isAvatarLifted }"
      :aria-label="displayName || $t('account.title')"
      :aria-expanded="isOpen"
      @click="openPanelFromAvatar"
    >
      <img v-if="avatar" class="account__avatar" :src="avatar" :alt="displayName">
      <span v-else class="account__avatar account__avatar--placeholder i-mingcute:user-3-fill" />
    </button>

    <Teleport v-if="panelHost" :to="panelHost">
      <!-- 浮起头像：悬停时从顶栏头像原位放大下移，压在面板右上区域；纯装饰、不可点（蓝本行为，02 §6 第 35 条） -->
      <Transition
        name="account-float"
        :duration="300"
        @before-enter="isAvatarLifted = true"
        @after-leave="isAvatarLifted = false"
      >
        <div
          v-if="isOpen && connected"
          class="account__float"
          :style="floatStyle"
          aria-hidden="true"
        >
          <template v-if="avatar">
            <img class="account__float-shadow" :src="avatar" alt="">
            <img class="account__float-img" :src="avatar" alt="">
          </template>
          <span v-else class="account__float-img account__avatar--placeholder i-mingcute:user-3-fill" />
        </div>
      </Transition>

      <div
        v-if="isOpen && connected"
        ref="panelRef"
        class="account__panel bwt-panel"
        data-bwt-overlay
        :style="panelStyle"
        @mouseenter="onHoverEnter"
        @mouseleave="onHoverLeave"
      >
        <!-- 1. 个人卡片头部：昵称 + @handle，右侧留给放大的头像；点击跳转个人频道 -->
        <a class="account__head" :href="channelUrl" v-bind="externalLink" :title="$t('account.view_channel')">
          <div class="account__head-text">
            <span class="account__head-name">{{ displayName }}</span>
            <span class="account__head-sub">{{ userHandle }}</span>
          </div>
        </a>

        <!-- 2. 数据统计卡片（订阅频道、粉丝数、播放列表）：BewlyBewly 经典三宫格 -->
        <div class="account__stats">
          <a class="account__stat-item" href="https://www.youtube.com/feed/channels" v-bind="externalLink">
            <span class="account__stat-num">
              <span class="i-mingcute:group-2-line account__stat-icon" />
            </span>
            <span class="account__stat-label">{{ $t('app.dock_subscriptions') }}</span>
          </a>
          <!-- 原「粉丝数」：页面数据里没有本人订阅者数（频道页也未显示），改为「我的频道」入口（第三百八十二轮） -->
          <a class="account__stat-item" :href="channelUrl" v-bind="externalLink">
            <span class="account__stat-num">
              <span class="i-mingcute:user-star-line account__stat-icon" />
            </span>
            <span class="account__stat-label">{{ $t('account.your_channel') }}</span>
          </a>
          <a class="account__stat-item" href="https://www.youtube.com/feed/playlists" v-bind="externalLink">
            <span class="account__stat-num">
              <span class="i-mingcute:playlist-line account__stat-icon" />
            </span>
            <span class="account__stat-label">{{ $t('app.dock_playlists') }}</span>
          </a>
        </div>

        <div class="account__scroll-area">
          <!-- 箭头约定（第三百八十三轮）：打开新页面用右上箭头 ↗，进入面板下一级（原生二级页）用右箭头 → -->
          <!-- 3. 创作与内容体系 -->
          <div class="account__group">
            <a class="account__item" href="https://studio.youtube.com/" v-bind="externalLink">
              <span class="i-mingcute:video-line account__item-icon" />
              <span class="account__item-text">{{ $t('account.studio') }}</span>
              <span class="i-mingcute:arrow-right-up-line account__item-arrow" />
            </a>
            <a class="account__item" href="https://www.youtube.com/paid_memberships" v-bind="externalLink">
              <span class="i-mingcute:vip-2-line account__item-icon" />
              <span class="account__item-text">{{ $t('account.purchases_and_memberships') }}</span>
              <span class="i-mingcute:arrow-right-up-line account__item-arrow" />
            </a>
            <a class="account__item" href="https://myaccount.google.com/yourdata/youtube" v-bind="externalLink">
              <span class="i-mingcute:shield-shape-line account__item-icon" />
              <span class="account__item-text">{{ $t('account.your_data') }}</span>
              <span class="i-mingcute:arrow-right-up-line account__item-arrow" />
            </a>
            <a class="account__item" href="https://myaccount.google.com/" v-bind="externalLink">
              <span class="i-mingcute:google-line account__item-icon" />
              <span class="account__item-text">{{ $t('account.google_account') }}</span>
              <span class="i-mingcute:arrow-right-up-line account__item-arrow" />
            </a>
          </div>

          <!-- 4. 设置体系：YouTube 设置与 BewlyTube 设置 -->
          <div class="account__group">
            <a class="account__item" href="https://www.youtube.com/account" v-bind="externalLink">
              <span class="i-mingcute:settings-3-line account__item-icon" />
              <span class="account__item-text">{{ $t('account.youtube_settings') }}</span>
              <span class="i-mingcute:arrow-right-up-line account__item-arrow" />
            </a>
            <button class="account__item" @click="openSettings">
              <span class="i-mingcute:paint-brush-line account__item-icon" />
              <span class="account__item-text">{{ $t('top_bar.settings') }}</span>
              <span class="i-mingcute:arrow-right-line account__item-arrow" />
            </button>
          </div>

          <!-- 5. 偏好与系统选项（除了外观，其余全收纳） -->
          <div class="account__group">
            <div class="account__item" @click="nativeAction('TRANSLATE')">
              <span class="i-mingcute:translate-line account__item-icon" />
              <span class="account__item-text">{{ $t('account.language') }}</span>
              <span class="account__item-value">{{ currentLanguageLabel }}</span>
              <span class="i-mingcute:arrow-right-line account__item-arrow" />
            </div>
            <div class="account__item" @click="nativeAction('ADMIN_PANEL_SETTINGS')">
              <span class="i-mingcute:safe-shield-line account__item-icon" />
              <span class="account__item-text">{{ $t('account.restricted_mode') }}</span>
              <span class="account__item-value">{{ currentRestrictedLabel }}</span>
              <span class="i-mingcute:arrow-right-line account__item-arrow" />
            </div>
            <div class="account__item" @click="nativeAction('LANGUAGE')">
              <span class="i-mingcute:location-line account__item-icon" />
              <span class="account__item-text">{{ $t('account.location') }}</span>
              <span class="account__item-value">{{ currentLocationLabel }}</span>
              <span class="i-mingcute:arrow-right-line account__item-arrow" />
            </div>
            <button class="account__item" @click="nativeAction('KEYBOARD')">
              <span class="i-mingcute:keyboard-line account__item-icon" />
              <span class="account__item-text">{{ $t('account.keyboard_shortcuts') }}</span>
              <span class="i-mingcute:arrow-right-line account__item-arrow" />
            </button>
          </div>

          <!-- 6. 帮助与反馈 -->
          <div class="account__group">
            <a class="account__item" href="https://support.google.com/youtube" v-bind="externalLink">
              <span class="i-mingcute:question-line account__item-icon" />
              <span class="account__item-text">{{ $t('account.help') }}</span>
              <span class="i-mingcute:arrow-right-up-line account__item-arrow" />
            </a>
            <button class="account__item" @click="nativeAction('FEEDBACK')">
              <span class="i-mingcute:chat-3-line account__item-icon" />
              <span class="account__item-text">{{ $t('account.feedback') }}</span>
              <span class="i-mingcute:arrow-right-line account__item-arrow" />
            </button>
          </div>

          <!-- 7. 账号切换与退出 -->
          <div class="account__group">
            <button class="account__item" @click="nativeAction('SWITCH_ACCOUNTS')">
              <span class="i-mingcute:transfer-line account__item-icon" />
              <span class="account__item-text">{{ $t('account.switch_account') }}</span>
              <span class="i-mingcute:arrow-right-line account__item-arrow" />
            </button>
            <button class="account__item account__item--danger" @click="onSignOut">
              <span class="i-mingcute:exit-line account__item-icon" />
              <span class="account__item-text">{{ $t('account.sign_out') }}</span>
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
/* 与通知按钮的间距：平时与顶栏其他按钮一样 8px（flex gap）；面板展开、头像放大时加到 28px，
   「创建」「通知」随之左移，与头像放大同为 300ms（第三百八十九轮；此前固定 28px，平时显得偏） */
.account {
  flex-shrink: 0;
  margin-left: 0;
  transition: margin-left 300ms cubic-bezier(0.4, 0, 0.2, 1);
}

.account--open {
  margin-left: 20px;
}

.account__avatar-btn {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
}

/* 浮起头像在场时顶栏原位只留空位（悬停 / 打开不再加主题色外圈，第三百八十一轮去掉） */
.account__avatar-btn--lifted .account__avatar {
  visibility: hidden;
}

/* 浮起头像：固定在顶栏头像原位（由 syncPanelPosition 写入 left/top/width/height），
   子元素做蓝本的 translate(-36px, 50px) scale(2.3)，300ms */
.account__float {
  position: fixed;
  z-index: 10001;
  display: block;
  border-radius: 50%;
  /* 纯装饰，整体不接指针事件：外层停在顶栏头像原位，接事件会盖住顶栏头像。
     因此也不加 data-bwt-overlay（App.vue 会给它放行 pointer-events） */
  pointer-events: none;
}

.account__float-img,
.account__float-shadow {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
  transform: translate(-36px, 50px) scale(2.3);
  transition:
    transform 300ms cubic-bezier(0.4, 0, 0.2, 1),
    opacity 300ms cubic-bezier(0.4, 0, 0.2, 1);
}

.account__float-img {
  z-index: 1;
}

/* 头像下方同图模糊光晕：蓝本为 blur-sm、不透明度 0.6；
   仓库所有者第三百八十一轮要求加强——模糊加大、比头像略大并略往下，露出一圈彩色光晕 */
.account__float-shadow {
  z-index: 0;
  filter: blur(6px) saturate(1.4);
  opacity: 0.85;
  transform: translate(-36px, 53px) scale(2.5);
}

.account-float-enter-from .account__float-img,
.account-float-leave-to .account__float-img {
  transform: none;
}

.account-float-enter-from .account__float-shadow,
.account-float-leave-to .account__float-shadow {
  transform: none;
  opacity: 0;
}

.account__avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  object-fit: cover;
  display: block;
}

.account__avatar--placeholder {
  display: grid;
  place-items: center;
  font-size: 20px;
  color: var(--bwt-text-2);
  background: var(--bwt-fill-2);
}

.account__panel {
  position: fixed;
  z-index: 10000;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 300px;
  max-height: calc(100vh - 80px);
  padding: 12px;
  border-radius: 18px !important;
  border: none;
  box-shadow: var(--bwt-glass-edge), var(--bwt-shadow-3);
  user-select: none;
}

.account__scroll-area {
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-y: auto;
  overflow-x: hidden;
  max-height: calc(100vh - 240px);
  padding-right: 2px;
}

.account__scroll-area::-webkit-scrollbar {
  width: 4px;
}

.account__scroll-area::-webkit-scrollbar-thumb {
  background: var(--bwt-border-color);
  border-radius: 4px;
}

/* 右侧约 100px 留给放大后的头像（直径约 74px，右缘距面板右缘约 17px）。
   用 margin 而不是 padding：链接不能伸到头像下面，否则点放大头像会穿透到这个链接上 */
.account__head {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 56px;
  margin-right: 94px;
  padding: 8px 10px;
  border-radius: var(--bwt-radius, 10px);
  color: inherit;
  text-decoration: none;
  transition: background 150ms ease;
}

.account__head:hover {
  background: var(--bwt-fill-2);
}

.account__head-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}

.account__head-name {
  font-size: 14.5px;
  font-weight: 600;
  color: var(--bwt-text-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.account__head-sub {
  font-size: 12px;
  color: var(--bwt-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-top: 2px;
}

.account__stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  padding: 4px 0 6px;
}

.account__stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 6px 4px;
  border-radius: var(--bwt-radius, 8px);
  background: var(--bwt-fill-1);
  color: inherit;
  text-decoration: none;
  transition: background 150ms ease;
}

.account__stat-item:hover {
  background: var(--bwt-fill-2);
}

.account__stat-num {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--bwt-text-1);
}

.account__stat-icon {
  font-size: 17px;
  color: var(--bwt-theme-color);
}

.account__stat-label {
  font-size: 11px;
  color: var(--bwt-text-3);
  white-space: nowrap;
}

.account__group {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-top: 6px;
  border-top: 1px solid var(--bwt-border-color);
}

.account__item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 7px 10px;
  border: none;
  border-radius: var(--bwt-radius, 8px);
  background: transparent;
  color: var(--bwt-text-1);
  font-size: 13px;
  text-decoration: none;
  cursor: pointer;
  transition: background 150ms ease;
  box-sizing: border-box;
}

/* 与全站下拉同一组 --bwt-option-* 令牌（第三百七十二轮） */
.account__item:hover {
  background: var(--bwt-option-hover-fill);
  box-shadow: var(--bwt-option-hover-shadow);
}

.account__item--danger {
  color: var(--bwt-error-color, #ef4444);
}

.account__item--danger:hover {
  background: color-mix(in srgb, var(--bwt-error-color, #ef4444) 12%, transparent);
}

.account__item-icon {
  font-size: 16px;
  flex-shrink: 0;
  color: var(--bwt-text-2);
}

.account__item--danger .account__item-icon {
  color: var(--bwt-error-color, #ef4444);
}

.account__item-text {
  flex: 1;
  text-align: left;
}

.account__item-value {
  font-size: 12px;
  color: var(--bwt-text-3);
  margin-right: 4px;
}

.account__item-arrow {
  font-size: 13px;
  color: var(--bwt-text-3);
  opacity: 0.6;
}
</style>
