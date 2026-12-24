import { settings } from '~/logic'
import { isFullTakeoverPage, isShellTakeoverPage } from '~/utils/main'

const SLIDER_HIDDEN_ATTR = 'data-bwt-slider-hidden'
const TAB_BORDER_HIDDEN_ATTR = 'data-bwt-tab-border-hidden'

/**
 * 播放列表页面（/feed/playlists）专属胶囊纠偏：
 * 1. 将分类胶囊里的“播放列表”（或 Playlists）文字替换为“全部”（或 All）；
 * 2. 当处于全部视图（未选中音乐/合辑/自有/已保存等其他分类）时，将该胶囊点亮为激活高亮态。
 */
export function syncFeedPlaylistsChips() {
  if (settings.value.useOriginalYouTubePage || location.pathname !== '/feed/playlists')
    return

  const isEn = (settings.value.language || 'cmn-CN').startsWith('en')
  const allText = isEn ? 'All' : '全部'

  const chips = document.querySelectorAll<HTMLElement>(
    'chip-view-model, yt-chip-cloud-chip-renderer, chip-shape',
  )
  if (!chips.length)
    return

  let targetChip: HTMLElement | null = null
  let anyOtherSelected = false

  chips.forEach((c) => {
    const text = c.textContent?.trim()
    const isPlaylistChip = text === '播放列表' || text === 'Playlists' || text === '全部' || text === 'All'

    if (isPlaylistChip) {
      targetChip = c
      const textContainer = c.querySelector<HTMLElement>(
        '.ytChipShapeText, [class*="chip-shape__text"], yt-formatted-string, span',
      )
      if (textContainer && textContainer.textContent?.trim() !== allText) {
        textContainer.textContent = allText
      }
    }
    else {
      const btn = c.querySelector('button')
      const isSelected = btn?.getAttribute('aria-selected') === 'true'
        || c.classList.contains('iron-selected')
        || c.classList.contains('ytChipShapeActive')
      if (isSelected)
        anyOtherSelected = true
    }
  })

  if (targetChip) {
    const shouldHighlight = !anyOtherSelected
    const btn = (targetChip as HTMLElement).querySelector('button') || (targetChip as HTMLElement)
    btn.classList.toggle('bwt-chip--selected', shouldHighlight)
    btn.setAttribute('data-bwt-chip-selected', shouldHighlight ? 'true' : 'false')
    if (shouldHighlight) {
      btn.setAttribute('aria-selected', 'true')
    }
  }
}

