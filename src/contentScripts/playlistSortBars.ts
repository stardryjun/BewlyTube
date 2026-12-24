/**
 * 播放列表页的排序选项直接铺在左侧卡片底部（第四百零九轮，仓库所有者：「把那个手动的选项框里的东西直接放在卡片下面」）。
 *
 * 原生只有一个「手动 ▾」下拉胶囊（`chip-view-model button[role="combobox"]`），选项在点开后才生成于
 * `tp-yt-iron-dropdown > … > yt-list-view-model[role="menu"]`，平时页面上没有。所以这里**借原生菜单完成动作**
 * （同顶栏「创建」菜单的做法，见 TopBar.vue handleCreateAction）：
 * 1. 进页面后静默点开原生下拉一次，读出全部选项文字，再点胶囊收起；
 * 2. 在胶囊栏容器里生成一列 `.bwt-sort-bar`（样式见 playlistPage.scss），当前生效项 = 胶囊上的文字；
 * 3. 点某一条：静默点开原生下拉，点中同名的原生选项，排序由 YouTube 自己完成。
 * 「静默」= 期间 <html> 挂 `bwt-sort-silent`，样式让原生下拉面板透明、不接收指针。
 *
 * 只处理排序下拉（combobox）；「赞过的视频」的分类胶囊（role="tab"）本来就是长条，不经过这里。
 */
import { YOUTUBE_NAVIGATE_FINISH } from '~/constants/globalEvents'
import { settings } from '~/logic'

const BARS_CLASS = 'bwt-sort-bars'
const BAR_CLASS = 'bwt-sort-bar'
const ACTIVE_CLASS = 'bwt-sort-bar--active'
const SILENT_CLASS = 'bwt-sort-silent'

/** 同一个播放列表的选项只读一次 */
const labelCache = new Map<string, string[]>()
let busy = false
let ensureTimer: ReturnType<typeof setTimeout> | null = null
let observer: MutationObserver | null = null

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

function playlistBrowse(): HTMLElement | null {
  return document.querySelector<HTMLElement>('ytd-browse[page-subtype="playlist"]:not([hidden])')
}

function sortButton(): HTMLButtonElement | null {
  return playlistBrowse()?.querySelector<HTMLButtonElement>('chip-view-model button[role="combobox"]') ?? null
}

function currentLabel(button: HTMLButtonElement): string {
  return button.querySelector('.ytChipShapeText')?.textContent?.trim() ?? ''
}

function visibleMenuItems(): HTMLButtonElement[] {
  return Array.from(document.querySelectorAll<HTMLButtonElement>('tp-yt-iron-dropdown yt-list-view-model[role="menu"] button[role="menuitem"]'))
    .filter(item => item.getClientRects().length > 0)
}

/** 静默打开原生排序下拉，交给 `act` 处理选项；返回 act 的结果，打不开时返回 null */
async function withNativeMenu<T>(act: (items: HTMLButtonElement[]) => T): Promise<T | null> {
  const button = sortButton()
  if (!button || busy)
    return null
  busy = true
  const root = document.documentElement
  root.classList.add(SILENT_CLASS)
  try {
    button.click()
    let items: HTMLButtonElement[] = []
    for (let i = 0; i < 30 && !items.length; i++) {
      await sleep(50)
      items = visibleMenuItems()
    }
    if (!items.length)
      return null
    const result = act(items)
    await sleep(50)
    // 只是读取时菜单还开着：再点一次胶囊收起
    if (visibleMenuItems().length)
      button.click()
    return result
  }
  finally {
    // 等收起动画走完再撤掉静默，否则面板会在收起过程中闪一下
    setTimeout(() => root.classList.remove(SILENT_CLASS), 300)
    busy = false
  }
}

function listKey(): string {
  return new URLSearchParams(location.search).get('list') ?? ''
}

/**
 * 点下去立刻高亮的那一项（第四百一十轮）。原生排序约 0.9s 后胶囊文字才更新，
 * 这期间以它为准，免得页面变动触发的重绘把高亮改回旧项；胶囊文字追上或 5s 兜底后清掉。
 */
let pendingLabel: string | null = null
let pendingTimer: ReturnType<typeof setTimeout> | null = null

