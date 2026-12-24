<script setup lang="ts">
import { onKeyStroke, useDebounceFn } from '@vueuse/core'

import { useSearchOverlay } from '~/composables/useSearchOverlay'
import { settings } from '~/logic'
import { api } from '~/utils/api'
import { brandSearchHeroSvg, SEARCH_HERO_HIDE, YOUTUBE_HERO_HIDE, youtubeSearchHeroHtml } from '~/utils/brand'
import { animateFromCurrent, EASE_IN, EASE_OUT, expandTopBarMark, reducedMotion, retractTopBarMark } from '~/utils/brandMotion'
import { isNativeHandback, isNotFoundPage } from '~/utils/main'

/** `newTab`：在新标签页打开搜索结果（404 页以外，第五百二十二轮） */
const emit = defineEmits<{ submit: [query: string, newTab: boolean] }>()
// 声明放在最前面：下面的语音识别会写它（`defineModel` 是编译宏，位置不影响语义）
const query = defineModel<string>({ default: '' })

// #region 语音搜索（第七十七轮）
//
// 仓库所有人：「原版的搜索框还有语音输入」。用的就是原版那套浏览器接口
// （`SpeechRecognition` / 前缀版 `webkitSpeechRecognition`），不引第三方。
//
// ⚠️ 两点如实说明：
//   · 这个接口**只在小部分浏览器里有**（Chromium 系有、而且 Chrome 会把它送到 Google 的
//     服务器识别），所以按钮在**不支持时整个不渲染** —— 宁可没有，也不要一个点了没反应的按钮；
//   · 识别结果**边听边写进输入框**（`interimResults`），说完停在最后一次结果上，
//     **不自动提交** —— 用户还要能改。

/** 这个浏览器到底有没有语音识别。没有的话按钮不出现 */
const speechSupported = typeof window !== 'undefined'
  && (('SpeechRecognition' in window) || ('webkitSpeechRecognition' in window))

const isListening = ref(false)

/** 只写用得到的那几个成员，避免为了它引 `any` */
interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  start: () => void
  stop: () => void
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
}

let recognition: SpeechRecognitionLike | null = null

function stopListening() {
  isListening.value = false
  recognition?.stop()
  recognition = null
}

function toggleVoice() {
  if (isListening.value) {
    stopListening()
    return
  }

  const w = window as unknown as Record<string, unknown>
  const Ctor = (w.SpeechRecognition ?? w.webkitSpeechRecognition) as
    | (new () => SpeechRecognitionLike)
    | undefined
  if (!Ctor)
    return

  const instance = new Ctor()
  instance.lang = navigator.language || 'en-US'
  instance.interimResults = true
  instance.continuous = false

  instance.onresult = (event) => {
    let text = ''
    for (let i = 0; i < event.results.length; i++)
      text += event.results[i][0]?.transcript ?? ''
    query.value = text.trim()
    open()
  }
  // 说完了、或者用户没给麦克风权限 —— 两种都只是收起状态，**不弹错**
  instance.onend = () => {
    isListening.value = false
    recognition = null
  }
  instance.onerror = () => {
    isListening.value = false
    recognition = null
  }

  recognition = instance
  isListening.value = true
  try {
    instance.start()
  }
  catch {
    // 连点两下时 `start()` 会抛 —— 不是错误，恢复状态就行
    isListening.value = false
    recognition = null
  }
}

// #endregion
/**
 * Top bar search field (docs/01 FR-C3): history chips and live suggestions in a dropdown,
 * ↑/↓ to move, Enter to submit, Esc to dismiss.
 */
const suggestions = ref<string[]>([])
const isOpen = ref(false)
const activeIndex = ref(-1)
const rootRef = ref<HTMLElement>()
// 搜索浮层状态（第五百零七轮，见下方「搜索浮层」一节）
const { phase, notFound } = useSearchOverlay()
const inputRef = ref<HTMLInputElement | null>(null)

const history = computed(() =>
  settings.value.turnOnSearchHistory ? settings.value.searchHistory : [],
)

/** History first, then suggestions that are not already in it. */
const items = computed(() => {
  const q = query.value.trim().toLowerCase()
  const fromHistory = q
    ? history.value.filter(h => h.toLowerCase().includes(q))
    : history.value
  const extra = suggestions.value.filter(s => !fromHistory.includes(s))
  return [...fromHistory, ...extra].slice(0, 10)
})

