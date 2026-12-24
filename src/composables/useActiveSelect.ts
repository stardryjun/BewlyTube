import { computed, ref } from 'vue'

let nextSelectId = 0
const activeSelectId = ref<number | null>(null)

/**
 * 全站下拉组件互斥单例管理器：
 * 同一时刻仅允许一个 Select 面板展开，开启新的自动关闭旧的，点击外部统一收起
 */
export function useActiveSelect() {
  const instanceId = ++nextSelectId

  function toggle() {
    if (activeSelectId.value === instanceId)
      activeSelectId.value = null
    else
      activeSelectId.value = instanceId
  }

  function close() {
    if (activeSelectId.value === instanceId)
      activeSelectId.value = null
  }

  function open() {
    activeSelectId.value = instanceId
  }

  const isOpen = computed(() => activeSelectId.value === instanceId)

  return {
    instanceId,
    isOpen,
    toggle,
    close,
    open,
  }
}
