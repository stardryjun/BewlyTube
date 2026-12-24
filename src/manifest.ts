import fs from 'fs-extra'
import type { Manifest } from 'webextension-polyfill'

import type PkgType from '../package.json'
import { isDev, r } from '../scripts/utils'

export async function getManifest() {
  const pkg = await fs.readJSON(r('package.json')) as typeof PkgType

  // update this file to update this manifest.json
  const manifest: Manifest.WebExtensionManifest = {
    manifest_version: 3,
    name: `${pkg.displayName || pkg.name}${isDev ? ' Dev' : ''}`,
    version: pkg.version,
    description: pkg.description,
    homepage_url: pkg.homepage,

    background: { service_worker: './dist/background/index.js' },

    // Real per-size bitmaps: letting Chrome downscale the 512px one made the toolbar
    // icon mushy at 16px.
    icons: {
      16: '/assets/icon-16.png',
      32: '/assets/icon-32.png',
      48: '/assets/icon-48.png',
      128: '/assets/icon-128.png',
    },

    permissions: [
      'storage',
      'unlimitedStorage',
    ],

    // 只接管 www.youtube.com：studio / music 等子域不挂外壳，也不该被注入样式表
    // （第 486 轮实测 `*.youtube.com` 会把 `--bwt-*` / `--un-*` 变量带进 studio 与 music）
    host_permissions: [
      '*://www.youtube.com/*',
      // 唯一的跨源请求：顶栏搜索建议（后台 `SEARCH.getSuggestions`）
      '*://suggestqueries.google.com/*',
    ],

    content_scripts: [
      {
        matches: ['*://www.youtube.com/*'],
        js: ['./dist/contentScripts/mainWorld.global.js'],
        world: 'MAIN',
        run_at: 'document_start',
        all_frames: false,
      } as any,
      {
        matches: ['*://www.youtube.com/*'],
        js: ['./dist/contentScripts/index.global.js'],
        // 宿主页面只注入适配样式 adapted.css；影子根应用样式 style.css 由内容脚本单独挂入 #bewlytube ShadowRoot
        css: ['./dist/contentScripts/adapted.css'],
        run_at: 'document_start',
        all_frames: false,
      },
    ],

    web_accessible_resources: [
      {
        resources: ['dist/contentScripts/style.css'],
        matches: ['*://www.youtube.com/*'],
      },
    ],
    content_security_policy: {
      extension_pages: 'script-src \'self\'; object-src \'self\'',
    },
  }

  return manifest
}
