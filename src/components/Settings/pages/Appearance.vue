<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { useStorageLocal } from '~/composables/useStorageLocal'
import { activeCustomFontStack, customFontSource } from '~/contentScripts/customFont'
import { settings, THEME_COLOR_PRESETS } from '~/logic'
import {
  buildCustomFontStack,
  CUSTOM_FONT_PRESETS,
  FONT_SIZE_SCALE_MAX,
  FONT_SIZE_SCALE_MIN,
} from '~/logic/customFont'
import { isWallpaperUrl, readWallpaperFile, WALLPAPER_LOCAL_KEY } from '~/logic/wallpaper'

import SettingsItem from '../SettingsItem.vue'

const { t } = useI18n()

// #region 背景：主题色渐变与壁纸（第五百二十九轮，docs/02 §6 第 44 条）
const WALLPAPER_MODES = computed(() => [
  { value: 'none' as const, label: t('settings.appearance.wallpaper_mode_none') },
  { value: 'url' as const, label: t('settings.appearance.wallpaper_mode_url') },
  { value: 'local' as const, label: t('settings.appearance.wallpaper_mode_local') },
])

// #region 字体（第五百三十五～五百三十六轮）
const FONT_MODES = computed(() => [
  { value: 'default' as const, label: t('settings.appearance.customize_font_opt_default') },
  { value: 'preset' as const, label: t('settings.appearance.customize_font_opt_preset') },
  { value: 'custom' as const, label: t('settings.appearance.customize_font_opt_custom') },
])

const FONT_WEIGHTS = computed(() => [
  { value: 'default' as const, label: t('settings.appearance.font_weight_default') },
  { value: '300' as const, label: t('settings.appearance.font_weight_300') },
  { value: '400' as const, label: t('settings.appearance.font_weight_400') },
  { value: '500' as const, label: t('settings.appearance.font_weight_500') },
  { value: '600' as const, label: t('settings.appearance.font_weight_600') },
  { value: '700' as const, label: t('settings.appearance.font_weight_700') },
])

const previewFontStyle = computed(() => {
  const family = settings.value.customizeFont === 'preset'
    ? activeCustomFontStack.value
    : buildCustomFontStack(settings.value.fontFamily)
  return {
    fontFamily: family || undefined,
    fontWeight: settings.value.fontWeight === 'default' ? undefined : settings.value.fontWeight,
    fontSize: `${(16 * settings.value.fontSizeScale / 100).toFixed(2)}px`,
  }
})

const fontSourceBadge = computed(() => {
  if (settings.value.customizeFont !== 'preset')
    return ''
  if (customFontSource.value === 'local')
    return t('settings.appearance.font_source_local')
  if (customFontSource.value === 'cdn')
    return t('settings.appearance.font_source_cdn')
  return ''
})
// #endregion

/** 本地壁纸存在单独的存储键里（logic/wallpaper.ts），与页面里 App.vue 读的是同一个键 */
const localWallpaper = useStorageLocal<string>(WALLPAPER_LOCAL_KEY, '', { writeDefaults: false })
const wallpaperFileInput = ref<HTMLInputElement>()
const wallpaperError = ref('')
const wallpaperUrlInvalid = computed(() => settings.value.wallpaperUrl.trim() !== '' && !isWallpaperUrl(settings.value.wallpaperUrl))

async function onWallpaperFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file)
    return
  const result = await readWallpaperFile(file)
  if (!result.ok) {
    wallpaperError.value = t(`settings.appearance.wallpaper_error_${result.reason}`)
    return
  }
  wallpaperError.value = ''
  localWallpaper.value = result.dataUrl
}
// #endregion

const CORNER_STYLES = computed(() => [
  { value: 'round' as const, label: t('settings.appearance.corner_round') },
  { value: 'rounded' as const, label: t('settings.appearance.corner_rounded') },
  { value: 'square' as const, label: t('settings.appearance.corner_square') },
])

