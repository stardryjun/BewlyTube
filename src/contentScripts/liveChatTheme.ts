/**
 * 直播聊天框接入站内毛玻璃（第四百四十五轮，仓库所有者：电台、直播的聊天框也需要优化；docs/02 §6 第 39 条）。
 *
 * 聊天是同域 iframe（ytd-live-chat-frame > iframe#chatframe，/live_chat），扩展样式进不去，
 * 与「我的广告中心」（frameTheme.ts）同样由内容脚本往它的 document 注入样式，颜色在注入时从全站令牌读出。
 * 原生聊天整块铺 #0f0f0f（--yt-live-chat-background-color / header / action-panel 三个变量，实测），
 * 外层又是 1px 20% 白边框；这里把这些底色变量改透明，外层（watchPage.scss）垫当前视频封面 + 站内玻璃，
 * 与播放列表面板一致。聊天内的提示卡片、输入框、弹出对话框改为站内令牌。
 */
import { isNativeHandback, onNativeHandbackChange } from '~/utils/main'

const STYLE_ID = 'bwt-live-chat-theme'
/** 聊天文档 `<html>` 上原本有没有 `dark`（'1' / '0'），第一次改它时记下，交还原生时按它还原 */
const ORIGINAL_DARK_ATTR = 'data-bwt-original-dark'

/**
 * 聊天框的深浅跟随站内主题（第四百六十二轮，仓库所有者：「深色模式根本看不清字」）。
 *
 * 聊天是独立文档，YouTube 只看它自己 `<html>` 上的 `dark` 属性决定配色（实测站内深色、外层已挂 `dark` 时，
 * 聊天文档仍无 `dark`，正文 rgb(0,0,0)、作者名 rgb(96,96,96)，压在深色玻璃上看不清）。
 * 外层由 useDark 的 applyYoutubeTheme 强挂，聊天这里同样按站内 `.dark` 挂 / 摘；交还原生时还原成原来的样子。
 */
/**
 * 外层页面的深色令牌表（`[dark] { --t…: … }`，YouTube 新配色的混淆令牌，实测 121 个）。
 *
 * 只挂 `dark` 不够：聊天文档只带了它加载时那一套令牌（实测作者名用的 `--t4a6da19e16bf221a` 在聊天里只有
 * `:root = #606060`，外层则有 `[dark] = #aaa` / `[light] = #606060` 两套），旧变量翻了（正文变白），新令牌没有深色值。
 * 两边是同一版 YouTube，令牌名一致，从外层读出来注入。读一次缓存（扫外层全部样式表实测约 28ms）。
 */
let darkTokenDeclarations: string | null = null
function parentDarkTokens(): string {
  if (darkTokenDeclarations !== null)
    return darkTokenDeclarations
  const found: string[] = []
  const walk = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSStyleRule) {
        if (rule.selectorText === '[dark]')
          found.push(rule.style.cssText)
      }
      else if ('cssRules' in rule) {
        walk((rule as CSSGroupingRule).cssRules)
      }
    }
  }
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      walk(sheet.cssRules)
    }
    catch {
      // 跨域样式表读不了规则，跳过
    }
  }
  // 样式表还没加载全时可能读不到，读到了才缓存
  const text = found.join('\n')
  if (text)
    darkTokenDeclarations = text
  return text
}

function syncChatTheme(doc: Document, native: boolean) {
  const root = doc.documentElement
  if (native) {
    const original = root.getAttribute(ORIGINAL_DARK_ATTR)
    if (original === null)
      return
    root.toggleAttribute('dark', original === '1')
    root.removeAttribute(ORIGINAL_DARK_ATTR)
    return
  }
  if (!root.hasAttribute(ORIGINAL_DARK_ATTR))
    root.setAttribute(ORIGINAL_DARK_ATTR, root.hasAttribute('dark') ? '1' : '0')
  root.toggleAttribute('dark', document.documentElement.classList.contains('dark'))
}
const FRAME_SELECTOR = 'ytd-live-chat-frame iframe'

