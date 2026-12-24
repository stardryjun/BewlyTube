<script setup lang="ts">
/**
 * One settings row: title + description on the left, control on the right.
 * Ported from the source repo, but the control column is sized by its content instead of a
 * fixed 2/7 — that fraction squeezed multi-button controls (the light/dark/auto switch)
 * into an unreadable clump.
 */
defineProps<{
  title?: string
  desc?: string
}>()
</script>

<template>
  <div class="settings-item">
    <div class="settings-item__row">
      <div class="settings-item__left">
        <div class="settings-item__title">
          <slot name="title">
            {{ title }}
          </slot>
        </div>

        <div v-if="$slots.desc || desc" class="settings-item__desc">
          <slot name="desc">
            {{ desc }}
          </slot>
        </div>
      </div>

      <div class="settings-item__right">
        <slot />
      </div>
    </div>

    <div v-if="$slots.bottom" class="settings-item__bottom">
      <slot name="bottom" />
    </div>
  </div>
</template>

<style scoped>
.settings-item {
  padding: 16px 0;
  color: var(--bwt-text-1);
  font-size: 15px;
}

.settings-item + .settings-item {
  border-top: 1px solid var(--bwt-border-color);
}

.settings-item__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}

.settings-item__left {
  flex: 1;
  min-width: 0;
}

.settings-item__desc {
  margin-top: 4px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--bwt-text-2);
}

.settings-item__right {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.settings-item__bottom {
  margin-top: 16px;
}
</style>