const THEMES = computed(() => [
  { value: 'light' as const, label: t('settings.appearance.theme_light'), icon: 'i-mingcute:sun-line' },
  { value: 'dark' as const, label: t('settings.appearance.theme_dark'), icon: 'i-mingcute:moon-line' },
  { value: 'auto' as const, label: t('settings.appearance.theme_auto'), icon: 'i-mingcute:computer-line' },
])

/**
 * Preset names live on the data layer (`THEME_COLOR_PRESETS`) and stay there; the label is
 * derived from the name so the two cannot drift apart.
 */
function presetLabel(name: string) {
  return t(`settings.appearance.preset_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`)
}

function isPresetActive(value: string) {
  return settings.value.themeColor.toLowerCase() === value.toLowerCase()
}

/**
 * 辉光用**色块自己的颜色**，所以得从色值现算 —— 不能在 CSS 里写死主题色，
 * 否则八个彩色圆点全都是同一个色在发光，看着像只有选中那个是活的。
 */
function presetGlow(value: string) {
  return {
    '--preset-glow': value,
  }
}
</script>

<template>
  <div>
    <SettingsItemGroup :title="$t('settings.appearance.group_theme')">
      <SettingsItem :title="$t('settings.appearance.theme_title')" :desc="$t('settings.appearance.theme_desc')">
        <div class="theme-switch">
          <button
            v-for="theme in THEMES" :key="theme.value"
            class="theme-switch__item"
            :class="{ 'theme-switch__item--active': settings.theme === theme.value }"
            @click="settings.theme = theme.value"
          >
            <span :class="theme.icon" />
            <span>{{ theme.label }}</span>
          </button>
        </div>
      </SettingsItem>

      <SettingsItem
        :title="$t('settings.appearance.theme_color_title')"
        :desc="$t('settings.appearance.theme_color_desc')"
      >
        <div class="presets">
          <button
            v-for="preset in THEME_COLOR_PRESETS" :key="preset.value"
            class="presets__item"
            :class="{ 'presets__item--active': isPresetActive(preset.value) }"
            :title="presetLabel(preset.name)"
            :style="{ background: preset.value, ...presetGlow(preset.value) }"
            @click="settings.themeColor = preset.value"
          >
            <span v-if="isPresetActive(preset.value)" class="i-mingcute:check-line presets__check" />
          </button>

          <!-- Custom colour, sized like the presets so it does not shout -->
          <label
            class="presets__item presets__item--custom"
            :class="{ 'presets__item--active': !isPresetActive(settings.themeColor) }"
            :title="$t('settings.appearance.custom_color', { color: settings.themeColor })"
            :style="{ '--custom-color': settings.themeColor, ...presetGlow(settings.themeColor) }"
          >
            <input v-model="settings.themeColor" class="presets__input" type="color">
            <span class="i-mingcute:palette-line presets__custom-icon" />
          </label>
        </div>
      </SettingsItem>

      <SettingsItem
        :title="$t('settings.appearance.corner_title')"
        :desc="$t('settings.appearance.corner_desc')"
      >
        <div class="theme-switch">
          <button
            v-for="style in CORNER_STYLES" :key="style.value"
            class="theme-switch__item"
            :class="{ 'theme-switch__item--active': settings.cornerStyle === style.value }"
            @click="settings.cornerStyle = style.value"
          >
            <span class="corner-preview" :class="`corner-preview--${style.value}`" />
            <span>{{ style.label }}</span>
          </button>
        </div>
      </SettingsItem>
    </SettingsItemGroup>

    <SettingsItemGroup :title="$t('settings.appearance.group_effects')">
      <SettingsItem
        :title="$t('settings.appearance.disable_shadows')"
      >
        <Radio v-model="settings.disableShadow" />
      </SettingsItem>
      <!-- 搜索浮层大 Logo 的可选样式（第五百零七轮）：默认 BewlyTube，这里只留一个小入口 -->
      <SettingsItem
        :title="$t('settings.appearance.search_hero_youtube_title')"
        :desc="$t('settings.appearance.search_hero_youtube_desc')"
      >
        <Radio v-model="settings.searchHeroYouTube" />
      </SettingsItem>
    </SettingsItemGroup>

    <!-- 第五百二十九轮：背景（主题色渐变与壁纸，docs/02 §6 第 44 条） -->
    <SettingsItemGroup :title="$t('settings.appearance.group_background')">
      <SettingsItem
        :title="$t('settings.appearance.gradient_top_bar_title')"
        :desc="$t('settings.appearance.gradient_top_bar_desc')"
      >
        <Radio v-model="settings.themeGradientTopBar" />
      </SettingsItem>
      <SettingsItem
        :title="$t('settings.appearance.gradient_background_title')"
        :desc="$t('settings.appearance.gradient_background_desc')"
      >
        <Radio v-model="settings.themeGradientBackground" />
      </SettingsItem>
      <SettingsItem
        :title="$t('settings.appearance.wallpaper_title')"
        :desc="$t('settings.appearance.wallpaper_desc')"
      >
        <Select v-model="settings.wallpaperMode" :options="WALLPAPER_MODES" />
        <template v-if="settings.wallpaperMode !== 'none'" #bottom>
          <!-- 图片链接：实时写入（避免未失焦直接切换模式时丢失）；只认 http / https -->
          <template v-if="settings.wallpaperMode === 'url'">
            <input
              v-model="settings.wallpaperUrl"
              class="wallpaper-url"
              type="url"
              spellcheck="false"
              :placeholder="$t('settings.appearance.wallpaper_url_placeholder')"
            >
            <p v-if="wallpaperUrlInvalid" class="wallpaper-error">
              {{ $t('settings.appearance.wallpaper_error_bad_url') }}
            </p>
          </template>
          <!-- 本地上传：缩图后存进扩展存储 -->
          <div v-else class="wallpaper-local">
            <img v-if="localWallpaper" class="wallpaper-local__preview" :src="localWallpaper" alt="">
            <button class="wallpaper-btn bwt-pill" @click="wallpaperFileInput?.click()">
              <span class="i-mingcute:upload-2-line" />
              <span>{{ localWallpaper ? $t('settings.appearance.wallpaper_replace') : $t('settings.appearance.wallpaper_upload') }}</span>
            </button>
            <button v-if="localWallpaper" class="wallpaper-btn bwt-pill" @click="localWallpaper = ''">
              <span class="i-mingcute:delete-2-line" />
              <span>{{ $t('settings.appearance.wallpaper_remove') }}</span>
            </button>
            <input ref="wallpaperFileInput" type="file" accept="image/*" hidden @change="onWallpaperFile">
          </div>
          <p v-if="wallpaperError" class="wallpaper-error">
            {{ wallpaperError }}
          </p>
        </template>
      </SettingsItem>
      <template v-if="settings.wallpaperMode !== 'none'">
        <SettingsItem
          :title="$t('settings.appearance.wallpaper_mask_title')"
          :desc="$t('settings.appearance.wallpaper_mask_desc')"
        >
          <div class="wallpaper-range">
            <input v-model.number="settings.wallpaperMaskOpacity" type="range" min="0" max="100" step="5">
            <span>{{ settings.wallpaperMaskOpacity }}%</span>
          </div>
        </SettingsItem>
        <SettingsItem :title="$t('settings.appearance.wallpaper_blur_title')">
          <div class="wallpaper-range">
            <input v-model.number="settings.wallpaperBlur" type="range" min="0" max="40" step="2">
            <span>{{ settings.wallpaperBlur }}px</span>
          </div>
        </SettingsItem>
      </template>
    </SettingsItemGroup>

    <!-- 第五百二十五轮：搜索浮层可调项 -->
    <SettingsItemGroup :title="$t('settings.appearance.group_search_overlay')">
      <SettingsItem
        :title="$t('settings.appearance.search_overlay_blur_title')"
        :desc="$t('settings.appearance.search_overlay_blur_desc')"
      >
        <Radio v-model="settings.searchOverlayBlur" />
      </SettingsItem>
      <SettingsItem
        :title="$t('settings.appearance.search_overlay_dim_title')"
        :desc="$t('settings.appearance.search_overlay_dim_desc')"
      >
        <Radio v-model="settings.searchOverlayDim" />
      </SettingsItem>
      <SettingsItem
        :title="$t('settings.appearance.search_overlay_logo_title')"
        :desc="$t('settings.appearance.search_overlay_logo_desc')"
      >
        <Radio v-model="settings.searchOverlayShowLogo" />
      </SettingsItem>
    </SettingsItemGroup>

    <!-- 第五百三十五～五百三十六轮：自定义字体（推荐预设本地优先 + CDN 拉取、自定义本机字体、字重与字号缩放） -->
    <SettingsItemGroup :title="$t('settings.appearance.group_font')">
      <SettingsItem
        :title="$t('settings.appearance.customize_font_title')"
        :desc="$t('settings.appearance.customize_font_desc')"
      >
        <Select v-model="settings.customizeFont" :options="FONT_MODES" />
        <template v-if="settings.customizeFont !== 'default'" #bottom>
          <div v-if="settings.customizeFont === 'preset'" class="font-presets">
            <button
              v-for="preset in CUSTOM_FONT_PRESETS"
              :key="preset.id"
              type="button"
              class="font-preset-btn bwt-pill"
              :class="{ 'font-preset-btn--active': settings.fontPreset === preset.id }"
              @click="settings.fontPreset = preset.id"
            >
              {{ $t(preset.labelKey) }}
            </button>
          </div>
          <template v-else>
            <input
              v-model="settings.fontFamily"
              class="wallpaper-url"
              type="text"
              spellcheck="false"
              :placeholder="$t('settings.appearance.font_family_placeholder')"
            >
            <p class="font-hint">
              {{ $t('settings.appearance.font_family_hint') }}
            </p>
          </template>
          <div class="font-preview">
            <div class="font-preview__head">
              <span class="font-preview__label">{{ $t('settings.appearance.font_family_preview_label') }}</span>
              <span v-if="fontSourceBadge" class="font-preview__badge">{{ fontSourceBadge }}</span>
            </div>
            <p class="font-preview__sample" :style="previewFontStyle">
              {{ $t('settings.appearance.font_family_preview_sample') }}
            </p>
          </div>
        </template>
      </SettingsItem>

      <template v-if="settings.customizeFont !== 'default'">
        <SettingsItem
          :title="$t('settings.appearance.font_weight_title')"
          :desc="$t('settings.appearance.font_weight_desc')"
        >
          <Select v-model="settings.fontWeight" :options="FONT_WEIGHTS" />
        </SettingsItem>

        <SettingsItem
          :title="$t('settings.appearance.font_size_scale_title')"
          :desc="$t('settings.appearance.font_size_scale_desc')"
        >
          <div class="wallpaper-range">
            <input
              v-model.number="settings.fontSizeScale"
              type="range"
              :min="FONT_SIZE_SCALE_MIN"
              :max="FONT_SIZE_SCALE_MAX"
              step="5"
            >
            <span>{{ settings.fontSizeScale }}%</span>
          </div>
        </SettingsItem>
      </template>
    </SettingsItemGroup>

    <!-- 第五百二十五轮：自定义 CSS -->
    <SettingsItemGroup :title="$t('settings.appearance.group_custom_css')">
      <SettingsItem
        :title="$t('settings.appearance.custom_css_title')"
        :desc="$t('settings.appearance.custom_css_desc')"
      >
        <Radio v-model="settings.customizeCSS" />
        <template v-if="settings.customizeCSS" #bottom>
          <!-- 失焦时才写入设置（.lazy），不在每次按键时写存储、重注入样式 -->
          <textarea
            v-model.lazy="settings.customizeCSSContent"
            class="custom-css"
            spellcheck="false"
            :placeholder="$t('settings.appearance.custom_css_placeholder')"
          />
        </template>
      </SettingsItem>
    </SettingsItemGroup>

    <!-- 第三百二十七轮仓库所有者要求：只留一个总开关「全局毛玻璃效果」，二级开关去掉；第四百八十三轮按要求加回「减弱毛玻璃效果」一档 -->
    <SettingsItemGroup :title="$t('settings.appearance.group_glass')">
      <SettingsItem
        :title="$t('settings.appearance.global_frosted_title')"
        :desc="$t('settings.appearance.global_frosted_desc')"
      >
        <Radio v-model="settings.useFrostedGlass" />
      </SettingsItem>
      <!-- 第四百八十三轮仓库所有者要求：留一档「减弱毛玻璃效果」（底色更透、模糊更轻），默认关 -->
      <SettingsItem
        :title="$t('settings.appearance.reduce_frosted_title')"
        :desc="$t('settings.appearance.reduce_frosted_desc')"
      >
        <Radio v-model="settings.reduceFrostedGlass" />
      </SettingsItem>
    </SettingsItemGroup>
  </div>