function injectShadowTabStyle(root: ShadowRoot) {
  if (settings.value.useOriginalYouTubePage) {
    const existing = root.querySelector('style[data-bwt-tab-kill]')
    if (existing)
      existing.remove()
    return
  }
  if (root.querySelector('style[data-bwt-tab-kill]'))
    return
  const style = document.createElement('style')
  style.setAttribute('data-bwt-tab-kill', 'true')
  style.textContent = `
    #tabs-divider,
    [id*="tabs-divider"],
    .tabs-divider,
    [class*="tabs-divider"],
    #selectionBar,
    [id*="selectionBar"],
    [id*="selection-bar"],
    .selection-bar,
    [class*="selection-bar"],
    .tabGroupShapeSlider,
    [class*="tabGroupShapeSlider"],
    .yt-tab-group-shape-wiz__slider,
    [class*="tab-group-shape-wiz__slider"],
    .yt-tab-shape-wiz__slider,
    [class*="tab-shape-wiz__slider"],
    .yt-tab-shape-wiz__indicator,
    [class*="tab-shape-wiz__indicator"],
    /* 穿透 Shadow DOM：消灭指示条与胶囊描边杂质，坚决不误杀按钮的交互反馈层 */
    .ytChipShapeOverlay,
    .ytChipShapeFocusRing,
    [class*="FocusRing"],
    [class*="focus-ring"] {
      display: none !important;
      opacity: 0 !important;
      visibility: hidden !important;
      height: 0 !important;
      width: 0 !important;
      max-height: 0 !important;
      max-width: 0 !important;
      border: none !important;
      outline: none !important;
      box-shadow: none !important;
      background: transparent !important;
      pointer-events: none !important;
      transform: scale(0) !important;
    }
    /* 彻底杜绝胶囊及其内部节点在 Shadow DOM 内使用伪元素产生圆圈或蒙层 */
    chip-shape::before,
    chip-shape::after,
    chip-view-model::before,
    chip-view-model::after,
    yt-chip-shape::before,
    yt-chip-shape::after,
    chip-shape button::before,
    chip-shape button::after,
    chip-view-model button::before,
    chip-view-model button::after,
    .ytChipShapeChip::before,
    .ytChipShapeChip::after {
      content: none !important;
      display: none !important;
      border: none !important;
      outline: none !important;
      box-shadow: none !important;
    }
    :host([no-bar]) #selectionBar,
    :host([no-bar]) .selection-bar {
      display: none !important;
    }
    #tabsContainer,
    #tabsContent,
    .tabs-container,
    [id*="tabsContainer"],
    [id*="tabs-container"],
    [role="tablist"],
    .yt-tab-group-shape-wiz__tabs {
      display: flex !important;
      flex-direction: row !important;
      align-items: center !important;
      justify-content: flex-start !important;
      gap: 8px !important;
      overflow: visible !important;
    }
    /* 穿透 Shadow DOM：消灭 YouTube 芯片胶囊内部 button 的原生白底黑字方块与聚焦边框（严格锁定全圆角，绝不误伤 Dock 与全站按钮） */
    chip-shape button,
    chip-view-model button,
    button.yt-chip-shape-wiz,
    .yt-chip-shape-wiz,
    [class*="chip-shape-wiz"],
    button.ytChipShapeButtonReset {
      border-radius: var(--bwt-control-radius, 999px) !important;
      outline: none !important;
      border: none !important;

      &:focus,
      &:focus-visible,
      &:focus-within {
        outline: none !important;
        border: none !important;
      }
    }
    /* 胶囊内部所有子节点（.ytChipShapeChip、文字容器等）绝对禁止设置圆角与阴影，从源头扼杀圆圈形成 */
    .ytChipShapeChip,
    .ytChipShapeChip *,
    button.yt-chip-shape-wiz *,
    chip-shape button * {
      border-radius: 0 !important;
      box-shadow: none !important;
      border: none !important;
      outline: none !important;
      background: transparent !important;
    }
    /* 彻底消灭 tab 内部干扰布局的背景与边框 */
    .yt-tab-shape-wiz__tab {
      background: transparent !important;
      background-color: transparent !important;
      border: none !important;
      outline: none !important;
      box-shadow: none !important;
      border-radius: var(--bwt-control-radius, 999px) !important;
      color: inherit !important;
    }
    /* 搜索展开项：清除 Shadow DOM 内部任何向左绝对定位与位移，强制左边缘锚定朝右展开 */
    :host(ytd-expandable-tab-renderer),
    :host([class*="expandable-tab"]),
    :host([show-input]),
    :host([expanded]),
    ytd-expandable-tab-renderer,
    [class*="expandable-tab"] {
      position: relative !important;
      inset: auto !important;
      left: 0 !important;
      right: auto !important;
      margin: 0 !important;
      margin-left: 0 !important;
      margin-right: auto !important;
      margin-inline-start: 0 !important;
      margin-inline-end: auto !important;
      transform: none !important;
      transform-origin: left center !important;
    }
  `
  root.appendChild(style)
}

/**
 * 还原被 purgeTabSliders 隐藏或禁用的原生 YouTube 下划线、滑条和 Polymer 属性。
 * 当用户处于“使用 YouTube 原版页面”（useOriginalYouTubePage === true）或非接管页面时，
 * 彻底释放所有原生 DOM 与 ShadowRoot，确保原生 YouTube 100% 纯净、原汁原味零污染。
 */
