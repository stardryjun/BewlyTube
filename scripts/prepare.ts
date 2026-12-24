// Copy static assets into the extension directory and write manifest.json
import { execSync } from 'node:child_process'

import chokidar from 'chokidar'
import fs from 'fs-extra'

import { isDev, r } from './utils'

function writeManifest() {
  execSync('bun ./scripts/manifest.ts', { stdio: 'inherit' })
}

fs.ensureDirSync(r('extension'))
fs.copySync(r('assets'), r('extension/assets'))
// 分发包内随附开源许可与第三方署名声明
for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
  if (fs.existsSync(r(file)))
    fs.copyFileSync(r(file), r(`extension/${file}`))
}
writeManifest()

if (isDev) {
  chokidar.watch([r('src/manifest.ts'), r('package.json')])
    .on('change', () => {
      writeManifest()
    })
}