</template>

<style scoped>
/* 背景设置（第五百二十九轮）：链接输入框与自定义 CSS 输入框同一套材质 */
.wallpaper-url {
  display: block;
  width: 100%;
  height: 36px;
  margin-top: 12px;
  padding: 0 12px;
  box-sizing: border-box;
  border: none;
  border-radius: var(--bwt-radius-2, 10px);
  background: var(--bwt-fill-1);
  box-shadow: var(--bwt-glass-edge);
  color: var(--bwt-text-1);
  font-size: 13px;
  outline: none;
}

.wallpaper-url:focus {
  box-shadow:
    var(--bwt-glass-edge),
    0 0 0 2px var(--bwt-theme-color);
}

.wallpaper-url::placeholder {
  color: var(--bwt-text-3);
}

.font-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.font-preset-btn {
  display: inline-flex;
  align-items: center;
  height: 34px;
  padding: 0 14px;
  color: var(--bwt-text-1);
  font-size: 13px;
  white-space: nowrap;
}

.font-preset-btn:hover {
  background: var(--bwt-fill-2);
}

.font-preset-btn--active {
  background: var(--bwt-segmented-active-bg);
  color: var(--bwt-segmented-active-text);
  box-shadow: 0 2px 10px var(--bwt-theme-color-40);
}

