<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

import { useActiveSelect } from '~/composables/useActiveSelect'

export interface OptionType {
  value: any
  label: string
}

const props = withDefaults(
  defineProps<{
    options: OptionType[]
    modelValue: any
    /** 是否紧凑模式（自适应宽度，用于搜索页筛选栏等） */
    compact?: boolean
    /** 是否高亮（例如非默认值时高亮显示） */
    highlight?: boolean
    /** 前缀标签（例如 "排序: "） */
    prefix?: string
  }>(),
  {
    compact: false,
    highlight: false,
    prefix: '',
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: any): void
  (e: 'change', value: any): void
}>()

const selectRef = ref<HTMLElement | null>(null)
const { isOpen: showOptions, toggle, close } = useActiveSelect()

const currentLabel = computed(() => {
  if (!props.options)
    return ''
  const match = props.options.find(item => item.value === props.modelValue)
  return match ? match.label : ''
})

/**
 * Shadow DOM 兼容的精确外部点击监听：
 * 采用 e.composedPath() 穿透 Shadow DOM 边界，杜绝事件重定向导致的误触误关
 */
function onGlobalPointerDown(e: MouseEvent | PointerEvent) {
  if (!showOptions.value || !selectRef.value)
    return
  const path = e.composedPath ? e.composedPath() : []
  if (!path.includes(selectRef.value)) {
    close()
  }
}

onMounted(() => {
  window.addEventListener('pointerdown', onGlobalPointerDown, true)
})

onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', onGlobalPointerDown, true)
  close()
})

function onToggle() {
  toggle()
}

function onClickOption(val: OptionType) {
  emit('update:modelValue', val.value)
  emit('change', val.value)
  close()
}
</script>

<template>
  <div
    ref="selectRef"
    class="select"
    :class="{
      'select--compact': compact,
      'select--active': showOptions || highlight,
    }"
  >
    <!-- 下拉框触发药丸按钮 -->
    <div
      class="select__trigger"
      :class="{
        'select__trigger--open': showOptions,
        'select__trigger--highlight': highlight,
      }"
      @click.stop="onToggle"
    >
      <div class="select__label">
        <span v-if="prefix" class="select__prefix">{{ prefix }}</span>
        <span>{{ currentLabel }}</span>
      </div>

      <!-- AveMujica 经典纯 CSS 矢量直角旋转尖头 -->
      <div
        class="select__arrow"
        :class="{ 'select__arrow--open': showOptions }"
      />
    </div>

    <!-- 下拉选项列表 -->
    <Transition name="dropdown">
      <div
        v-if="showOptions"
        class="select__dropdown"
      >
        <div
          v-for="option in options"
          :key="option.value"
          class="select__option"
          :class="{ 'select__option--selected': option.value === modelValue }"
          @click.stop="onClickOption(option)"
        >
          <span class="select__option-text">{{ option.label }}</span>
          <!-- 选中指示器对勾 -->
          <span
            v-if="option.value === modelValue"
            class="select__option-check"
          />
        </div>
      </div>
    </Transition>
  </div>
</template>

<style lang="scss" scoped>
/* 统一标准化模板：对齐「排序: 相关程度」标杆规格 */
.select {
  position: relative;
  width: 156px;
  min-width: 156px;
  flex-shrink: 0;
  user-select: none;
  font-family: inherit;

  &--compact {
    width: 156px;
    min-width: 156px;
    display: inline-flex;
    flex-shrink: 0;
  }
}

/* 触发器胶囊：与下拉面板 / 通知栏同一套毛玻璃 —— 半透明面板底 + 模糊 + 一圈发丝描边 + 轻投影。
   第三百三十二轮去掉液态玻璃时期的写法：1px 实线边框叠内描边（两圈）、悬停放大弹跳、外圈光环。 */
