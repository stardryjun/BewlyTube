<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { settings } from '~/logic'

import SettingsItem from '../SettingsItem.vue'

const { t } = useI18n()

/** 首页每行视频数（第五百二十五轮） */
const HOME_GRID_COLUMNS = computed(() => [
  { value: 'auto' as const, label: t('settings.pages.home_columns_auto') },
  ...(['3', '4', '5', '6'] as const).map(n => ({ value: n, label: t('settings.pages.home_columns_n', { n }) })),
])
</script>

<template>
  <div>
    <SettingsItemGroup :title="$t('settings.pages.group_pages')">
      <SettingsItem
        :title="$t('settings.pages.use_original_home_title')"
        :desc="$t('settings.pages.use_original_home_desc')"
      >
        <Radio v-model="settings.useOriginalYouTubePage" />
      </SettingsItem>

      <SettingsItem
        :title="$t('settings.pages.home_columns_title')"
        :desc="$t('settings.pages.home_columns_desc')"
      >
        <Select v-model="settings.homeGridColumns" :options="HOME_GRID_COLUMNS" />
      </SettingsItem>
    </SettingsItemGroup>
  </div>
</template>