export function restoreTabSliders(getContainerEl: () => HTMLElement | null) {
  const containerEl = getContainerEl()

  function restoreElementStyles(el: HTMLElement) {
    if (el.hasAttribute(TAB_BORDER_HIDDEN_ATTR)) {
      el.style.removeProperty('border-bottom')
      el.removeAttribute(TAB_BORDER_HIDDEN_ATTR)
    }
    if (!el.hasAttribute(SLIDER_HIDDEN_ATTR))
      return
    el.style.removeProperty('display')
    el.style.removeProperty('visibility')
    el.style.removeProperty('opacity')
    el.style.removeProperty('height')
    el.style.removeProperty('width')
    el.style.removeProperty('max-height')
    el.style.removeProperty('max-width')
    el.style.removeProperty('background')
    el.style.removeProperty('background-color')
    el.style.removeProperty('border')
    el.style.removeProperty('border-bottom')
    el.style.removeProperty('transform')
    el.style.removeProperty('pointer-events')
    el.style.removeProperty('position')
    el.style.removeProperty('top')
    el.removeAttribute(SLIDER_HIDDEN_ATTR)
  }

  function cleanTree(node: Node) {
    if (!node)
      return
    if (node === containerEl || (node instanceof HTMLElement && (node.id === 'bewlytube' || node.classList?.contains('bewlytube-app'))))
      return

    if (node instanceof HTMLElement) {
      if (node.hasAttribute('data-bwt-no-bar')) {
        node.removeAttribute('no-bar')
        node.removeAttribute('data-bwt-no-bar')
        ;(node as any).noBar = false
      }
      restoreElementStyles(node)

      if (node.shadowRoot) {
        node.shadowRoot.querySelectorAll('style[data-bwt-tab-kill]').forEach(s => s.remove())
        node.shadowRoot.querySelectorAll<HTMLElement>(`[${SLIDER_HIDDEN_ATTR}], [${TAB_BORDER_HIDDEN_ATTR}]`).forEach(restoreElementStyles)
        cleanTree(node.shadowRoot)
      }
    }

    const children = node.childNodes
    for (let i = 0; i < children.length; i++) {
      cleanTree(children[i])
    }
  }

  cleanTree(document.body || document.documentElement)

  // 还原所有搜索胶囊的内联样式，确保原生 YouTube 100% 纯净零污染
  const searchTabs = document.querySelectorAll<HTMLElement>('ytd-expandable-tab-renderer, [class*="expandable-tab"], [data-bwt-search-locked]')
  searchTabs.forEach((el) => {
    el.removeAttribute('data-bwt-search-locked')
    el.style.removeProperty('position')
    el.style.removeProperty('left')
    el.style.removeProperty('right')
    el.style.removeProperty('top')
    el.style.removeProperty('bottom')
    el.style.removeProperty('inset')
    el.style.removeProperty('margin')
    el.style.removeProperty('margin-left')
    el.style.removeProperty('margin-right')
    el.style.removeProperty('float')
    el.style.removeProperty('transform')
    el.style.removeProperty('transform-origin')
  })
}

export function isTabPurgeTarget(): boolean {
  if (settings.value.useOriginalYouTubePage)
    return false
  return isFullTakeoverPage(settings.value.takeoverHomePage) || isShellTakeoverPage(settings.value.takeoverHomePage)
}

/**
 * 隐藏 YouTube 频道页与原生导航栏残留的下划线短横线、滑条（改为纯样式无损隐藏，不删除节点以便切回原版时完整还原）
 * 1. 穿透整棵 DOM 树的相关 ShadowRoot，杜绝 ShadowBoundary 盲区；
 * 2. 对所有 Polymer Tabs 注入原生 no-bar 属性，压制 selectionBar 渲染与定位；
 * 3. 设立安全守卫，仅对纯指示条几何元素与胶囊描边杂质打标隐藏，绝不伤害文本、按钮与输入框；
 * 4. 在原生 YouTube 模式下不执行，并及时还原所有被打标的节点。
 */
