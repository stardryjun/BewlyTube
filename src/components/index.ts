import type { App, Plugin } from 'vue'

import Radio from './Radio.vue'
import Select from './Select.vue'
import SettingsItem from './Settings/SettingsItem.vue'
import SettingsItemGroup from './Settings/SettingsItemGroup.vue'

/**
 * 显式注册现役核心公共组件，彻底废弃通配符急加载（eager glob），
 * 杜绝未引用组件被强行打包进生产构建产物中！
 */
export default {
  install: (app: App) => {
    app.component('Radio', Radio)
    app.component('Select', Select)
    app.component('SettingsItem', SettingsItem)
    app.component('SettingsItemGroup', SettingsItemGroup)
  },
} as Plugin
