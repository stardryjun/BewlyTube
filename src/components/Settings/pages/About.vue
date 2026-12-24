<script setup lang="ts">
import { brandLogoSvg } from '~/utils/brand'

import { homepage, version } from '../../../../package.json'

// 品牌组合标志（图标 + 字标，第五百轮），字标文字随 --bwt-logo-color
const logoSvg = brandLogoSvg()

const CREDIT_GROUPS = [
  [
    { name: 'BewlyBewly! Ave Mujica', url: 'https://github.com/VentusUta/BewlyBewly-AveMujica' },
    { name: 'BewlyBewly', url: 'https://github.com/BewlyBewly/BewlyBewly' },
  ],
  [
    { name: 'MingCute Icon', url: 'https://github.com/Richard9394/MingCute' },
    { name: 'vitesse-webext', url: 'https://github.com/antfu/vitesse-webext' },
  ],
  [
    { name: 'LXGW WenKai', url: 'https://github.com/lxgw/LxgwWenKai' },
    { name: 'Geist', url: 'https://github.com/vercel/geist-font' },
    { name: 'Newsreader', url: 'https://github.com/productiontype/Newsreader' },
  ],
] as const
</script>

<template>
  <div class="about">
    <!-- 素材来自 src/assets/brand（utils/brand.ts 处理过 id），不是外部输入 -->
    <!-- eslint-disable-next-line vue/no-v-html -->
    <h3 class="about__name" :aria-label="$t('app.name')" v-html="logoSvg" />
    <p class="about__version">
      {{ $t('settings.about.version', { version }) }}
    </p>

    <i18n-t keypath="settings.about.desc" tag="p" class="about__text">
      <template #link>
        <a href="https://github.com/VentusUta/BewlyBewly-AveMujica" target="_blank" rel="noreferrer">{{ $t('settings.about.desc_link') }}</a>
      </template>
    </i18n-t>

    <p class="about__text">
      <a :href="homepage" target="_blank" rel="noreferrer">{{ $t('settings.about.repository') }}</a>
      · <a :href="`${homepage}/issues`" target="_blank" rel="noreferrer">{{ $t('settings.about.issues') }}</a>
      · <a :href="`${homepage}/blob/HEAD/PRIVACY.md`" target="_blank" rel="noreferrer">{{ $t('settings.about.policy') }}</a>
    </p>

    <section class="about__credits">
      <h4 class="about__credits-title">
        {{ $t('settings.about.credits_title') }}
      </h4>
      <div class="about__credits-groups">
        <div v-for="(group, index) in CREDIT_GROUPS" :key="index" class="about__credits-row">
          <a
            v-for="item in group"
            :key="item.name"
            class="about__credit-link"
            :href="item.url"
            target="_blank"
            rel="noreferrer"
          >
            <span>{{ item.name }}</span>
            <span class="i-mingcute:arrow-right-up-line about__credit-arrow" />
          </a>
        </div>
      </div>
    </section>

    <p class="about__text about__text--muted">
      {{ $t('settings.about.disclaimer') }}
    </p>

    <p class="about__text about__text--muted">
      {{ $t('settings.about.privacy') }}
    </p>
  </div>
</template>

<style scoped>
.about {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 32px 16px;
  text-align: center;
  color: var(--bwt-text-2);
}

.about__name {
  height: 48px;
  margin: 0 0 4px;
  color: var(--bwt-logo-color);
}

.about__name :deep(svg) {
  display: block;
  width: auto;
  height: 100%;
}

.about__version {
  margin: 0;
  font-size: 13px;
  color: var(--bwt-text-3);
}

.about__text {
  max-width: 480px;
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 1.7;
}

.about__text--muted {
  color: var(--bwt-text-3);
  font-size: 13px;
}

.about__text a {
  color: var(--bwt-theme-color);
}

.about__credits {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  max-width: 500px;
  margin: 20px 0 12px;
}

.about__credits-title {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  color: var(--bwt-text-3);
}

.about__credits-groups {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.about__credits-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px 18px;
}

.about__credit-link {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 14px;
  color: var(--bwt-text-2);
  text-decoration: none;
  transition: color 150ms ease;
}

.about__credit-link:hover {
  color: var(--bwt-theme-color);
}

.about__credit-arrow {
  font-size: 13px;
  color: var(--bwt-text-3);
  transition: color 150ms ease;
}

.about__credit-link:hover .about__credit-arrow {
  color: var(--bwt-theme-color);
}
</style>
