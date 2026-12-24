<script lang="ts" setup>
/**
 * Toggle switch, ported from the source repo's `Radio`.
 *
 * Geometry is written out explicitly instead of reusing the source's
 * `height - border` formulas: there the knob is 2px shorter than the track's inner box,
 * which leaves a visible ring of track background between knob and border when it is on.
 * Here the knob exactly fills the inner box, so it sits flush in both states.
 */
defineProps<{
  modelValue: boolean
  label?: string
  disabled?: boolean
}>()

const model = defineModel()
</script>

<template>
  <label class="switch" :class="{ 'switch--disabled': disabled }">
    <span v-if="label">{{ label }}</span>
    <input v-model="model" type="checkbox" :disabled="disabled" hidden>
    <span class="switch__track" />
  </label>
</template>

<style scoped>
.switch {
  display: flex;
  align-items: center;
  gap: 12px;
  cursor: pointer;
  pointer-events: auto;

  --switch-w: 46px;
  --switch-h: 24px;
  --switch-border: 2px;
  /* Inner box height: the knob fills it completely (no gap in the on state) */
  --switch-knob: calc(var(--switch-h) - var(--switch-border) * 2);
  /* Inner box width minus the knob: how far the knob travels */
  --switch-travel: calc(var(--switch-w) - var(--switch-border) * 2 - var(--switch-knob));
}

.switch__track {
  position: relative;
  display: inline-block;
  box-sizing: border-box;
  width: var(--switch-w);
  height: var(--switch-h);
  border: var(--switch-border) solid var(--bwt-border-color);
  border-radius: 999px;
  background: var(--bwt-fill-1);
  transition: 0.3s cubic-bezier(0.25, 0.15, 0.29, 1.51);
}

.switch__track::after {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  box-sizing: border-box;
  width: var(--switch-knob);
  height: var(--switch-knob);
  border: var(--switch-border) solid var(--bwt-border-color);
  border-radius: 50%;
  background: white;
  transition: 0.3s cubic-bezier(0.25, 0.15, 0.29, 1.51);
}

input[type="checkbox"]:hover + .switch__track {
  background: var(--bwt-fill-2);
}

input[type="checkbox"]:active + .switch__track::after {
  transform: scale(0.9);
}

input[type="checkbox"]:checked + .switch__track {
  background: var(--bwt-theme-color-60);
  border-color: var(--bwt-theme-color);
}

input[type="checkbox"]:checked:hover + .switch__track {
  background: var(--bwt-theme-color-80);
  border-color: var(--bwt-theme-color);
  box-shadow:
    0 0 6px 2px var(--bwt-theme-color-40),
    inset 0 0 6px var(--bwt-theme-color-30);
}

input[type="checkbox"]:checked + .switch__track::after {
  border-color: var(--bwt-theme-color);
  transform: translateX(var(--switch-travel));
}

/* 禁用态：整体降透明度 + 不响应指针。用于「毛玻璃」「减弱毛玻璃」这类
   依赖上层总开关的子选项 —— 总开关没开时它们不该可点。 */
.switch--disabled {
  opacity: 0.45;
  cursor: not-allowed;
  pointer-events: none;
}
</style>
