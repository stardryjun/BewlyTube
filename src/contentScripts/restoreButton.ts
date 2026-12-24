import browser from 'webextension-polyfill'

import { settings } from '~/logic'
import { brandIconSvg, brandWordmarkSvg, parseSvgElement } from '~/utils/brand'
import { isExtensionContextValid } from '~/utils/extensionContext'
import { i18n } from '~/utils/i18n'

export const RESTORE_BUTTON_ID = 'bewlytube-restore'
const RESTORE_STYLE_ID = 'bewlytube-restore-style'
/** 非首页离场动画里那块"铺满就切页"的同色遮罩 */
export const DEPARTURE_MASK_ID = 'bewlytube-departure-mask'
export const FLY_ID = 'bewlytube-flying-mark'

/**
 * 飞行标记与恢复按钮里图标的边长；飞行时的缩放都以它为 1。
 * 第五百轮由 32 改为 40：新图标（「日食」）在 64 的画布里只占约 49×41，32px 时看起来比旧的圆形小一圈。
 */
export const MARK_BASE = 40

/**
 * 扩展重载 / 更新后，已打开标签页里的旧内容脚本还在跑，但 `browser.*` 全部失效（第 575 轮，docs/11「一」第 11 项）：
 * 这时点恢复按钮，旧实例只能改它内存里的设置、写不进存储，切换动画要挂载应用、取不到扩展资源，
 * 实测结果是顶栏、Dock、恢复按钮全没了，页面停在半接管状态。
 * 所以旧实例里点恢复按钮改为：在本标签页的 sessionStorage 记一笔，整页刷新当前页面；
 * 刷新后由新注入的内容脚本（`consumeRestoreAfterReload`）把设置改回接管。
 */
const RESTORE_AFTER_RELOAD_KEY = 'bwt-restore-after-reload'

export async function consumeRestoreAfterReload() {
  if (sessionStorage.getItem(RESTORE_AFTER_RELOAD_KEY) == null)
    return
  sessionStorage.removeItem(RESTORE_AFTER_RELOAD_KEY)
  // 直接改存储：设置 ref 此时可能还没读完存储，先改 ref 会被随后读到的旧值盖掉；
  // 改存储后由 useStorageLocal 的变更监听同步到 ref，再由设置 watcher 播切换动画
  try {
    const raw = (await browser.storage.local.get('settings')).settings
    if (typeof raw !== 'string')
      return
    const value = JSON.parse(raw) as { useOriginalYouTubePage?: boolean }
    if (value.useOriginalYouTubePage === false)
      return
    value.useOriginalYouTubePage = false
    await browser.storage.local.set({ settings: JSON.stringify(value) })
  }
  catch (e) {
    console.error(e)
  }
}

/** Set while a switch is landing, so the restore button skips its entrance animation. */
let restoreArrived = false

export function markRestoreArrived() {
  restoreArrived = true
}

/**
 * Styles for the restore button. It lives in the page (not in our shadow root), so it needs
 * a real stylesheet — `:hover` cannot be expressed in inline styles.
 *
 * The button is anchored to the right edge and starts exactly as wide as the logo. On hover
 * it grows leftwards, so the mark slides left and the wordmark is revealed beside it.
 */
const RESTORE_STYLE = `
/* Pops in from the corner it lives in, so arriving on YouTube's own home page reads as the
   switch opening rather than a button blinking into existence. */
@keyframes bewlytube-restore-in {
  from { opacity: 0; transform: translate(14px, 14px) scale(0.55); }
  60% { opacity: 1; }
  to { opacity: 1; transform: translate(0, 0) scale(1); }
}
#${RESTORE_BUTTON_ID} {
  animation: bewlytube-restore-in 420ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 2147483647;
  display: flex;
  align-items: center;
  box-sizing: border-box;
  width: 48px;
  height: 48px;
  padding: 0;
  border: none;
  border-radius: 24px;
  /* 材质跟 Dock / 设置面板同一套毛玻璃令牌 —— 这个按钮是 document 里的元素（不在 shadow root 里），
     它拿到的正是 :root 那份令牌表，所以深浅色（:root.dark）和全局毛玻璃开关
     （:root.no-glass，由 App.vue 同时挂在 html 上）都能作用到它。 */
  background: var(--bwt-material-fill, #fff);
  backdrop-filter: var(--bwt-material-blur);
  box-shadow: var(--bwt-glass-edge), var(--bwt-shadow-2);
  cursor: pointer;
  overflow: hidden;
  transition: width 340ms cubic-bezier(0.22, 0.61, 0.36, 1);
}
/* 展开宽度 = 左内边距 12 + 图标 ${MARK_BASE} + 间距 8 + 字标（高 20px → 宽约 112px）+ 右侧留白 14。
   第五百一十一轮：收起时左内边距 4 是为了让图标在 48 的圆里居中；展开时图标画布左侧还有约 4.4px 透明边，
   可见留白只有约 8.4px（右侧约 16px），所以展开时左内边距跟着宽度一起过渡到 12，两侧可见留白都约 16px */
#${RESTORE_BUTTON_ID}:hover {
  width: ${12 + MARK_BASE + 8 + 113 + 14}px;
}
#${RESTORE_BUTTON_ID}:hover .bewlytube-restore__inner {
  padding-left: 12px;
}
#${RESTORE_BUTTON_ID} .bewlytube-restore__inner {
  display: flex;
  align-items: center;
  gap: 8px;
  width: max-content;
  height: 100%;
  padding-left: 4px;
  white-space: nowrap;
  transition: padding-left 340ms cubic-bezier(0.22, 0.61, 0.36, 1);
}
#${RESTORE_BUTTON_ID} .bewlytube-restore__mark {
  width: ${MARK_BASE}px;
  height: ${MARK_BASE}px;
  flex-shrink: 0;
}
#${RESTORE_BUTTON_ID} .bewlytube-restore__label {
  height: 20px;
  /* 字标文字跟随令牌（深色白字 / 浅色深字），斜杠保持品牌红 */
  color: var(--bwt-logo-color, #1a1a1a);
}
#${RESTORE_BUTTON_ID} .bewlytube-restore__mark svg,
#${RESTORE_BUTTON_ID} .bewlytube-restore__label svg {
  display: block;
  width: auto;
  height: 100%;
}

/* 「离场」遮罩：和应用底色同色，从标记中心扩开，铺满视口的那一刻切页。
   层级压在飞行标记之下 —— 标记要一直看得见，读起来才是"标记把外壳带进来"。 */
#${DEPARTURE_MASK_ID} {
  position: fixed;
  inset: 0;
  z-index: 2147483646;
  pointer-events: none;
}

/* The mark that travels between the two shells during a switch. It is positioned entirely
   through transform, so one Web Animation can drive both its position and its size. */
#${FLY_ID} {
  position: fixed;
  top: 0;
  left: 0;
  width: ${MARK_BASE}px;
  height: ${MARK_BASE}px;
  z-index: 2147483647;
  pointer-events: none;
  will-change: transform;
}
#${FLY_ID} svg {
  display: block;
  width: 100%;
  height: 100%;
}
/* 外壳页切回接管走 View Transition 时（第四百五十五轮），飞行标记单独成一组：
   组不跑默认的位移动画、跟着实时元素走，旧快照不显示，新快照不淡入 —— 这样它在伪元素树上面照常飞 */
::view-transition-group(${FLY_ID}),
::view-transition-new(${FLY_ID}) {
  animation: none;
}
::view-transition-old(${FLY_ID}) {
  display: none;
}
`