.font-preset-btn--active:hover {
  background: var(--bwt-theme-color-80);
}

.font-hint {
  margin: 8px 0 0;
  color: var(--bwt-text-2);
  font-size: 12px;
  line-height: 1.5;
}

.font-preview {
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: var(--bwt-radius-half);
  background: var(--bwt-fill-1);
  box-shadow: var(--bwt-glass-edge);
}

.font-preview__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.font-preview__label {
  display: block;
  color: var(--bwt-text-3);
  font-size: 12px;
}

.font-preview__badge {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--bwt-fill-2);
  color: var(--bwt-text-2);
  font-size: 11px;
}

.font-preview__sample {
  margin: 4px 0 0;
  color: var(--bwt-text-1);
  font-size: 16px;
  line-height: 1.5;
}

.wallpaper-local {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}

.wallpaper-local__preview {
  width: 96px;
  height: 54px;
  margin-right: 4px;
  object-fit: cover;
  border-radius: var(--bwt-radius-2, 10px);
  box-shadow: var(--bwt-glass-edge);
}

.wallpaper-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  color: var(--bwt-text-1);
  font-size: 13px;
  white-space: nowrap;
}

.wallpaper-btn:hover {
  background: var(--bwt-fill-2);
}

.wallpaper-error {
  margin: 8px 0 0;
  color: var(--bwt-error-color);
  font-size: 13px;
}