const fetchSuggestions = useDebounceFn(async (q: string) => {
  if (!q.trim()) {
    suggestions.value = []
    return
  }
  const res = await api.search.getSuggestions(q)
  suggestions.value = res.ok ? res.data : []
}, 200)

watch(query, (q) => {
  activeIndex.value = -1
  fetchSuggestions(q)
})

function open() {
  isOpen.value = true
  if (query.value.trim())
    fetchSuggestions(query.value)
}

function close() {
  isOpen.value = false
  activeIndex.value = -1
}

function submit(value?: string) {
  const q = (value ?? query.value).trim()
  if (!q)
    return

  rememberQuery(q)
  close()
  // 第五百二十二轮（仓库所有者）：新标签页打开搜索结果，本页清空搜索框、浮层收回顶栏；
  // 第五百二十五轮改为跟随设置「搜索结果打开方式」（默认新标签页）。404 页与「当前标签页」时浮层原地淡出、当前页跳转。
  // 新标签页要在这次按键 / 点击的同步调用里打开，否则会被当成弹窗拦下
  if (notFound.value || settings.value.searchResultsOpenMode !== 'newTab') {
    query.value = q
    if (phase.value !== 'closed')
      leaveOverlayForSubmit()
    emit('submit', q, false)
    return
  }
  emit('submit', q, true)
  query.value = ''
  closeOverlay()
}

function rememberQuery(q: string) {
  if (!settings.value.turnOnSearchHistory)
    return
  const next = [q, ...settings.value.searchHistory.filter(item => item !== q)]
  settings.value.searchHistory = next.slice(0, 10)
}

function onClearHistory() {
  settings.value.searchHistory = []
  suggestions.value = []
}

// #region 搜索浮层（第五百零七轮，docs/02 §6 第 43 条；手感在原型里定稿，第 494～506 轮）
//
// 点顶栏搜索框或按 / 打开：背景压暗 + 模糊；搜索框（`.search-bar__float`）从顶栏位置下移到屏幕中上方并变大；
// 大 Logo 一开始就在框的上方、只露出框上沿以上的部分，框扫过时先扫出斜杠，随后 bewly（连同图标）向左、tube 向右从斜杠里滑出；
// 左上角顶栏 Logo 同时收进斜杠。Esc / 点遮罩关闭：文字先缩回斜杠，框再上移回顶栏、顶栏 Logo 从斜杠里滑出。
// 回车：新标签页打开搜索结果，本页清空搜索框、浮层收回（第五百二十二轮）；YouTube 的 404 页上浮层常驻、不能关闭，回车时浮层原地淡出、当前页跳到搜索结果。
const floatRef = ref<HTMLElement | null>(null)
const heroRef = ref<HTMLElement | null>(null)
const heroBewlyTube = brandSearchHeroSvg()
const heroYouTube = youtubeSearchHeroHtml()
/** 大 Logo 四周留给光晕的空白（与样式 `.search-overlay__hero` 的 padding 一致）：遮罩按盒子裁，光晕不能碰到边 */
const HERO_PAD = 120
/** 大 Logo 底边到搜索框顶边 */
const HERO_GAP = 34

interface FloatBox { left: number, top: number, width: number, height: number, font: number }

