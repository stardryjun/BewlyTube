<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { defaultSettings, settings } from '~/logic'
import { downloadSettingsExport, parseSettingsImport, pickSettingsFile } from '~/logic/settingsBackup'

import { version } from '../../../../package.json'
import SettingsItem from '../SettingsItem.vue'

const { t } = useI18n()

/** Language names stay in their own language, whichever UI locale is active. */
const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'cmn-CN', label: '简体中文' },
]

/** 导入设置（第五百二十七轮）：选文件 → 校验 → 合并进当前设置；结果显示在该项下方 */
const importStatus = ref<{ ok: boolean, text: string } | null>(null)

async function importSettings() {
  const text = await pickSettingsFile()
  if (text === null)
    return
  const result = parseSettingsImport(text, defaultSettings)
  if (!result.ok) {
    importStatus.value = { ok: false, text: t(`settings.general.import_failed_${result.reason}`) }
    return
  }
  settings.value = { ...settings.value, ...result.settings }
  importStatus.value = {
    ok: true,
    text: result.skipped
      ? t('settings.general.import_done_skipped', { applied: result.applied, skipped: result.skipped })
      : t('settings.general.import_done', { applied: result.applied }),
  }
}

const LINK_MODES = computed(() => [
  { value: 'newTab' as const, label: t('settings.general.link_mode_new_tab') },
  { value: 'currentTab' as const, label: t('settings.general.link_mode_current_tab') },
])
</script>

<template>
  <div>
    <SettingsItemGroup :title="$t('settings.general.group_language')">
      <SettingsItem :title="$t('settings.general.language_title')" :desc="$t('settings.general.language_desc')">
        <Select v-model="settings.language" :options="LANGUAGES" />
      </SettingsItem>
    </SettingsItemGroup>

    <SettingsItemGroup :title="$t('settings.general.group_links')">
      <SettingsItem :title="$t('settings.general.open_search_results_in')">
        <Select v-model="settings.searchResultsOpenMode" :options="LINK_MODES" />
      </SettingsItem>
    </SettingsItemGroup>

    <SettingsItemGroup :title="$t('settings.general.group_search')">
      <SettingsItem :title="$t('settings.general.search_history_title')" :desc="$t('settings.general.search_history_desc')">
        <Radio v-model="settings.turnOnSearchHistory" />
      </SettingsItem>
    </SettingsItemGroup>

    <!-- 第五百二十六轮导出设置（不含搜索历史），第五百二十七轮加导入 -->
    <SettingsItemGroup :title="$t('settings.general.group_backup')">
      <SettingsItem :title="$t('settings.general.export_settings_title')" :desc="$t('settings.general.export_settings_desc')">
        <button class="backup-btn bwt-pill" @click="downloadSettingsExport(settings, defaultSettings, version)">
          <span class="i-mingcute:download-2-line" />
          <span>{{ $t('settings.general.export_settings_button') }}</span>
        </button>
      </SettingsItem>
      <SettingsItem :title="$t('settings.general.import_settings_title')" :desc="$t('settings.general.import_settings_desc')">
        <button class="backup-btn bwt-pill" @click="importSettings">
          <span class="i-mingcute:upload-2-line" />
          <span>{{ $t('settings.general.import_settings_button') }}</span>
        </button>
        <template v-if="importStatus" #bottom>
          <p class="import-status" :class="{ 'import-status--error': !importStatus.ok }">
            {{ importStatus.text }}
          </p>
        </template>
      </SettingsItem>
    </SettingsItemGroup>
  </div>
</template>

<style scoped>
.backup-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 14px;
  color: var(--bwt-text-1);
  font-size: 14px;
  white-space: nowrap;
}

.backup-btn:hover {
  background: var(--bwt-fill-2);
}
.import-status {
  margin: 8px 0 0;
  color: var(--bwt-success-color);
  font-size: 13px;
}

.import-status--error {
  color: var(--bwt-error-color);
}
</style>