.wallpaper-range {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--bwt-text-2);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.wallpaper-range input {
  width: 160px;
  accent-color: var(--bwt-theme-color);
}

.wallpaper-range span {
  min-width: 40px;
  text-align: right;
}

/* 自定义 CSS 输入框（第五百二十五轮）：控件底色 + 发丝描边，等宽字体 */
.custom-css {
  display: block;
  width: 100%;
  min-height: 160px;
  margin-top: 12px;
  padding: 10px 12px;
  box-sizing: border-box;
  border: none;
  border-radius: var(--bwt-radius-2, 10px);
  background: var(--bwt-fill-1);
  box-shadow: var(--bwt-glass-edge);
  color: var(--bwt-text-1);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
  line-height: 1.5;
  resize: vertical;
  outline: none;
}

.custom-css::placeholder {
  color: var(--bwt-text-3);
}

.custom-css:focus {
  box-shadow:
    var(--bwt-glass-edge),
    0 0 0 2px var(--bwt-theme-color);
}

.theme-switch {
  display: flex;
  gap: 4px;
  justify-content: flex-end;
}

.theme-switch__item {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  padding: 7px 14px;
  border: none;
  border-radius: var(--bwt-radius);
  background: var(--bwt-fill-1);
  color: var(--bwt-text-2);
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
  transition:
    background 300ms ease,
    color 300ms ease,
    box-shadow 300ms ease;
}

