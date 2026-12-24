<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import Select from '~/components/Select.vue'

const { locale } = useI18n()
const isZh = computed(() => locale.value?.startsWith('zh') || locale.value === 'cmn-CN')

// 1. 分类（取代原生的横向长胶囊栏，默认全部）
const category = ref<string>('all')

// 2. 排序
const order = ref<string>('relevance')

// 3. 类型
const type = ref<string>('all')

// 4. 上传时间
const uploadDate = ref<string>('any')

// 5. 时长
const duration = ref<string>('any')

// 6. 特性
const feature = ref<string>('all')

// 选项定义
const CATEGORY_OPTIONS = computed(() => [
  { value: 'all', label: isZh.value ? '全部' : 'All' },
  { value: 'shorts', label: 'Shorts' },
  { value: 'unwatched', label: isZh.value ? '未观看' : 'Unwatched' },
  { value: 'watched', label: isZh.value ? '已观看' : 'Watched' },
  { value: 'video', label: isZh.value ? '视频' : 'Videos' },
  { value: 'recent', label: isZh.value ? '最新上传' : 'Recently uploaded' },
  { value: 'live', label: isZh.value ? '直播' : 'Live' },
])

const ORDER_OPTIONS = computed(() => [
  { value: 'relevance', label: isZh.value ? '相关性' : 'Relevance' },
  { value: 'viewCount', label: isZh.value ? '观看次数' : 'View count' },
  { value: 'date', label: isZh.value ? '上传日期' : 'Upload date' },
  { value: 'rating', label: isZh.value ? '评分' : 'Rating' },
])

const TYPE_OPTIONS = computed(() => [
  { value: 'all', label: isZh.value ? '全部类型' : 'All types' },
  { value: 'video', label: isZh.value ? '视频' : 'Videos' },
  { value: 'shorts', label: 'Shorts' },
  { value: 'channel', label: isZh.value ? '频道' : 'Channels' },
  { value: 'playlist', label: isZh.value ? '播放列表' : 'Playlists' },
  { value: 'movie', label: isZh.value ? '电影' : 'Movies' },
])

const UPLOAD_DATE_OPTIONS = computed(() => [
  { value: 'any', label: isZh.value ? '不限时间' : 'Any time' },
  { value: 'hour', label: isZh.value ? '过去 1 小时' : 'Last hour' },
  { value: 'today', label: isZh.value ? '今天' : 'Today' },
  { value: 'week', label: isZh.value ? '本周' : 'This week' },
  { value: 'month', label: isZh.value ? '本月' : 'This month' },
  { value: 'year', label: isZh.value ? '今年' : 'This year' },
])

const DURATION_OPTIONS = computed(() => [
  { value: 'any', label: isZh.value ? '不限时长' : 'Any duration' },
  { value: 'short', label: isZh.value ? '3 分钟以内' : 'Under 3 min' },
  { value: 'medium', label: isZh.value ? '3–20 分钟' : '3–20 min' },
  { value: 'long', label: isZh.value ? '20 分钟以上' : 'Over 20 min' },
])

const FEATURE_OPTIONS = computed(() => [
  { value: 'all', label: isZh.value ? '全部特性' : 'All features' },
  { value: 'live', label: isZh.value ? '直播' : 'Live' },
  { value: '4k', label: '4K' },
  { value: 'hd', label: 'HD' },
  { value: 'subtitles', label: isZh.value ? '字幕' : 'Subtitles' },
  { value: 'cc', label: isZh.value ? '知识共享' : 'Creative Commons' },
  { value: '360', label: '360°' },
  { value: '3d', label: '3D' },
  { value: 'hdr', label: 'HDR' },
])