export function ensureRestoreStyle() {
  if (document.getElementById(RESTORE_STYLE_ID))
    return
  const style = document.createElement('style')
  style.id = RESTORE_STYLE_ID
  style.textContent = RESTORE_STYLE
  document.documentElement.appendChild(style)
}

/**
 * Floating "back to BewlyTube" button. While the original page is enabled the app (and
 * with it the settings panel) is hidden, so without this the switch would be a one-way
 * door — the user could never turn it back on.
 */
export function showRestoreButton(options: {
  canTakeOverHere: () => boolean
  onDeparture: () => void
}) {
  ensureRestoreStyle()
  if (document.getElementById(RESTORE_BUTTON_ID)) {
    restoreArrived = false
    return
  }

  const button = document.createElement('button')
  button.id = RESTORE_BUTTON_ID
  button.type = 'button'
  button.title = i18n.global.t('app.name')
  // When the switch animation just landed the mark here, the button is already "in place":
  // playing the entrance pop on top of that would double up the movement.
  if (restoreArrived) {
    restoreArrived = false
    button.style.animation = 'none'
  }
  // Just the logo mark at rest; hovering slides it left and reveals the wordmark.
  button.setAttribute('aria-label', i18n.global.t('app.name'))
  const inner = document.createElement('span')
  inner.className = 'bewlytube-restore__inner'
  const mark = document.createElement('span')
  mark.className = 'bewlytube-restore__mark'
  mark.appendChild(parseSvgElement(brandIconSvg()))
  const label = document.createElement('span')
  label.className = 'bewlytube-restore__label'
  label.appendChild(parseSvgElement(brandWordmarkSvg()))
  inner.append(mark, label)
  button.appendChild(inner)
  button.addEventListener('click', () => {
    if (!isExtensionContextValid()) {
      sessionStorage.setItem(RESTORE_AFTER_RELOAD_KEY, '1')
      location.reload()
      return
    }
    // 首页：翻转设置就会切回 BewlyTube（切换动画由设置 watcher 驱动），
    // 一条代码路径同时服务两个方向和两种触发方式。
    //
    // ⚠️ 其它页面不一样：BewlyTube **只接管首页**，所以"回到 BewlyTube"在那里
    // 只有一个意思 —— 回首页。不这么做的话，在 /watch 上点它什么都不会发生
    // （设置本来就是 false，翻转成 false 没有任何变化）。
    if (options.canTakeOverHere()) {
      settings.value.useOriginalYouTubePage = false
      return
    }
    settings.value.useOriginalYouTubePage = false
    // TODO（仓库所有者第四十三轮）：「暂时切回 youtube 主页可以，但是我们之后还要做
    // 播放页面的美化，之后要记得改回来」—— 等 /watch 等页面也被 BewlyTube 接管之后，
    // 这里应该改成**回到当前页面的 BewlyTube 版**，而不是无脑回首页。
    //
    // 第五十轮补：这里以前是**直接** `location.href`，跳得很硬。现在先播一段
    // 离场动画（图标飞向左上角的 logo 位 + 同色遮罩铺满），动画结束再跳 ——
    // 目标页的底色和 logo 位置正好接得上。
    options.onDeparture()
  })
  document.documentElement.appendChild(button)
}

export function hideRestoreButton() {
  document.getElementById(RESTORE_BUTTON_ID)?.remove()
}
