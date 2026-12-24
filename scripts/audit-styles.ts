// 样式红线审计：扫描 src/ 下已被裁决废弃的写法，命中即以非零码退出。
// 用法：bun run audit:styles
// 新增禁令时只往 RULES 里加一条，并写清依据。
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import process from 'node:process'

interface Rule { pattern: RegExp, reason: string }

const RULES: Rule[] = [
  { pattern: /liquidGlass|--bwt-liquid-filter/, reason: '液态玻璃已在第 329 轮删除（02 §6 第 33 条）' },
  { pattern: /--bwt-glass-fill-[12]|--bwt-glass-bloom|--bwt-filter-glass-2/, reason: '已删除的液态玻璃令牌' },
  { pattern: /--bwt-brand(?![\w-])/, reason: '未定义令牌，用 --bwt-theme-color' },
  { pattern: /inset\s+0\s+0\s+0\s+1px\s+rgba?\(\s*255/, reason: '白色内高光描边属假液态玻璃写法（第 331 轮废除）' },
  { pattern: /blur\(\s*8px\s*\)/, reason: '非标模糊值，统一走 --bwt-filter-glass-1' },
]

const ROOT = join(import.meta.dirname, '..')
const SCAN_DIR = join(ROOT, 'src')
const EXTS = ['.vue', '.scss', '.css', '.ts']
// 仅做旧配置键迁移、无渲染代码的文件
const ALLOW = ['src/logic/settingsMigration.ts']

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory())
      walk(p, out)
    else if (EXTS.some(e => p.endsWith(e)))
      out.push(p)
  }
  return out
}

let hits = 0
for (const file of walk(SCAN_DIR)) {
  const rel = relative(ROOT, file)
  if (ALLOW.includes(rel))
    continue
  readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    for (const r of RULES) {
      if (r.pattern.test(line)) {
        hits++
        console.log(`${rel}:${i + 1}  ${r.reason}\n    ${line.trim()}`)
      }
    }
  })
}

if (hits > 0) {
  console.log(`\n样式审计未通过：${hits} 处命中`)
  process.exit(1)
}
console.log('样式审计通过：0 处命中')
