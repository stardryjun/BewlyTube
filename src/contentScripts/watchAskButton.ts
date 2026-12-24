/**
 * 播放页「提问」（Gemini）按钮移到信息区操作栏（第 576 轮，仓库所有者：把原生右侧竖栏处理掉，
 * 里面的 Gemini 提问放到收藏和更多按钮中间，统一风格）。
 *
 * 原生新版播放页布局（ytd-watch-flexy[fixed-default-panels]）把「更多视频 / 说明 / 评论 / 提问」放在右侧固定竖栏
 * （#fixed-side-menu > yt-side-rail-view-model），watchPage.scss 把竖栏藏掉。「更多视频」是默认显示的右栏，
 * 「说明」「评论」在主栏下方本来就有，只有「提问」没有别的入口。
 *
 * 这里在操作栏 #flexible-item-buttons 末尾（收藏、下载之后，「更多」之前）放一个代理按钮：
 * 类名照抄同一栏「保存」按钮里的 button（原生尺寸与 nativeControls.scss 第 2 节的平涂灰底 + 轻投影都按类名生效），
 * 图标与同栏 mingcute 线条图标统一，由 watchPage.scss 用遮罩画 sparkles-2（不复制原生实心星芒），
 * 点击时转发给竖栏里的原生按钮，打开的仍是原生提问面板。
 * 竖栏里的提问按钮用类名 .you-chat-entrypoint-button 识别（不依赖界面语言）；视频没有提问入口时移除代理按钮。
 * 交还原生时代理按钮由样式隐藏（竖栏恢复显示），不删节点。只读、转发点击，不发请求。
 */
const PROXY_CLASS = 'bwt-ask-action'

function findNativeAsk() {
  return document.querySelector<HTMLButtonElement>('ytd-watch-flexy #fixed-side-menu .you-chat-entrypoint-button button')
}

function syncAskButton() {
  const nativeAsk = findNativeAsk()
  const bar = document.querySelector<HTMLElement>('ytd-watch-flexy ytd-watch-metadata #actions ytd-menu-renderer #flexible-item-buttons')
  const existing = document.querySelectorAll<HTMLElement>(`.${PROXY_CLASS}`)

  if (!nativeAsk || !bar) {
    existing.forEach(el => el.remove())
    return
  }

  // 别处残留的（换视频后操作栏被重建）先清掉
  existing.forEach((el) => {
    if (el.parentElement !== bar)
      el.remove()
  })

  let proxy = bar.querySelector<HTMLElement>(`:scope > .${PROXY_CLASS}`)
  // 原生往这一栏追加按钮时，代理按钮保持在最后
  if (proxy && proxy !== bar.lastElementChild)
    bar.appendChild(proxy)
  if (!proxy) {
    const template = bar.querySelector<HTMLButtonElement>('yt-button-view-model button.ytSpecButtonShapeNextIconButton')
    if (!template)
      return
    proxy = document.createElement('span')
    proxy.className = PROXY_CLASS
    const button = document.createElement('button')
    button.type = 'button'
    button.className = template.className
    const icon = document.createElement('div')
    icon.className = 'ytSpecButtonShapeNextIcon'
    icon.setAttribute('aria-hidden', 'true')
    button.appendChild(icon)
    button.addEventListener('click', () => findNativeAsk()?.click())
    proxy.appendChild(button)
    bar.appendChild(proxy)
  }

  const button = proxy.firstElementChild as HTMLButtonElement
  // 文案跟随原生（aria-label 形如「提问，键盘快捷键 (Shift + 4)」，取逗号前一段作提示）
  const label = (nativeAsk.getAttribute('aria-label') ?? '').split(/[，,]/)[0]
  if (button.getAttribute('aria-label') !== label) {
    button.setAttribute('aria-label', label)
    button.title = label
  }
  button.setAttribute('aria-pressed', nativeAsk.getAttribute('aria-selected') === 'true' ? 'true' : 'false')
}

export function setupWatchAskButton() {
  let queued = false
  const schedule = () => {
    if (queued)
      return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      if (location.pathname === '/watch' || document.querySelector(`.${PROXY_CLASS}`))
        syncAskButton()
    })
  }
  // 竖栏与操作栏都是异步渲染、换视频会重建：跟着节点增删同步一次（每帧最多一次）；选中状态跟 aria-selected 走
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true })
  document.addEventListener('click', schedule, true)
  schedule()
}