/* 选中项也带主题色辉光 —— 与 Dock 选中态同一套语言，外观页里不该只有 Dock 会发光 */
.theme-switch__item--active {
  background: var(--bwt-theme-color);
  color: var(--bwt-segmented-active-text);
  box-shadow:
    0 0 4px var(--bwt-theme-color-60),
    0 4px 24px -4px var(--bwt-theme-color-70);
}

.theme-switch__item--active {
  color: var(--bwt-segmented-active-text);
  background: var(--bwt-segmented-active-bg);
}

.presets {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}

.presets__item {
  position: relative;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border: 2px solid transparent;
  border-radius: 50%;
  cursor: pointer;
  /* 辉光用色块**自己的颜色**（`--preset-glow` 由模板按色值写入）：
     这些是"有颜色的选项"，光晕不跟着它走，八个圆点就只是八个色块。
     结构与 Dock 选中态一致：近距一层 + 远距一层。 */
  box-shadow:
    0 0 3px 0 color-mix(in oklab, var(--preset-glow, var(--bwt-theme-color)) 45%, transparent),
    0 2px 10px -2px color-mix(in oklab, var(--preset-glow, var(--bwt-theme-color)) 60%, transparent);
  transition:
    transform 200ms ease,
    box-shadow 300ms ease;
}

.presets__item:hover {
  transform: scale(1.12);
  box-shadow:
    0 0 6px 0 color-mix(in oklab, var(--preset-glow, var(--bwt-theme-color)) 70%, transparent),
    0 3px 18px -2px color-mix(in oklab, var(--preset-glow, var(--bwt-theme-color)) 85%, transparent);
}

.presets__item--active {
  border-color: var(--bwt-swatch-ring);
  box-shadow:
    0 0 6px 0 color-mix(in oklab, var(--preset-glow, var(--bwt-theme-color)) 75%, transparent),
    0 4px 22px -2px color-mix(in oklab, var(--preset-glow, var(--bwt-theme-color)) 90%, transparent);
}

.presets__check {
  color: white;
  font-size: 16px;
}

/* Custom swatch: shows the current colour with a palette glyph, opens the OS picker */
.presets__item--custom {
  background: var(--custom-color);
  box-shadow: inset 0 0 0 1px var(--bwt-border-color);
}

.presets__input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  padding: 0;
  border: none;
  opacity: 0;
  cursor: pointer;
}

/* Little shape swatch so the three options are recognisable at a glance */
.corner-preview {
  width: 14px;
  height: 14px;
  border: 2px solid currentcolor;
}

.corner-preview--round {
  border-radius: 999px;
}

.corner-preview--rounded {
  border-radius: 5px;
}

.corner-preview--square {
  border-radius: 1px;
}

/* Little shape swatch so the three options are readable at a glance */
.corner-preview {
  width: 14px;
  height: 14px;
  border: 2px solid currentcolor;
}

.corner-preview--round {
  border-radius: 999px;
}

.corner-preview--rounded {
  border-radius: 5px;
}

.corner-preview--square {
  border-radius: 1px;
}

.presets__custom-icon {
  color: white;
  font-size: 16px;
  pointer-events: none;
  filter: drop-shadow(0 0 1px rgb(0 0 0 / 45%));
}
</style>