function themeCss(): string {
  const s = getComputedStyle(document.documentElement)
  const v = (name: string) => s.getPropertyValue(name).trim()
  // 深色时补上外层的深色令牌表（见 parentDarkTokens）。聊天自带的默认值有的写在 `:root`、有的写在 `:root:root`
  // （实测置顶横幅频道名的文字色 --t6216186c28b3834b 为 `:root:root = #f1f1f1`，只写 html[dark] 压不过，白底白字），
  // 选择器提到 html[dark]:root:root
  const darkTokens = document.documentElement.classList.contains('dark') ? parentDarkTokens() : ''
  return `
    ${darkTokens ? `html[dark]:root:root { ${darkTokens} }` : ''}
    /* 不设 color-scheme：内嵌页与外层配色方案不一致时浏览器会给它铺一层不透明底（frameTheme.ts 同理） */
    html, body, yt-live-chat-app { background: transparent !important; }
    /* 原生在 html 与 html[dark] 上各定义一遍（实测），只写 html 压不过 html[dark] */
    html, html[dark] {
      scrollbar-width: thin;
      scrollbar-color: ${v('--bwt-fill-3')} transparent;
      --yt-live-chat-background-color: transparent !important;
      --yt-live-chat-header-background-color: transparent !important;
      --yt-live-chat-action-panel-background-color: transparent !important;
      --yt-live-chat-ninja-message-background-color: transparent !important;
      --yt-live-chat-ticker-arrow-background: transparent !important;
      --yt-live-chat-vem-background-color: ${v('--bwt-fill-1')} !important;
      /* 「加载中」闪烁占位（yt-live-chat-renderer[loading] #chat::after，整块盖在消息区上）：原生底是不透明的看不出来，
         底色改透明后它成了一整块 20% 灰（深色 40% 近黑）。改为站内浅填充，保留原生的滑动高光（第四百六十一轮） */
      --yt-live-chat-shimmer-background-color: ${v('--bwt-fill-1')} !important;
      --yt-live-chat-action-panel-background-color-transparent: ${v('--bwt-elevated')} !important;
      --yt-live-chat-dialog-background-color: ${v('--bwt-elevated')} !important;
      --yt-live-chat-button-default-background-color: ${v('--bwt-control-fill')} !important;
      --yt-live-chat-button-dark-background-color: ${v('--bwt-control-fill')} !important;
      --yt-live-chat-text-input-field-suggestion-background-color: ${v('--bwt-elevated')} !important;
      --yt-live-chat-text-input-field-suggestion-background-color-hover: ${v('--bwt-fill-2')} !important;
    }
    /* 聊天主体与输入区直接用混淆令牌（实测 var(--t3e41d7b17b187f69)，名字随 YouTube 发版会变）铺 #0f0f0f，
       不走上面的变量，只能按元素直接改透明 */
    yt-live-chat-renderer, yt-live-chat-header-renderer, yt-live-chat-message-input-renderer, yt-live-chat-ticker-renderer {
      background: transparent !important;
    }
    /* 输入框胶囊：站内控件平涂底（原生 10% 白） */
    yt-live-chat-text-input-field-renderer #input-container, yt-live-chat-message-input-renderer #input-container {
      background: ${v('--bwt-control-fill')} !important;
    }
    /* 顶栏与输入区之间用发丝线分开（原生靠两块同色不透明底，底色去掉后需要分隔） */
    yt-live-chat-header-renderer { border-bottom: 1px solid ${v('--bwt-border-color')} !important; }
    yt-live-chat-message-input-renderer { border-top: 1px solid ${v('--bwt-border-color')} !important; }
    /* 置顶横幅（yt-live-chat-banner-renderer，底色取 --yt-live-chat-action-panel-renderer-fallback-background-color，
       原生 #f2f2f2 / 深色 #272727 实底，实测）：改为站内浮层毛玻璃，它压在消息列表上，模糊的是身后的消息（第四百六十一轮） */
    yt-live-chat-banner-renderer:not([is-goal-banner]) {
      background: ${v('--bwt-elevated')} !important;
      backdrop-filter: ${v('--bwt-filter-glass-1')} !important;
      box-shadow: ${v('--bwt-glass-edge')} !important;
    }
    /* 「欢迎使用实时聊天」等提示卡片：站内卡片圆角 */
    yt-live-chat-viewer-engagement-message-renderer #card { border-radius: ${v('--bwt-radius-half') || '8px'} !important; }
    /* 弹出的对话框、表情选择等浮层：站内毛玻璃 */
    tp-yt-paper-dialog, yt-live-chat-action-panel-renderer, yt-emoji-picker-renderer {
      background: ${v('--bwt-elevated')} !important;
      backdrop-filter: ${v('--bwt-filter-glass-1')} !important;
      box-shadow: ${v('--bwt-glass-edge')}, ${v('--bwt-shadow-3')} !important;
      border-radius: ${v('--bwt-radius-half') || '8px'} !important;
    }
    /* 点开的下拉菜单（第四百四十六轮，仓库所有者：点击的弹出窗口还是老样子）：
       左上「重要消息 / 实时聊天」是 tp-yt-paper-listbox，右上「更多选项」是 ytd-menu-popup-renderer，
       原生均为 rgb(40,40,40) 实底、无模糊（实测）。改为与主页面 common.scss 下拉面板同一规格：
       --bwt-elevated + 标准模糊 + 发丝描边 + shadow-2，18px 圆角、6px 内边距；中间层一律透明 */
    tp-yt-iron-dropdown tp-yt-paper-listbox.dropdown-content, ytd-menu-popup-renderer {
      border: none !important;
      border-radius: 18px !important;
      padding: 6px !important;
      box-sizing: border-box !important;
      overflow: hidden !important;
      --paper-listbox-background-color: transparent !important;
      background: ${v('--bwt-elevated')} !important;
      backdrop-filter: ${v('--bwt-filter-glass-1')} !important;
      box-shadow: ${v('--bwt-glass-edge')}, ${v('--bwt-shadow-2')} !important;
    }
    /* 模式菜单的选项外面套着 a（选中时 a.iron-selected 自带 10% 白底，实测），与主页面同样清成透明 */
    ytd-menu-popup-renderer tp-yt-paper-listbox, ytd-menu-popup-renderer #items,
    ytd-menu-service-item-renderer, ytd-menu-navigation-item-renderer,
    tp-yt-paper-listbox.dropdown-content > a {
      background: transparent !important;
      padding: 0 !important;
      margin: 0 !important;
    }
    /* 选项（第四百四十七轮，仓库所有者：方块感很重，不是我们之前的下拉框风格）：与站内 components/Select.vue 同一规格——
       32px 高胶囊（9999px 圆角）、左右 20 / 16px、13.5px，选项之间 4px；悬停 --bwt-option-hover-*；
       选中项主题色加粗 + --bwt-option-selected-* 底 + 右侧主题色对勾。第四百四十六轮用的是 12px 圆角、两行文字的大方块 */
    tp-yt-iron-dropdown tp-yt-paper-listbox.dropdown-content, ytd-menu-popup-renderer #items {
      display: flex !important;
      flex-direction: column !important;
      gap: 4px !important;
    }
    tp-yt-iron-dropdown tp-yt-paper-listbox.dropdown-content, ytd-menu-popup-renderer {
      min-width: 156px !important;
    }
    /* 列表与每一项撑满面板（第四百四十八轮实测：单条消息的「举报 / 屏蔽」菜单面板 156px，内部列表按文字只有 114px，
       悬停胶囊右侧空出一截） */
    ytd-menu-popup-renderer tp-yt-paper-listbox, ytd-menu-popup-renderer #items,
    ytd-menu-popup-renderer ytd-menu-service-item-renderer, ytd-menu-popup-renderer ytd-menu-navigation-item-renderer,
    tp-yt-iron-dropdown tp-yt-paper-item {
      width: 100% !important;
      box-sizing: border-box !important;
    }
    /* ytd-menu-popup-renderer 是 inline-grid，列宽按内容算：文字短于最小宽度时，min-width 只撑大外框、列不变宽，
       上面的 width: 100% 也只是列宽的 100%（实测面板 156、列 114）。让唯一一列占满整行 */
    ytd-menu-popup-renderer {
      grid-template-columns: minmax(0, 1fr) !important;
    }
    /* 顶栏模式菜单原生定位在触发器原位（实测触发器 12～36、菜单顶边 12，整个盖住「重要消息 ∨」）；
       与 Select.vue / 评论排序一样放到触发器下方 8px：触发器高 24 + 8。评论排序是在主世界改原生 verticalOffset，
       聊天在 iframe 里、扩展主世界脚本进不去，改用外边距；它在聊天顶部，下方总有空间，不会需要向上展开 */
    yt-live-chat-header-renderer tp-yt-paper-menu-button tp-yt-iron-dropdown {
      margin-top: 32px !important;
    }
    tp-yt-iron-dropdown tp-yt-paper-item {
      display: flex !important;
      align-items: center !important;
      justify-content: space-between !important;
      box-sizing: border-box !important;
      height: 32px !important;
      min-height: 32px !important;
      margin: 0 !important;
      padding: 0 16px 0 20px !important;
      border-radius: 9999px !important;
      font-size: 13.5px !important;
      line-height: 32px !important;
      background: transparent !important;
      box-shadow: none !important;
      color: ${v('--bwt-text-1')} !important;
      cursor: pointer !important;
      transition: background-color 180ms ease, color 180ms ease !important;
    }
    /* 「更多选项」带图标的项：图标与文字之间 12px，左内边距收到 14px 让图标不显得缩进太多 */
    ytd-menu-popup-renderer tp-yt-paper-item {
      justify-content: flex-start !important;
      gap: 12px !important;
      padding-left: 14px !important;
    }
    ytd-menu-popup-renderer tp-yt-paper-item yt-icon {
      width: 20px !important;
      height: 20px !important;
      margin: 0 !important;
      flex-shrink: 0 !important;
    }
    /* 模式菜单：原生是「标题 + 副标题」两行，改为单行胶囊，副标题收起（与 Select.vue 一致只显示选项名） */
    tp-yt-paper-listbox.dropdown-content tp-yt-paper-item-body {
      flex: 1 !important;
      min-width: 0 !important;
      width: auto !important;
      height: auto !important;
      min-height: 0 !important;
      padding: 0 !important;
    }
    tp-yt-paper-listbox.dropdown-content tp-yt-paper-item-body [secondary],
    tp-yt-paper-listbox.dropdown-content tp-yt-paper-item-body > :not(#item-with-badge) {
      display: none !important;
    }
    tp-yt-paper-listbox.dropdown-content #item-with-badge, tp-yt-paper-listbox.dropdown-content .item {
      overflow: hidden !important;
      text-overflow: ellipsis !important;
      white-space: nowrap !important;
      font-size: 13.5px !important;
      line-height: 32px !important;
    }
    /* 选项里的文字与图标原生各自写死颜色（实测 rgb(241,241,241)），改为跟随选项 */
    tp-yt-iron-dropdown tp-yt-paper-item yt-formatted-string, tp-yt-iron-dropdown tp-yt-paper-item yt-icon,
    tp-yt-iron-dropdown tp-yt-paper-item .item, tp-yt-iron-dropdown tp-yt-paper-item #item-with-badge {
      color: inherit !important;
      font-weight: inherit !important;
    }
    /* 原生焦点遮罩（::before，文字色 12%）与选中项外包 a 的 10% 白底都去掉（第四百四十六轮实测） */
    tp-yt-iron-dropdown tp-yt-paper-item::before {
      display: none !important;
    }
    tp-yt-iron-dropdown tp-yt-paper-item:hover, tp-yt-iron-dropdown tp-yt-paper-item:focus-visible {
      background: ${v('--bwt-option-hover-fill')} !important;
      box-shadow: ${v('--bwt-option-hover-shadow') || 'none'} !important;
    }
    /* 选中项（模式菜单当前模式）：主题色加粗 + 选中底 + 对勾 */
    tp-yt-paper-listbox.dropdown-content a.iron-selected tp-yt-paper-item,
    tp-yt-paper-listbox.dropdown-content tp-yt-paper-item.iron-selected {
      color: ${v('--bwt-theme-color')} !important;
      font-weight: 600 !important;
      background: ${v('--bwt-option-selected-fill')} !important;
      box-shadow: ${v('--bwt-option-selected-shadow') || 'none'} !important;
    }
    tp-yt-iron-dropdown tp-yt-paper-item::after {
      display: none !important;
    }
    tp-yt-paper-listbox.dropdown-content a.iron-selected tp-yt-paper-item::after,
    tp-yt-paper-listbox.dropdown-content tp-yt-paper-item.iron-selected::after {
      content: "" !important;
      display: block !important;
      position: static !important;
      flex-shrink: 0 !important;
      width: 4px !important;
      height: 8px !important;
      margin-left: 8px !important;
      opacity: 1 !important;
      background: none !important;
      border-radius: 0 !important;
      border-right: 2px solid ${v('--bwt-theme-color')} !important;
      border-bottom: 2px solid ${v('--bwt-theme-color')} !important;
      transform: rotate(45deg) translateY(-1px) !important;
    }
  `
}