// 官方搜索 sp 参数映射
const SP_MAP: Record<string, string> = {
  // 排序
  'order:viewCount': 'CAMSAA%3D%3D',
  'order:date': 'CAI%3D',
  'order:rating': 'CAE%3D',
  // 类型
  'type:video': 'EgIQAQ%3D%3D',
  'type:shorts': 'EgIQCQ%3D%3D',
  'type:channel': 'EgIQAg%3D%3D',
  'type:playlist': 'EgIQAw%3D%3D',
  'type:movie': 'EgIQBA%3D%3D',
  // 时间
  'uploadDate:hour': 'EgIIAQ%3D%3D',
  'uploadDate:today': 'EgIIAg%3D%3D',
  'uploadDate:week': 'EgIIAw%3D%3D',
  'uploadDate:month': 'EgIIBA%3D%3D',
  'uploadDate:year': 'EgIIBQ%3D%3D',
  // 时长
  'duration:short': 'EgIYBA%3D%3D',
  'duration:medium': 'EgIYBQ%3D%3D',
  'duration:long': 'EgIYAg%3D%3D',
  // 特性
  'feature:live': 'EgJAAQ%3D%3D',
  'feature:4k': 'EgJwAQ%3D%3D',
  'feature:hd': 'EgIgAQ%3D%3D',
  'feature:subtitles': 'EgIoAQ%3D%3D',
  'feature:cc': 'EgIwAQ%3D%3D',
  'feature:360': 'EgJ4AQ%3D%3D',
  'feature:vr180': 'EgPQAQE%3D',
  'feature:3d': 'EgI4AQ%3D%3D',
  'feature:hdr': 'EgPIAQE%3D',
}

let isInternalChange = false

/**
 * 尝试通过点击原生胶囊栏无刷新触发分类筛选
 */
function tryClickNativeChip(text: string): boolean {
  const chips = Array.from(document.querySelectorAll<HTMLElement>(
    'ytd-search ytd-feed-filter-chip-bar-renderer yt-chip-cloud-chip-renderer, ytd-search iron-selector#chips yt-chip-cloud-chip-renderer',
  ))
  const match = chips.find(c => c.textContent?.trim().includes(text))
  if (match) {
    match.click()
    return true
  }
  return false
}

/**
 * 同步原生胶囊栏当前选中状态到 category
 */
function syncCategoryFromNativeChips() {
  const selectedChip = document.querySelector<HTMLElement>(
    'ytd-search ytd-feed-filter-chip-bar-renderer yt-chip-cloud-chip-renderer[selected], ytd-search iron-selector#chips yt-chip-cloud-chip-renderer.iron-selected',
  )
  if (selectedChip) {
    const text = selectedChip.textContent?.trim() || ''
    if (text.includes('Shorts'))
      category.value = 'shorts'
    else if (text.includes('未观看') || text.includes('Unwatched'))
      category.value = 'unwatched'
    else if (text.includes('已观看') || text.includes('Watched'))
      category.value = 'watched'
    else if (text.includes('视频') || text.includes('Videos'))
      category.value = 'video'
    else if (text.includes('最近上传') || text.includes('Recently'))
      category.value = 'recent'
    else if (text.includes('直播') || text.includes('Live'))
      category.value = 'live'
    else
      category.value = 'all'
  }
}

function parseCurrentSp() {
  isInternalChange = true
  try {
    const url = new URL(location.href)
    const sp = url.searchParams.get('sp')

    syncCategoryFromNativeChips()

    if (!sp) {
      order.value = 'relevance'
      type.value = 'all'
      uploadDate.value = 'any'
      duration.value = 'any'
      feature.value = 'all'
      return
    }

    // 逆向解析 sp
    for (const [key, val] of Object.entries(SP_MAP)) {
      if (sp === decodeURIComponent(val) || sp === val) {
        const [dim, item] = key.split(':')
        if (dim === 'order')
          order.value = item
        else if (dim === 'type')
          type.value = item
        else if (dim === 'uploadDate')
          uploadDate.value = item
        else if (dim === 'duration')
          duration.value = item
        else if (dim === 'feature')
          feature.value = item
        return
      }
    }
  }
  finally {
    setTimeout(() => {
      isInternalChange = false
    }, 50)
  }
}

function applySpFilter(dim: string, val: string, defaultVal: string) {
  if (isInternalChange)
    return

  const url = new URL(location.href)
  if (!url.pathname.startsWith('/results'))
    return

  if (val === defaultVal) {
    url.searchParams.delete('sp')
  }
  else {
    const key = `${dim}:${val}`
    const targetSp = SP_MAP[key]
    if (targetSp)
      url.searchParams.set('sp', decodeURIComponent(targetSp))
    else
      url.searchParams.delete('sp')
  }

  location.href = url.toString()
}