.select__trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  height: 32px;
  padding: 0 16px 0 20px;
  border: none;
  border-radius: var(--bwt-control-radius) !important;
  background: var(--bwt-elevated);
  backdrop-filter: var(--bwt-filter-glass-1);
  color: var(--bwt-text-1);
  box-shadow: var(--bwt-glass-edge), var(--bwt-shadow-1);
  cursor: pointer;
  box-sizing: border-box;
  transition:
    background-color 180ms ease,
    box-shadow 180ms ease,
    color 180ms ease;

  &:hover {
    background: var(--bwt-elevated-hover);
  }

  /* 打开 / 非默认值：描边换成主题色一圈 + 主题色近光晕 */
  &--open,
  &--highlight {
    box-shadow:
      inset 0 0 0 1px var(--bwt-theme-color),
      var(--bwt-glow-near),
      var(--bwt-shadow-1);
  }

  &--highlight:not(&--open) {
    color: var(--bwt-theme-color, #dc2828);
    font-weight: 600;
  }
}

.select__label {
  display: flex;
  align-items: center;
  gap: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13.5px;
  font-weight: 500;
  text-align: left;
  flex: 1;
}

.select__prefix {
  color: var(--bwt-text-3, #909090);
  font-weight: 400;
  flex-shrink: 0;
}

/* AveMujica 原版纯 CSS 矢量直角翻转尖头 */
.select__arrow {
  display: inline-block;
  flex-shrink: 0;
  width: 5px;
  height: 5px;
  margin-left: 4px;
  border-right: 2px solid var(--bwt-text-3, #909090);
  border-bottom: 2px solid var(--bwt-text-3, #909090);
  transform: rotate(45deg) translateY(-25%);
  transition:
    transform 280ms cubic-bezier(0.25, 1, 0.5, 1),
    border-color 240ms ease;

  &--open {
    border-color: var(--bwt-theme-color, #dc2828);
    transform: rotate(225deg) translateY(25%);
  }
}

/* 下拉菜单面板浮层：对齐标杆统一模板，同宽展开、雾化入场、绝无实心白 */
.select__dropdown {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  width: 100%;
  min-width: 156px;
  max-width: 280px;
  z-index: 99999;
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 320px;
  overflow-y: auto;
  padding: 6px;
  border-radius: 18px !important;
  background: var(--bwt-elevated);
  border: none;
  box-shadow: var(--bwt-glass-edge), var(--bwt-shadow-2);
  backdrop-filter: var(--bwt-filter-glass-1);
  box-sizing: border-box;
}

/* 选项行：统一模板全圆角药丸胶囊，32px 统一规格，居左对齐但更靠近中间 */
.select__option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  height: 32px;
  padding: 0 16px 0 20px;
  border-radius: 9999px !important;
  font-size: 13.5px;
  color: var(--bwt-text-1, #0f0f0f);
  cursor: pointer;
  box-sizing: border-box;
  transition:
    background-color 180ms ease,
    color 180ms ease;

  /* 悬停 / 选中走 --bwt-option-* 令牌（第三百六十八轮）：浅色为白色玻璃高光（更白的底 + 发丝描边 + 轻投影），
     深色仍是 fill-2 / fill-1、无描边投影 */
  &:hover {
    background: var(--bwt-option-hover-fill);
    box-shadow: var(--bwt-option-hover-shadow);
  }

  &--selected,
  &--selected:hover {
    color: var(--bwt-theme-color);
    font-weight: 600;
    background: var(--bwt-option-selected-fill);
    box-shadow: var(--bwt-option-selected-shadow);
  }
}

.select__option-text {
  text-align: left;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}

/* 纯 CSS 矢量精巧对勾 ✓ */
.select__option-check {
  display: inline-block;
  flex-shrink: 0;
  width: 4px;
  height: 8px;
  margin-left: 8px;
  border-right: 2px solid var(--bwt-theme-color, #dc2828);
  border-bottom: 2px solid var(--bwt-theme-color, #dc2828);
  transform: rotate(45deg) translateY(-1px);
}

/* 顺滑轻量进场与离场动画（杜绝实时动态高斯模糊引发掉帧） */
.dropdown-enter-active,
.dropdown-leave-active {
  transition:
    opacity 180ms ease,
    transform 180ms cubic-bezier(0.25, 1, 0.5, 1);
  transform-origin: top center;
}

.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: scale(0.96) translateY(-4px);
}
</style>