export function purgeTabSliders(getContainerEl: () => HTMLElement | null) {
  if (!isTabPurgeTarget()) {
    restoreTabSliders(getContainerEl)
    return
  }

  const chipBloatSelectors = [
    '.ytChipShapeOverlay',
    '.ytChipShapeFocusRing',
    '[class*="FocusRing"]',
    '[class*="focus-ring"]',
  ].join(', ')

  // 1. 定点精准穿透隐藏，保留原生节点以便切回原版页面时无损恢复
  try {
    const barSelectors = [
      '#selectionBar',
      '[id*="selectionBar"]',
      '[id*="selection-bar"]',
      '[id*="selection_bar"]',
      '.selection-bar',
      '[class*="selection-bar"]',
      '[class*="selectionBar"]',
      '.yt-tab-group-shape-wiz__slider',
      '[class*="tab-group-shape-wiz__slider"]',
      '.yt-tab-group-shape-wiz__indicator',
      '[class*="tab-group-shape-wiz__indicator"]',
      '.yt-tab-group-shape-wiz__tab-bar',
      '[class*="tab-group-shape-wiz__tab-bar"]',
      '.yt-tab-group-shape-wiz__underline',
      '[class*="tab-group-shape-wiz__underline"]',
      '.yt-tab-shape-wiz__slider',
      '[class*="tab-shape-wiz__slider"]',
      '.yt-tab-shape-wiz__indicator',
      '[class*="tab-shape-wiz__indicator"]',
      '.tabGroupShapeSlider',
      '.tabGroupShapeSliderTransition',
      '[class*="tabGroupShapeSlider"]',
      '[class*="TabGroupShapeSlider"]',
      '.ytTabShapeTabBar',
      '.ytTabShapeTabBarSelected',
      '[class*="TabShapeTabBar"]',
      '#tabs-divider',
      '[id*="tabs-divider"]',
      '.tabs-divider',
      '[class*="tabs-divider"]',
    ].join(', ')

    function isSafeToHideBar(el: HTMLElement): boolean {
      if (!el || el === document.body || el === document.documentElement)
        return false
      if (el.id === 'bewlytube' || el.closest('#bewlytube'))
        return false
      // 铁壁安全守卫 1：自身是 Tab 或 Chip 胶囊或交互控件，绝对不隐藏
      if (el.matches('tp-yt-paper-tab, yt-tab-shape, [role="tab"], ytd-expandable-tab-renderer, yt-chip-cloud-chip-renderer, yt-filter-chip-renderer, chip-shape, chip-view-model, button, a, input, iron-selector'))
        return false
      // 铁壁安全守卫 2：内部包含 Tab 或 Chip 胶囊或交互元素，绝对不隐藏
      if (el.querySelector('tp-yt-paper-tab, yt-tab-shape, [role="tab"], button, input, form, a, yt-icon, svg, yt-chip-cloud-chip-renderer, yt-filter-chip-renderer, chip-shape, chip-view-model'))
        return false
      // 铁壁安全守卫 3：内部包含可见文字，绝对不隐藏
      const text = el.textContent?.trim()
      if (text && text.length > 0)
        return false
      return true
    }

    function hideBarNode(el: HTMLElement) {
      if (isSafeToHideBar(el)) {
        el.setAttribute(SLIDER_HIDDEN_ATTR, 'true')
        el.style.setProperty('display', 'none', 'important')
        el.style.setProperty('opacity', '0', 'important')
        el.style.setProperty('visibility', 'hidden', 'important')
        el.style.setProperty('height', '0px', 'important')
      }
    }

    // A. 常规 Light DOM 中的下划线滑块与横条改纯样式无损隐藏
    document.querySelectorAll<HTMLElement>(barSelectors).forEach(hideBarNode)

    // B. 针对 Tab 宿主容器设置 no-bar 属性，穿透 Shadow DOM 并对指示条纯样式隐藏
    const directTargets = document.querySelectorAll<HTMLElement>(
      'tp-yt-paper-tabs, yt-tab-group-shape, paper-tabs, #tabs-container',
    )
    directTargets.forEach((el) => {
      if (el.tagName.toLowerCase().includes('paper-tabs')) {
        if (!el.hasAttribute('no-bar')) {
          el.setAttribute('no-bar', '')
          el.setAttribute('data-bwt-no-bar', 'true')
        }
        ;(el as any).noBar = true
      }
      if (el.shadowRoot) {
        injectShadowTabStyle(el.shadowRoot)
        const bars = el.shadowRoot.querySelectorAll<HTMLElement>(barSelectors)
        bars.forEach(hideBarNode)
      }
    })

    // C. 选中的 Tab 消除底部边框并打标，切回原版时可精确还原
    const selectedTabs = document.querySelectorAll<HTMLElement>(
      'tp-yt-paper-tab.iron-selected, tp-yt-paper-tab[aria-selected="true"], yt-tab-shape.yt-tab-shape-wiz--tab-selected, yt-tab-shape[aria-selected="true"], yt-tab-shape[tab-selected], [role="tab"][aria-selected="true"]',
    )
    selectedTabs.forEach((tab) => {
      tab.setAttribute(TAB_BORDER_HIDDEN_ATTR, 'true')
      tab.style.setProperty('border-bottom', 'none', 'important')
    })

    // D. 清理二级 Filter Chips 内部所有子项可能残留的原生内联 margin，确保 gap: 8px 绝对精准生效
    const chipsItems = document.querySelectorAll<HTMLElement>(
      'ytd-feed-filter-chip-bar-renderer yt-chip-cloud-chip-renderer, '
      + 'ytd-feed-filter-chip-bar-renderer yt-chip-shape, '
      + 'ytd-feed-filter-chip-bar-renderer chip-shape, '
      + 'ytd-feed-filter-chip-bar-renderer chip-view-model, '
      + 'ytd-feed-filter-chip-bar-renderer .ytChipShapeHost, '
      + 'yt-chip-group-shape > *, '
      + '.ytChipGroupShapeHost > *, '
      + 'ytd-channel-sub-menu-renderer yt-chip-cloud-chip-renderer, '
      + 'ytd-channel-sub-menu-renderer yt-chip-shape, '
      + 'ytd-channel-sub-menu-renderer chip-shape, '
      + 'iron-selector#chips > *',
    )
    chipsItems.forEach((c) => {
      if (c.style.marginRight)
        c.style.removeProperty('margin-right')
      if (c.style.marginLeft)
        c.style.removeProperty('margin-left')
      if (c.style.margin)
        c.style.removeProperty('margin')
      if (c.style.marginInlineStart)
        c.style.removeProperty('margin-inline-start')
      if (c.style.marginInlineEnd)
        c.style.removeProperty('margin-inline-end')
    })

    // E. 对 Filter Chips 及全站胶囊内部原生生成的描边杂质改纯样式无损隐藏（严格限定在 Chip 容器内，绝不波及普通按钮）
    document.querySelectorAll<HTMLElement>(chipBloatSelectors).forEach((el) => {
      if (el.closest('chip-shape, chip-view-model, yt-chip-cloud-chip-renderer, yt-filter-chip-renderer, ytd-feed-filter-chip-bar-renderer')) {
        el.setAttribute(SLIDER_HIDDEN_ATTR, 'true')
        el.style.setProperty('display', 'none', 'important')
      }
    })
  }
  catch {}
}

