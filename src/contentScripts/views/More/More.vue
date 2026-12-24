<script setup lang="ts">
import { AppPage } from '~/enums/appEnums'
import { settings } from '~/logic'
import { visibleMorePanelItems } from '~/logic/dock'

/**
 * 「更多」—— **一个 Dock 格子装三样东西**（仓库所有者第四十九轮）。
 *
 * 摆法是他定的：
 *  · **下载内容**排在第一位，但**默认关闭**（它是一条 `inMorePanel` 条目，
 *    显隐在设置 → 桌面与 Dock 里开）；
 *  · **举报记录** —— 它就是一个公开页面，接个外链就行，不需要任何 API；
 *  · **更多 YouTube 产品与功能** —— 同理，纯外链。
 *
 * 「在 dock 上最多占一个格子」这句是原话：所以它们是这一页里的条目，
 * 不是三个 Dock 按钮。
 */

/** 下载内容那条归 `dockItemsConfig` 管，默认不可见 —— 见 logic/dock.ts */
const showDownloads = computed(() =>
  visibleMorePanelItems(settings.value.dockItemsConfig).some(i => i.page === AppPage.Downloads),
)

const REPORT_HISTORY_URL = 'https://www.youtube.com/report_history'
const DOWNLOADS_URL = 'https://www.youtube.com/feed/downloads'

/**
 * YouTube 自己的「更多产品」菜单里那几个。
 *
 * ⚠️ 全部是**外链**，点开就是 YouTube 的页面 —— 我们没有、也不该有它们的替代实现。
 * 挑的是 YouTube 自己会列的那些，加上一个帮助中心（原版菜单里也有）。
 */
const PRODUCTS = [
  { key: 'premium', icon: 'i-mingcute:vip-2-line', url: 'https://www.youtube.com/premium' },
  { key: 'music', icon: 'i-mingcute:music-2-line', url: 'https://music.youtube.com/' },
  { key: 'kids', icon: 'i-mingcute:emoji-2-line', url: 'https://www.youtubekids.com/' },
  { key: 'tv', icon: 'i-mingcute:tv-2-line', url: 'https://tv.youtube.com/' },
  { key: 'studio', icon: 'i-mingcute:video-line', url: 'https://studio.youtube.com/' },
  { key: 'help', icon: 'i-mingcute:question-line', url: 'https://support.google.com/youtube' },
] as const
</script>

<template>
  <div class="more bwt-page">
    <h1 class="more__title">
      {{ $t('more.title') }}
    </h1>

    <!-- 顺序：**「更多 YouTube 产品与功能」在前，其余整栏在后**
         （仓库所有者第五十一轮：「把整个分栏给放到更多 premium 分栏的下面」）。
         上一轮我把这句话读成了"把举报记录那一条塞进产品列表里"，是错的 ——
         要挪的是**整栏**。 -->
    <h2 class="more__subtitle">
      {{ $t('more.products_title') }}
    </h2>

    <ul class="more__list more__grid more__grid--wide">
      <li v-for="p in PRODUCTS" :key="p.key">
        <a class="more__row bwt-row" :href="p.url" target="_blank" rel="noreferrer">
          <span class="more__icon" :class="p.icon" />
          <span class="more__text">
            <span class="more__name">{{ $t(`more.product_${p.key}`) }}</span>
            <span class="more__desc">{{ $t(`more.product_${p.key}_desc`) }}</span>
          </span>
          <span class="i-mingcute:arrow-right-up-line more__out" />
        </a>
      </li>
    </ul>

    <ul class="more__list more__grid">
      <li v-if="showDownloads">
        <a class="more__row bwt-row" :href="DOWNLOADS_URL" target="_blank" rel="noreferrer">
          <span class="i-mingcute:download-2-line more__icon" />
          <span class="more__text">
            <span class="more__name">{{ $t('app.dock_downloads') }}</span>
            <span class="more__desc">{{ $t('more.downloads_desc') }}</span>
          </span>
          <span class="i-mingcute:arrow-right-up-line more__out" />
        </a>
      </li>

      <li>
        <a class="more__row bwt-row" :href="REPORT_HISTORY_URL" target="_blank" rel="noreferrer">
          <span class="i-mingcute:flag-2-line more__icon" />
          <span class="more__text">
            <span class="more__name">{{ $t('more.report_history') }}</span>
            <span class="more__desc">{{ $t('more.report_history_desc') }}</span>
          </span>
          <span class="i-mingcute:arrow-right-up-line more__out" />
        </a>
      </li>
    </ul>
  </div>
</template>

<style scoped>
/* ⚠️ 这里**不能再写 max-width** —— 之前是 `max-width: 720px` 且没有 `margin: auto`，
   整页就贴着 Dock 缩成一条窄栏，右边全空（仓库所有者：「旁边那么多空位非要挤成这样吗」）。
   外壳交给 `.bwt-page`，内容用栅格把宽度铺开。 */
.more {
  box-sizing: border-box;
  padding-left: max(24px, calc(var(--bwt-dock-width, 68px) + 24px));
}

.more__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 8px;
}

.more__grid--wide {
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
}

.more__title {
  margin: 0 0 16px;
  font-size: 22px;
  font-weight: 600;
  color: var(--bwt-text-1);
}

.more__subtitle {
  margin: 0 0 12px;
  color: var(--bwt-text-2);
  font-size: 14px;
  font-weight: 600;
}

.more__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

/* 两栏之间的间隔。**不用 `margin-top` 写在标题上** ——
   第一栏现在排在页面最前面，标题带外边距会顶出一块空白 */
.more__list + .more__list {
  margin-top: 28px;
}

/* 几何留在这里，材质与悬停/按压反馈来自 `.bwt-row`（styles/nav.scss） */
.more__row {
  width: 100%;
}

.more__icon {
  flex-shrink: 0;
  font-size: 22px;
  color: var(--bwt-text-2);
}

.more__text {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.more__name {
  font-size: 14px;
}

.more__desc {
  margin-top: 2px;
  color: var(--bwt-text-3);
  font-size: 12.5px;
}

.more__badge {
  flex-shrink: 0;
  padding: 2px 7px;
  border-radius: var(--bwt-radius-half);
  color: var(--bwt-text-3);
  background: var(--bwt-fill-2);
  font-size: 11px;
}

.more__out {
  flex-shrink: 0;
  color: var(--bwt-text-4);
  font-size: 16px;
}
</style>