function activeLabel(button: HTMLButtonElement): string {
  const actual = currentLabel(button)
  if (pendingLabel && actual === pendingLabel)
    clearPending()
  return pendingLabel ?? actual
}

function clearPending() {
  pendingLabel = null
  if (pendingTimer) {
    clearTimeout(pendingTimer)
    pendingTimer = null
  }
}

/** 选项不变时只切换高亮 class，不重建按钮——重建会让主题色与光晕的过渡无从起步 */
function markActive(bars: HTMLElement, active: string) {
  for (const bar of Array.from(bars.children) as HTMLElement[]) {
    const on = bar.textContent === active
    bar.classList.toggle(ACTIVE_CLASS, on)
    bar.setAttribute('aria-selected', String(on))
  }
}

function render(button: HTMLButtonElement, labels: string[]) {
  const header = button.closest('chip-bar-view-model')?.parentElement
  if (!header)
    return
  let bars = header.querySelector<HTMLElement>(`:scope > .${BARS_CLASS}`)
  const active = activeLabel(button)
  const signature = labels.join('\n')
  if (bars?.dataset.signature === signature) {
    markActive(bars, active)
    return
  }
  if (!bars) {
    bars = document.createElement('div')
    bars.className = BARS_CLASS
    bars.setAttribute('role', 'listbox')
    header.append(bars)
  }
  bars.dataset.signature = signature
  bars.replaceChildren(...labels.map((label) => {
    const bar = document.createElement('button')
    bar.type = 'button'
    bar.className = BAR_CLASS
    bar.textContent = label
    bar.setAttribute('role', 'option')
    bar.addEventListener('click', () => choose(label, bar))
    return bar
  }))
  markActive(bars, active)
}

async function choose(label: string, bar: HTMLElement) {
  const button = sortButton()
  if (!button || activeLabel(button) === label)
    return
  // 乐观高亮：先亮被点的这一条，再去借原生菜单
  pendingLabel = label
  if (pendingTimer)
    clearTimeout(pendingTimer)
  pendingTimer = setTimeout(() => {
    // 5s 内胶囊文字没变成这一项（原生操作失败）：退回实际生效的那项
    clearPending()
    scheduleEnsure(0)
  }, 5000)
  if (bar.parentElement)
    markActive(bar.parentElement, label)

  const picked = await withNativeMenu((items) => {
    const item = items.find(i => i.textContent?.trim() === label)
    item?.click()
    return !!item
  })
  if (!picked) {
    clearPending()
    scheduleEnsure(0)
  }
  // 成功时不用再定时校对：原生重建列表与胶囊文字会触发 #primary 的 MutationObserver
}

async function ensure() {
  if (settings.value.useOriginalYouTubePage)
    return
  const button = sortButton()
  if (!button)
    return
  const key = listKey()
  let labels = labelCache.get(key)
  if (!labels) {
    const read = await withNativeMenu(items => items.map(i => i.textContent?.trim() ?? '').filter(Boolean))
    if (!read?.length)
      return
    labels = read
    labelCache.set(key, labels)
  }
  // 读取期间可能已经跳走或胶囊被重建，重新取一次
  const fresh = sortButton()
  if (fresh)
    render(fresh, labels)
}

function scheduleEnsure(delay = 200) {
  if (ensureTimer)
    clearTimeout(ensureTimer)
  ensureTimer = setTimeout(() => {
    ensureTimer = null
    void ensure()
  }, delay)
}

/** 原生排序后会重建胶囊栏，长条随之丢失：只盯播放列表页右栏，变动后合并成一次检查 */
function watchPlaylist() {
  observer?.disconnect()
  const primary = playlistBrowse()?.querySelector('ytd-two-column-browse-results-renderer #primary')
  if (!primary)
    return
  observer = new MutationObserver(() => {
    if (!ensureTimer)
      scheduleEnsure(300)
  })
  observer.observe(primary, { childList: true, subtree: true })
}

function onNavigate() {
  if (location.pathname !== '/playlist') {
    observer?.disconnect()
    observer = null
    return
  }
  watchPlaylist()
  scheduleEnsure(300)
}

export function setupPlaylistSortBars() {
  window.addEventListener(YOUTUBE_NAVIGATE_FINISH, onNavigate)
  onNavigate()
}
