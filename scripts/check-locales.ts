/**
 * 语言包校验：代码里引用的每一个文案 key，两份语言包里都必须存在。
 *
 * 这个脚本是因为反复出现「模板里写了 $t('xxx')，但 key 没进语言包，
 * 界面上直接把 key 当文案显示」才加的 —— 肉眼查不出来，必须机器查。
 *
 *   bun run check:locales
 */
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

import * as YAML from 'js-yaml'

const ROOT = path.resolve(__dirname, '..')
const LOCALES = ['en', 'cmn-CN'] as const

/** 把嵌套的 yml 拍平成 `a.b.c` 形式。 */
function flatten(obj: unknown, prefix: string[] = [], out: Record<string, string> = {}) {
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj))
      flatten(v, [...prefix, k], out)
  }
  else {
    out[prefix.join('.')] = String(obj)
  }
  return out
}

const tables = Object.fromEntries(
  LOCALES.map(l => [l, flatten((YAML as any).load(fs.readFileSync(path.join(ROOT, `src/_locales/${l}.yml`), 'utf8')))]),
) as Record<typeof LOCALES[number], Record<string, string>>

/** 递归收集 src 下所有源码文件。 */
function walk(dir: string, out: string[] = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walk(full, out)
    }
    else if (/\.(?:vue|ts)$/.test(entry.name)) {
      out.push(full)
    }
  }
  return out
}

/** 模板/脚本里所有可能的文案 key 引用形式。 */
const PATTERNS = [
  /\$t\(\s*['"`]([\w.]+)['"`]/g, // $t('a.b')
  /(?<![$\w])t\(\s*['"`]([\w.]+)['"`]/g, // t('a.b')
  /keypath="([\w.]+)"/g, // <i18n-t keypath="a.b">
  /labelKey:\s*['"`]([\w.]+)['"`]/g, // 配置表里的 labelKey
]

const used = new Map<string, string[]>()
for (const file of walk(path.join(ROOT, 'src'))) {
  const text = fs.readFileSync(file, 'utf8')
  for (const re of PATTERNS) {
    for (const m of text.matchAll(re)) {
      const key = m[1]
      // 跳过动态拼出来的（含模板变量）与明显的非文案
      if (!key || key.includes('${') || !key.includes('.'))
        continue
      if (!used.has(key))
        used.set(key, [])
      used.get(key)!.push(path.relative(ROOT, file))
    }
  }
}

let failed = false
for (const locale of LOCALES) {
  const missing = [...used.keys()].filter(k => !tables[locale][k]).sort()
  if (missing.length) {
    failed = true
    console.error(`\n❌ ${locale}.yml 缺少 ${missing.length} 个被引用的 key：`)
    for (const k of missing)
      console.error(`   ${k}   ← ${[...new Set(used.get(k))].join(', ')}`)
  }
  else {
    console.log(`✅ ${locale}.yml：${used.size} 个被引用的 key 全部存在`)
  }
}

// 两份语言包的键集合必须完全一致，否则切换语言会出现半截翻译
const [enKeys, zhKeys] = LOCALES.map(l => Object.keys(tables[l]).sort())
const onlyA = enKeys.filter(k => !tables['cmn-CN'][k])
const onlyB = zhKeys.filter(k => !tables.en[k])
if (onlyA.length || onlyB.length) {
  failed = true
  console.error('\n❌ 两份语言包的键不一致：')
  if (onlyA.length)
    console.error(`   只在 en.yml：${onlyA.join(', ')}`)
  if (onlyB.length)
    console.error(`   只在 cmn-CN.yml：${onlyB.join(', ')}`)
}
else {
  console.log(`✅ 两份语言包键集合一致（各 ${enKeys.length} 个）`)
}

process.exit(failed ? 1 : 0)
