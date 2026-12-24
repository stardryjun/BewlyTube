import * as sass from 'sass'
import type { Plugin } from 'vite'
import { defineConfig } from 'vite'

import packageJson from './package.json'
import { splitIsSelectors } from './scripts/split-is-selectors'
import { isDev, r } from './scripts/utils'
import { sharedConfig } from './vite.shared'

/**
 * 独立编译宿主页面适配样式（src/styles/host.scss -> extension/dist/contentScripts/adapted.css），
 * 与影子根应用样式（style.css）彻底分离：宿主不再加载 Vue 组件与 UnoCSS，影子根不再加载 adaptedStyles/。
 */
function buildHostAdaptedCss(): Plugin {
  const hostEntry = r('src/styles/host.scss')
  return {
    name: 'bwt-host-adapted-css',
    generateBundle() {
      const result = sass.compile(hostEntry, {
        style: isDev ? 'expanded' : 'compressed',
      })
      // 最右段与祖先 :is() 拆成多条、特异度补齐、复合内按检查代价重排（docs/15 第六节，第五百五十～五百五十三轮）
      const { css } = splitIsSelectors(result.css)
      this.emitFile({
        type: 'asset',
        fileName: 'adapted.css',
        source: css,
      })
    },
  }
}

// bundling the content script using Vite
export default defineConfig({
  ...sharedConfig,
  plugins: [
    ...(sharedConfig.plugins ?? []),
    buildHostAdaptedCss(),
  ],
  build: {
    watch: isDev
      ? { include: ['./**/*'] }
      : undefined,
    outDir: r('extension/dist/contentScripts'),
    cssCodeSplit: false,
    emptyOutDir: false,
    sourcemap: false, // https://github.com/vitejs/vite-plugin-vue/issues/35
    lib: {
      entry: r('src/contentScripts/index.ts'),
      name: packageJson.name,
      formats: ['iife'],
    },
    rollupOptions: {
      output: {
        entryFileNames: 'index.global.js',
        extend: true,
      },
    },
  },
})