// 分类变更：优先原生无刷新点击，fallback 到 URL 过滤
watch(category, (val) => {
  if (isInternalChange)
    return

  const labelMap: Record<string, string> = {
    all: '全部',
    shorts: 'Shorts',
    unwatched: '未观看',
    watched: '已观看',
    video: '视频',
    recent: '最近上传',
    live: '直播',
  }
  const targetLabel = labelMap[val] || '全部'
  const success = tryClickNativeChip(targetLabel)
  if (!success) {
    if (val === 'shorts')
      applySpFilter('type', 'shorts', 'all')
    else if (val === 'video')
      applySpFilter('type', 'video', 'all')
    else if (val === 'live')
      applySpFilter('feature', 'live', 'all')
    else if (val === 'recent')
      applySpFilter('order', 'date', 'relevance')
    else
      applySpFilter('type', 'all', 'all')
  }
})

watch(order, val => applySpFilter('order', val, 'relevance'))
watch(type, val => applySpFilter('type', val, 'all'))
watch(uploadDate, val => applySpFilter('uploadDate', val, 'any'))
watch(duration, val => applySpFilter('duration', val, 'any'))
watch(feature, val => applySpFilter('feature', val, 'all'))

let nativeObserver: MutationObserver | null = null

onMounted(() => {
  parseCurrentSp()
  window.addEventListener('yt-navigate-finish', parseCurrentSp)
  window.addEventListener('popstate', parseCurrentSp)

  // 观察原生胶囊栏的选中态变化以实时同步
  const nativeChipsContainer = document.querySelector('ytd-search ytd-feed-filter-chip-bar-renderer, ytd-search iron-selector#chips')
  if (nativeChipsContainer) {
    nativeObserver = new MutationObserver(() => {
      syncCategoryFromNativeChips()
    })
    nativeObserver.observe(nativeChipsContainer, { subtree: true, attributes: true, attributeFilter: ['selected', 'class'] })
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('yt-navigate-finish', parseCurrentSp)
  window.removeEventListener('popstate', parseCurrentSp)
  nativeObserver?.disconnect()
})
</script>

<template>
  <div class="search-filters">
    <div class="search-filters__bar">
      <!-- 1. 分类胶囊下拉框（用户核心要求：默认全部，下拉选择 shorts 之类） -->
      <Select
        v-model="category"
        :options="CATEGORY_OPTIONS"
        :highlight="category !== 'all'"
        :prefix="isZh ? '分类: ' : 'Category: '"
        compact
      />

      <!-- 2. 排序依据 -->
      <Select
        v-model="order"
        :options="ORDER_OPTIONS"
        :highlight="order !== 'relevance'"
        :prefix="isZh ? '排序: ' : 'Sort: '"
        compact
      />

      <!-- 3. 内容类型 -->
      <Select
        v-model="type"
        :options="TYPE_OPTIONS"
        :highlight="type !== 'all'"
        :prefix="isZh ? '类型: ' : 'Type: '"
        compact
      />

      <!-- 4. 上传时间 -->
      <Select
        v-model="uploadDate"
        :options="UPLOAD_DATE_OPTIONS"
        :highlight="uploadDate !== 'any'"
        :prefix="isZh ? '时间: ' : 'Upload: '"
        compact
      />

      <!-- 5. 视频时长 -->
      <Select
        v-model="duration"
        :options="DURATION_OPTIONS"
        :highlight="duration !== 'any'"
        :prefix="isZh ? '时长: ' : 'Duration: '"
        compact
      />

      <!-- 6. 特性功能 -->
      <Select
        v-model="feature"
        :options="FEATURE_OPTIONS"
        :highlight="feature !== 'all'"
        :prefix="isZh ? '特性: ' : 'Features: '"
        compact
      />
    </div>
  </div>
</template>

<style lang="scss" scoped>
.search-filters {
  display: flex;
  align-items: center;
  user-select: none;
  overflow: visible;
  padding: 6px 0;
}

.search-filters__bar {
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: nowrap !important;
  align-items: center;
  gap: 10px;
  width: max-content;
  flex-shrink: 0;
  overflow: visible;
}
</style>