/**
 * 频道页搜索胶囊轻量纠偏：
 * 移除原生 YouTube 展开可能残留的内联 left/right，交由 CSS !important 声明式严格锁定左边缘向右单向展开。
 * 绝不在内部循环修改 style/class，彻底根治递归 Mutation 死循环导致的页面卡死！
 */
function cleanSearchInlineStyles(el: HTMLElement) {
  if (!el || !isTabPurgeTarget())
    return

  if (el.style.left)
    el.style.removeProperty('left')
  if (el.style.right)
    el.style.removeProperty('right')
  if (el.style.transform && el.style.transform !== 'none')
    el.style.removeProperty('transform')

  const form = el.querySelector<HTMLElement>('form, #form, #search-box, tp-yt-paper-input')
  if (form) {
    if (form.style.left)
      form.style.removeProperty('left')
    if (form.style.right)
      form.style.removeProperty('right')
    if (form.style.transform && form.style.transform !== 'none')
      form.style.removeProperty('transform')
  }
}

function findSearchTabFromEvent(e: Event): HTMLElement | null {
  const path = e.composedPath?.() || []
  for (const item of path) {
    if (item instanceof HTMLElement) {
      const tag = item.tagName.toLowerCase()
      if (tag === 'ytd-expandable-tab-renderer' || tag.includes('expandable-tab'))
        return item
    }
  }
  const target = e.target as HTMLElement | null
  return target?.closest<HTMLElement>('ytd-expandable-tab-renderer, [class*="expandable-tab"]') || null
}

export function setupTabSliderListeners(getContainerEl: () => HTMLElement | null) {
  document.addEventListener('click', (e) => {
    if (!isTabPurgeTarget())
      return
    const target = e.target as HTMLElement | null

    // 监听选项卡点击，轻量压制原生下划线
    if (target?.closest('tp-yt-paper-tab, yt-tab-shape, [role="tab"]')) {
      setTimeout(() => purgeTabSliders(getContainerEl), 60)
    }

    // 监听频道页搜索按钮点击，轻量清除内联位移
    const searchTab = findSearchTabFromEvent(e)
    if (searchTab) {
      cleanSearchInlineStyles(searchTab)
    }
  }, true)

  document.addEventListener('pointerdown', (e) => {
    if (!isTabPurgeTarget())
      return
    const searchTab = findSearchTabFromEvent(e)
    if (searchTab) {
      cleanSearchInlineStyles(searchTab)
    }
  }, { capture: true, passive: true })

  document.addEventListener('focusin', (e) => {
    if (!isTabPurgeTarget())
      return
    const searchTab = findSearchTabFromEvent(e)
    if (searchTab) {
      cleanSearchInlineStyles(searchTab)
    }
  }, { capture: true, passive: true })
}