function slotBox(): FloatBox {
  const r = rootRef.value!.getBoundingClientRect()
  return { left: r.left, top: r.top, width: r.width, height: r.height, font: 14 }
}
/** 用不含滚动条的 clientWidth / clientHeight 居中（innerWidth 含滚动条，居中会偏右半个滚动条宽） */
function centerBox(): FloatBox {
  const vw = document.documentElement.clientWidth
  const vh = document.documentElement.clientHeight
  const width = Math.min(680, vw - 120)
  return { left: (vw - width) / 2, top: Math.round(vh * 0.42), width, height: 56, font: 18 }
}
function currentBox(): FloatBox {
  const el = floatRef.value!
  const r = el.getBoundingClientRect()
  return { left: r.left, top: r.top, width: r.width, height: r.height, font: Number.parseFloat(getComputedStyle(el).fontSize) }
}
function frame(b: FloatBox): Keyframe {
  return { left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px`, fontSize: `${b.font}px` }
}
function placeFloat(b: FloatBox | null) {
  const el = floatRef.value
  if (!el)
    return
  for (const key of ['left', 'top', 'width', 'height', 'fontSize'] as const)
    el.style[key] = b ? (frame(b)[key] as string) : ''
}

let floatAnim: Animation | null = null
/** 搜索框从当前位置移到 `to`；先把终点写进样式，再从当前值播到终点（fill: both，延迟期间停在起点） */
function moveFloat(to: FloatBox, duration: number, delay: number, easing: string): Animation {
  const from = currentBox()
  floatAnim?.cancel()
  placeFloat(to)
  const k = reducedMotion() ? 0 : 1
  floatAnim = floatRef.value!.animate([frame(from), frame(to)], { duration: duration * k, delay: delay * k, easing, fill: 'both' })
  return floatAnim
}

function placeHero() {
  const el = heroRef.value
  if (!el)
    return
  el.style.top = `${centerBox().top - HERO_GAP - (el.offsetHeight - HERO_PAD)}px`
}

/** 大 Logo 只露出搜索框上沿以上的部分：动画期间每帧按框的位置更新遮罩（边缘 18px 羽化） */
let revealRaf = 0
function trackReveal() {
  const hero = heroRef.value
  const box = floatRef.value
  if (hero && box) {
    const reveal = box.getBoundingClientRect().top - hero.getBoundingClientRect().top - 18
    hero.style.setProperty('--reveal', `${Math.max(-18, reveal)}px`)
  }
  revealRaf = requestAnimationFrame(trackReveal)
}
function stopReveal(full: boolean) {
  cancelAnimationFrame(revealRaf)
  if (full)
    heroRef.value?.style.setProperty('--reveal', '9999px')
}

/** 大 Logo 的「滑出 / 缩回」：BewlyTube 从斜杠两侧，YouTube 从图标里 */
function splitHero(out: boolean, duration: number, delay: number, easing: string) {
  const hero = heroRef.value
  if (!hero)
    return
  const to = (hidden: number) => ({ transform: `translateX(${out ? 0 : hidden}px)` })
  hero.querySelectorAll('.bwt-hero-l').forEach(el => animateFromCurrent(el, to(SEARCH_HERO_HIDE.left), duration, delay, easing))
  hero.querySelectorAll('.bwt-hero-r').forEach(el => animateFromCurrent(el, to(SEARCH_HERO_HIDE.right), duration, delay, easing))
  animateFromCurrent(hero.querySelector('.yt-hero__move'), to(YOUTUBE_HERO_HIDE.move), duration, delay, easing)
  animateFromCurrent(hero.querySelector('.yt-hero__slide'), to(YOUTUBE_HERO_HIDE.slide), duration, delay, easing)
}

function topBarMark(): ParentNode | null {
  return (rootRef.value?.getRootNode() as ParentNode | undefined)?.querySelector('.top-bar__logo-mark') ?? null
}

async function openOverlay() {
  if (phase.value === 'opening' || phase.value === 'open' || isNativeHandback())
    return
  phase.value = 'opening'
  isOpen.value = false
  await nextTick()
  placeHero()
  cancelAnimationFrame(revealRaf)
  trackReveal()
  const anim = moveFloat(centerBox(), 520, 0, EASE_OUT)
  splitHero(true, 560, 300, EASE_OUT)
  // 404 页（第五百二十一轮）：顶栏留在遮罩之外照常可用，顶栏 Logo 不收进斜杠
  if (!notFound.value)
    void retractTopBarMark(topBarMark(), true)
  anim.finished.then(() => {
    if (phase.value !== 'opening')
      return
    phase.value = 'open'
    // 播完就取消动画、只留内联样式：fill: both 的动画停在终点会一直盖住内联样式，之后窗口尺寸变化时
    // onResize 改了内联样式画面也不动（第五百零八轮实测：窄窗口下框停在大窗口的中心 (410, 360)、右侧被截）
    placeFloat(centerBox())
    floatAnim?.cancel()
    placeHero()
    stopReveal(true)
    inputRef.value?.focus()
    open()
  }).catch(() => {})
}

function closeOverlay() {
  if (phase.value === 'closed' || phase.value === 'closing' || notFound.value)
    return
  phase.value = 'closing'
  close()
  inputRef.value?.blur()
  cancelAnimationFrame(revealRaf)
  trackReveal()
  // 文字先缩回斜杠，搜索框 200ms 后再上移、把斜杠盖住；顶栏 Logo 同时从斜杠里滑出
  splitHero(false, 240, 0, EASE_IN)
  const anim = moveFloat(slotBox(), 320, 200, EASE_IN)
  void expandTopBarMark(topBarMark(), 200)
  anim.finished.then(() => {
    if (phase.value !== 'closing')
      return
    floatAnim?.cancel()
    placeFloat(null)
    stopReveal(false)
    phase.value = 'closed'
  }).catch(() => {})
}

/** 404 页回车：不往回收，浮层原地淡出，紧接着当前页跳到搜索结果（App.vue onSubmitSearch） */
function leaveOverlayForSubmit() {
  const fade: Keyframe[] = [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.03)' }]
  const k = reducedMotion() ? 0 : 1
  floatRef.value?.animate(fade, { duration: 200 * k, easing: 'ease-out', fill: 'forwards' })
  heroRef.value?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200 * k, easing: 'ease-out', fill: 'forwards' })
}

function onFieldFocus() {
  if (phase.value === 'closed')
    void openOverlay()
  else if (phase.value === 'open')
    open()
}

onKeyStroke('Escape', () => {
  if (phase.value === 'open' || phase.value === 'opening')
    closeOverlay()
})

function onResize() {
  if (phase.value === 'open') {
    placeFloat(centerBox())
    placeHero()
  }
}

/** YouTube 的 404 页：浮层常驻、不能关闭，页面其余内容由 common.scss 的 `html.bwt-not-found` 隐藏 */
function checkNotFound() {
  if (isNativeHandback() || !isNotFoundPage())
    return
  notFound.value = true
  document.documentElement.classList.add('bwt-not-found')
  void openOverlay()
}

/**
 * 大 Logo 的尺寸变了就重新定位（第五百零七轮实测）：404 页在 DOMContentLoaded 时就打开浮层，那时影子根的样式表可能还没就位，
 * 量到的高度不含 120px 留白，大 Logo 偏低、「此页面不存在」被搜索框压住一半；样式到位后尺寸变化，这里补一次定位
 */
const heroResize = new ResizeObserver(() => {
  if (phase.value !== 'closed')
    placeHero()
})

onMounted(() => {
  addEventListener('resize', onResize)
  if (heroRef.value)
    heroResize.observe(heroRef.value)
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', checkNotFound, { once: true })
  else
    checkNotFound()
})
onBeforeUnmount(() => {
  removeEventListener('resize', onResize)
  heroResize.disconnect()
  cancelAnimationFrame(revealRaf)
})

// #endregion

onKeyStroke('/', (e) => {
  const target = e.target as HTMLElement | null
  if (['INPUT', 'TEXTAREA'].includes(target?.tagName || '') || target?.isContentEditable)
    return
  e.preventDefault()
  inputRef.value?.focus()
  inputRef.value?.select()
  void openOverlay()
})

function onKeydown(e: KeyboardEvent) {
  // 输入框在影子 DOM 里，YouTube 在文档上收到按键时看到的目标是宿主元素而不是输入框，
  // 会把 l / k / j / f / m 等当成播放器快捷键、阻止默认输入 —— 播放页上打字会丢字母（第五百零七轮实测，老问题）。
  // 截住冒泡，不让它到达文档（YouTube 的快捷键监听在冒泡阶段）
  e.stopPropagation()
  if (e.isComposing)
    return

  if (e.key === 'ArrowDown') {
    e.preventDefault()
    open()
    activeIndex.value = Math.min(activeIndex.value + 1, items.value.length - 1)
  }
  else if (e.key === 'ArrowUp') {
    e.preventDefault()
    activeIndex.value = Math.max(activeIndex.value - 1, -1)
  }
  else if (e.key === 'Enter') {
    e.preventDefault()
    submit(activeIndex.value >= 0 ? items.value[activeIndex.value] : undefined)
  }
  else if (e.key === 'Escape') {
    // 上面截住了冒泡，全局的 Esc 监听收不到输入框里的 Esc，这里自己关（第五百零八轮实测：输入框聚焦时 Esc 关不掉浮层）；
    // 全局监听只负责输入框没聚焦时
    if (phase.value === 'closed')
      close()
    else
      closeOverlay()
  }
}

function onDocumentClick(e: MouseEvent) {
  if (rootRef.value && !e.composedPath().includes(rootRef.value))
    close()
}

onMounted(() => document.addEventListener('click', onDocumentClick))
onBeforeUnmount(() => document.removeEventListener('click', onDocumentClick))
</script>

<template>
  <div ref="rootRef" class="search-bar" :class="{ 'search-bar--overlay': phase !== 'closed' }">
    <!-- 搜索浮层（第五百零七轮）：遮罩（压暗 + 模糊）与大 Logo。素材来自 src/assets（utils/brand.ts 处理过 id），不是外部输入 -->
    <div
      class="search-overlay__scrim"
      :class="{
        'search-overlay__scrim--shown': phase === 'opening' || phase === 'open',
        'search-overlay__scrim--idle': phase === 'closed',
        'search-overlay__scrim--below-bar': notFound,
        'search-overlay__scrim--no-blur': !settings.searchOverlayBlur,
        'search-overlay__scrim--no-dim': !settings.searchOverlayDim,
      }"
      @click="closeOverlay()"
    />
    <div
      ref="heroRef"
      class="search-overlay__hero"
      :class="{ 'search-overlay__hero--shown': phase !== 'closed', 'search-overlay__hero--no-glow': settings.disableGlow }"
    >
      <template v-if="settings.searchOverlayShowLogo">
        <!-- eslint-disable-next-line vue/no-v-html -->
        <div v-if="!settings.searchHeroYouTube" class="search-overlay__logo" v-html="heroBewlyTube" />
        <!-- eslint-disable-next-line vue/no-v-html -->
        <div v-else class="search-overlay__logo yt-hero" v-html="heroYouTube" />
      </template>
      <p v-if="notFound" class="search-overlay__missing">
        {{ $t('search_bar.not_found') }}
      </p>
    </div>

    <div ref="floatRef" class="search-bar__float">
      <form class="search-bar__field" @submit.prevent="submit()">
        <span class="i-mingcute:search-line search-bar__icon" />
        <input
          ref="inputRef"
          v-model="query"
          class="search-bar__input"
          type="text"
          :placeholder="$t('search_bar.placeholder')"
          spellcheck="false"
          @focus="onFieldFocus"
          @keydown="onKeydown"
        >
        <!-- 语音搜索：原版搜索框有，仓库所有人第七十七轮要求补上。
           浏览器不支持就整个不出现，不要留一个点了没反应的按钮 -->
        <button
          v-if="speechSupported"
          class="search-bar__voice"
          :class="{ 'search-bar__voice--on': isListening }"
          type="button"
          :title="$t('search_bar.voice')"
          @click="toggleVoice"
        >
          <span :class="isListening ? 'i-mingcute:mic-fill' : 'i-mingcute:mic-line'" />
        </button>

        <button
          v-if="query"
          class="search-bar__clear"
          type="button"
          :title="$t('common.clear')"
          @click="query = ''; suggestions = []"
        >
          <span class="i-mingcute:close-line" />
        </button>
      </form>

      <Transition name="dropdown">
        <!-- 鼠标悬停只是临时借用键盘高亮位，离开列表即交还，否则最后经过的一项会一直亮着（第三百六十九轮） -->
        <div
          v-if="isOpen && items.length && phase !== 'opening' && phase !== 'closing'"
          class="search-bar__dropdown"
          @mouseleave="activeIndex = -1"
        >
          <!-- 列表里确实有历史记录时才显示「最近搜索」（第五百零八轮：原来只看有没有历史，列表全是建议时也挂着这个标题） -->
          <div v-if="items.some(item => history.includes(item))" class="search-bar__header">
            <span>{{ $t('search_bar.history_title') }}</span>
            <button class="search-bar__clear-history" @click="onClearHistory">
              {{ $t('search_bar.clear_history') }}
            </button>
          </div>

          <button
            v-for="(item, index) in items" :key="item"
            class="search-bar__item"
            :class="{ 'search-bar__item--active': index === activeIndex }"
            @click="submit(item)"
            @mouseenter="activeIndex = index"
          >
            <span :class="history.includes(item) ? 'i-mingcute:history-line' : 'i-mingcute:search-line'" />
            <span class="search-bar__item-text">{{ item }}</span>
          </button>
        </div>
      </Transition>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.search-bar {
  position: relative;
  flex: 1;
  max-width: 560px;
  /* 浮层打开时搜索框脱离文档流，这里保留它在顶栏里的位置（也是关闭时的落点） */
  height: 38px;
  margin: 0 auto;
}

/* 平时在顶栏里；浮层打开时脱离文档流，位置、尺寸、字号由脚本按动画写入（第五百零七轮） */
.search-bar__float {
  position: relative;
  font-size: 14px;
}

.search-bar--overlay .search-bar__float {
  position: fixed;
  z-index: 3;
}

.search-bar--overlay .search-bar__field {
  height: 100%;
}

/* 浮层里搜索框在视口 42% 高处、高 56，下拉（间隔 8）最多到视口底部留 24px，超出在列表内滚动（第五百零八轮：10 条建议时顶到了窗口底边） */
.search-bar--overlay .search-bar__dropdown {
  max-height: calc(58vh - 88px);
  overflow-y: auto;
  scrollbar-width: thin;
}

/* 列表是纵向弹性布局：限高后子项默认会被压扁（窄窗口实测每行由 36px 压到约 27px），改为不压缩、在列表内滚动 */
.search-bar--overlay .search-bar__dropdown > * {
  flex-shrink: 0;
}

/* ── 搜索浮层：遮罩（压暗 + 模糊）── */
.search-overlay__scrim {
  position: fixed;
  inset: 0;
  z-index: 1;
  background: var(--bwt-search-scrim);
  backdrop-filter: var(--bwt-filter-glass-1);
  opacity: 0;
  pointer-events: none;
  transition: opacity 220ms ease-out 60ms;
}

.search-overlay__scrim--shown {
  opacity: 1;
  pointer-events: auto;
  transition: opacity 240ms ease-out;
}

/* 浮层收起（closed）时遮罩不参与绘制（第五百四十七轮，docs/15 P0-2）：原先 opacity 0 时全屏 backdrop-filter 仍常驻，
   首页滚动 p95 帧耗时实测 191.5 ms；opening 时去掉本类即恢复模糊，再由 opacity 过渡淡入；closing 淡出结束后才回到 closed */
.search-overlay__scrim--idle {
  visibility: hidden;
  backdrop-filter: none;
}

/* 404 页（第五百二十一轮，仓库所有者：404 页要有顶栏）：浮层常驻，遮罩从顶栏下沿开始，顶栏留在遮罩之外照常可用 */
.search-overlay__scrim--below-bar {
  top: var(--bwt-top-bar-height);
}

/* 设置「搜索浮层」可调项（第五百二十五轮）：不模糊 / 不压暗；两项都关时遮罩透明，仍接收点击用来关闭浮层 */
.search-overlay__scrim--no-blur {
  backdrop-filter: none;
}

.search-overlay__scrim--no-dim {
  background: transparent;
}

:global(.no-glass) .search-overlay__scrim {
  backdrop-filter: none;
}

/* ── 大 Logo：一开始就在搜索框上方，只露出搜索框上沿以上的部分（--reveal 由脚本逐帧更新）。
   四周 120px 留给光晕，遮罩按盒子裁、光晕不能碰到边 ── */
.search-overlay__hero {
  position: fixed;
  left: 50%;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 120px;
  transform: translateX(-50%);
  pointer-events: none;
  visibility: hidden;
  -webkit-mask-image: linear-gradient(to bottom, black var(--reveal, 0px), transparent calc(var(--reveal, 0px) + 18px));
  mask-image: linear-gradient(to bottom, black var(--reveal, 0px), transparent calc(var(--reveal, 0px) + 18px));
}

.search-overlay__hero--shown {
  visibility: visible;
}

.search-overlay__logo {
  color: var(--bwt-text-1);
}

.search-overlay__logo :deep(svg) {
  display: block;
  overflow: visible;
}

/* BewlyTube：高 112.5px（utils/brand.ts SEARCH_HERO_HEIGHT）；bewly（连同图标）与 tube 初始藏在斜杠两侧（SEARCH_HERO_HIDE） */
.search-overlay__logo:not(.yt-hero) :deep(svg) {
  width: auto;
  height: 112.5px;
}

.search-overlay__logo :deep(.bwt-hero-l) {
  transform: translateX(240px);
}

.search-overlay__logo :deep(.bwt-hero-r) {
  transform: translateX(-135px);
}

/* 关闭辉光时去掉大 Logo 的光晕（光晕是 SVG 滤镜属性，CSS 的 filter: none 能覆盖） */
.search-overlay__hero--no-glow :deep(.bwt-hero-glow) {
  filter: none;
}

/* YouTube（可选）：高 62px，图标宽 89.9、字标宽 198.4；初始图标右移 99.2 居中、字标左移 198.4 藏在图标后（YOUTUBE_HERO_HIDE）。
   裁剪只裁字标左缘、随图标移动；光晕在裁剪层外面 —— 图标主题色光晕，字标白字白光 */
.yt-hero :deep(.yt-hero__move) {
  display: flex;
  align-items: center;
  transform: translateX(99.2px);
}

.yt-hero :deep(.yt-hero__icon),
.yt-hero :deep(.yt-hero__word),
.yt-hero :deep(.yt-hero__clip),
.yt-hero :deep(.yt-hero__slide) {
  display: block;
}

.yt-hero :deep(svg) {
  width: auto;
  height: 62px;
}

.yt-hero :deep(.yt-box) {
  fill: var(--bwt-theme-color);
}

.yt-hero :deep(.yt-tri) {
  fill: var(--bwt-brand-play);
}

.yt-hero :deep(.yt-hero__icon) {
  filter: drop-shadow(0 0 2px color-mix(in srgb, var(--bwt-theme-color) 20%, transparent))
    drop-shadow(0 0 8px color-mix(in srgb, var(--bwt-theme-color) 60%, transparent))
    drop-shadow(0 0 34px color-mix(in srgb, var(--bwt-theme-color) 80%, transparent));
}

.yt-hero :deep(.yt-hero__word) {
  filter: drop-shadow(0 0 2px color-mix(in srgb, var(--bwt-brand-glow-word) 20%, transparent))
    drop-shadow(0 0 8px color-mix(in srgb, var(--bwt-brand-glow-word) 60%, transparent))
    drop-shadow(0 0 34px color-mix(in srgb, var(--bwt-brand-glow-word) 80%, transparent));
}

.search-overlay__hero--no-glow :deep(.yt-hero__icon),
.search-overlay__hero--no-glow :deep(.yt-hero__word) {
  filter: none;
}

.yt-hero :deep(.yt-hero__clip) {
  clip-path: inset(-200px -200px -200px 0);
}

.yt-hero :deep(.yt-hero__slide) {
  transform: translateX(-198.4px);
}

/* 404 页：大 Logo 下的提示 */
.search-overlay__missing {
  margin: 0;
  color: var(--bwt-text-2);
  font-size: 15px;
  font-weight: 500;
}

.search-bar__field {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 14px;
  /* Capsule at rest, tighter while focused (source repo: `60px`, `focus:$bew-radius`) */
  border-radius: var(--bwt-control-radius);
  /* 与下拉框触发器、下拉面板、通知栏同一块毛玻璃：半透明面板底 + **自己的模糊** + 一圈发丝描边 + 轻投影。
     第三百三十四轮之前没有模糊，只是一片半透明底叠在顶栏上 —— 按仓库所有者的标准
     「半透明却没有高斯模糊」就是液态玻璃残留，看起来和别处不是同一块玻璃。
     顶栏的模糊已挂在 ::before 上（不再是采样边界），这里的模糊能采到真正的背后内容。 */
  background: var(--bwt-elevated);
  backdrop-filter: var(--bwt-filter-glass-1);
  box-shadow: var(--bwt-glass-edge), var(--bwt-shadow-1);
  overflow: hidden;
  transition:
    box-shadow 200ms ease,
    border-radius 200ms ease,
    background 200ms ease;
}

.search-bar__field:hover {
  background: var(--bwt-elevated-hover);
}

/* 聚焦：同一块毛玻璃，描边换成主题色一圈 */
.search-bar__field:focus-within {
  border-radius: var(--bwt-radius);
  background: var(--bwt-elevated);
  box-shadow:
    inset 0 0 0 1px var(--bwt-theme-color),
    0 0 0 2px var(--bwt-theme-color-35),
    var(--bwt-shadow-1);
}

.search-bar__icon {
  flex-shrink: 0;
  font-size: 16px;
  color: var(--bwt-text-3);
}

.search-bar__input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0 6px;
  border: none;
  /* **不要** `border-radius: inherit`。外层在圆形模式下是 999px 胶囊，输入框继承它之后
     整个可视区都落在椭圆弧上，文本插入符被弧线裁成弯的（用户说的"歪歪扭扭的东西"）。
     插入符是直的，就不能让它落在一个弧面里 —— 给一个小圆角，让光标待在中间那段直边上。 */
  border-radius: 6px;
  background: transparent;
  color: var(--bwt-text-1);
  /* 跟随 .search-bar__float 的字号（平时 14px，浮层里 18px，随动画变化） */
  font-size: 1em;
  /* 与文字同色，不再让浏览器自己挑一个可能与环境不搭的颜色 */
  caret-color: var(--bwt-text-1);
  outline: none;
}

.search-bar__input::placeholder {
  color: var(--bwt-text-3);
}

/* Chrome's autofill paints an opaque square box that would break the pill */
.search-bar__input:-webkit-autofill,
.search-bar__input:-webkit-autofill:hover,
.search-bar__input:-webkit-autofill:focus {
  -webkit-text-fill-color: var(--bwt-text-1);
  transition: background-color 100000s ease-in-out 0s;
}

/* 两个按钮共用**材质与形状**（圆形、透明底、hover 填充），但**尺寸分开写** ——
   见下面 `.search-bar__voice` 的说明。 */
.search-bar__clear,
.search-bar__voice {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--bwt-text-3);
  cursor: pointer;
}

.search-bar__clear:hover,
.search-bar__voice:hover {
  background: var(--bwt-fill-2);
}

/* ⚠️ **语音按钮要单独放大**（第八十一轮修）。
   仓库所有人：「语音搜索的可点击框太小了」——
   原来它跟清除按钮共用 22px，那是**给"×"这种次要小动作**定的尺寸；
   麦克风是主操作，22px 的方框点起来很费劲。
   30px 是常用的最小点击目标，图标一并放大到 19px 才配得上。 */
.search-bar__voice {
  width: 30px;
  height: 30px;
  font-size: 19px;
}

/* 清除按钮保持小尺寸 —— 它是次要动作，而且只在有输入时才出现 */
.search-bar__clear {
  width: 22px;
  height: 22px;
  font-size: 16px;
}

/* 正在听：用主题色，并且轻轻呼吸一下 —— 否则用户不知道麦克风开着 */
.search-bar__voice--on {
  color: var(--bwt-theme-color);
  animation: search-bar-listening 1.4s ease-in-out infinite;
}

@keyframes search-bar-listening {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.45;
  }
}

/* 毛玻璃下选框（与 Select.vue 保持完全统一） */
.search-bar__dropdown {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  right: 0;
  z-index: 10000;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px;
  border-radius: 18px !important;
  background: var(--bwt-elevated);
  border: none;
  box-shadow: var(--bwt-glass-edge), var(--bwt-shadow-2);
  backdrop-filter: var(--bwt-filter-glass-1);
  box-sizing: border-box;
}

.search-bar__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 14px 2px;
  font-size: 12px;
  color: var(--bwt-text-3);
}

.search-bar__clear-history {
  border: none;
  background: transparent;
  color: var(--bwt-theme-color);
  font-size: 12px;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: 9999px;
  transition: background 150ms ease;

  &:hover {
    background: var(--bwt-fill-2);
  }
}

/* 下拉建议项：统一全圆角药丸胶囊 */
.search-bar__item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 36px;
  padding: 0 14px;
  border: none;
  border-radius: 9999px !important;
  background: transparent;
  color: var(--bwt-text-1);
  font-size: 13.5px;
  text-align: left;
  cursor: pointer;
  box-sizing: border-box;
  transition:
    background-color 180ms ease,
    box-shadow 180ms ease,
    color 180ms ease,
    transform 180ms ease;

  /* 与下拉框选项同一组 --bwt-option-* 令牌：浅色白色玻璃高光，深色 fill-2（第三百六十八 / 三百六十九轮） */
  &:hover,
  &--active {
    background: var(--bwt-option-hover-fill);
    box-shadow: var(--bwt-option-hover-shadow);
  }
}

.search-bar__item-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 经典雾化高斯模糊进场与离场动画 */
.dropdown-enter-active,
.dropdown-leave-active {
  transition:
    opacity 240ms ease,
    transform 240ms cubic-bezier(0.25, 1, 0.5, 1),
    filter 240ms ease;
  transform-origin: top center;
}

.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: scale(0.96) translateY(-8px);
  filter: blur(4px);
}
</style>