function themeFrame(frame: HTMLIFrameElement): boolean {
  let doc: Document | null = null
  try {
    doc = frame.contentDocument
  }
  catch {
    return true
  }
  if (!doc || !doc.head || doc.URL === 'about:blank')
    return false
  let style = doc.getElementById(STYLE_ID) as HTMLStyleElement | null
  // 交还原生时聊天框保持原样：不注入，已注入的撤掉
  if (isNativeHandback()) {
    style?.remove()
    syncChatTheme(doc, true)
    return true
  }
  syncChatTheme(doc, false)
  if (!style) {
    style = doc.createElement('style')
    style.id = STYLE_ID
    doc.head.appendChild(style)
  }
  style.textContent = themeCss()
  return true
}

/** 文档一出现就注入（每 50ms 看一次，最多 10 秒），不等 load，避免先闪一下原生的 #0f0f0f */
function themeWhenReady(frame: HTMLIFrameElement) {
  const started = Date.now()
  const tick = () => {
    if (themeFrame(frame) || Date.now() - started > 10000)
      return
    window.setTimeout(tick, 50)
  }
  tick()
}

const hooked = new WeakSet<HTMLIFrameElement>()

function hookFrame(frame: HTMLIFrameElement) {
  if (hooked.has(frame))
    return
  hooked.add(frame)
  // 换视频、聊天模式切换（重要消息 / 所有消息）时 iframe 会重新加载
  frame.addEventListener('load', () => themeWhenReady(frame))
  themeWhenReady(frame)
}

export function setupLiveChatTheme() {
  // 聊天框只在直播 / 首播 / 直播回放页出现，由 YouTube 懒创建；跟着节点增删检查一次（每帧最多一次）
  let queued = false
  new MutationObserver(() => {
    if (queued)
      return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      document.querySelectorAll<HTMLIFrameElement>(FRAME_SELECTOR).forEach(hookFrame)
    })
  }).observe(document.documentElement, { childList: true, subtree: true })

  // 深浅切换后令牌值变了，重新注入
  let lastDark = document.documentElement.classList.contains('dark')
  new MutationObserver(() => {
    const dark = document.documentElement.classList.contains('dark')
    if (dark === lastDark)
      return
    lastDark = dark
    document.querySelectorAll<HTMLIFrameElement>(FRAME_SELECTOR).forEach(themeFrame)
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

  // 交还原生 / 收回接管：撤掉或重新注入
  onNativeHandbackChange(() => document.querySelectorAll<HTMLIFrameElement>(FRAME_SELECTOR).forEach(themeFrame))
}
