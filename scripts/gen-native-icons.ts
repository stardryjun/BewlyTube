// 生成 src/styles/adaptedStyles/nativeIcons.scss：把 YouTube 原生图标的路径几何换成 mingcute（第四百一十九轮）。
// 用法：bun scripts/gen-native-icons.ts
//
// 做法：CSS 的 `d` 属性可以直接改写 <path> 的几何。按原生路径原文精确匹配 `path[d="…"]`，
// 与界面语言、所在位置无关；YouTube 改了某个图标的路径时规则不再命中，退回原生图标，不会空白。
// mingcute 每个图标都是「透明占位路径 + 一条 currentColor 路径」，画布 24×24，与 YouTube 页面图标相同；
// 评论区赞 / 踩的原生画布是 18×18，需按 0.75 缩放（第四百一十六轮实测：不缩放会被裁掉）。
// 圆形类图标（时钟、禁止、减号圆）路径开头相同，必须用完整路径精确匹配，不能用前缀。
//
// 映射表在 scripts/native-icons.json：label = 说明，icon = mingcute 图标名，grid = 原生画布边长，
// native = 原生 <path> 的 d 原文（在页面里读 svg path 的 d 属性得到）。改完表再运行本脚本。
// 播放器图标（第四百二十三轮起）另有两种写法：
// - selector：路径会被 YouTube 逐帧变形（播放 / 暂停）或带稳定类名（音量的喇叭 / 声波）时，按选择器而不是路径原文匹配；
// - part：只取 mingcute 图标拆开后的第几段子路径，可给数组拼接多段（音量的喇叭 / 大声波 / 小声波分别对应 YouTube 的三条路径；
//   线条版喇叭是「外轮廓 + 内镂空」两段）。
// 播放 / 暂停的原生画布是 36×36：放大 1.25 倍并平移居中（mingcute 24 格 × 1.25 = 30，四周各留 3）。
// 视频「赞」是 Lottie 动画，没有静态路径：这里另外输出 MASKS 里的图标为遮罩用的 data URI 变量
// （`--bwt-native-mask-<图标名>`），由 nativeControls.scss 隐藏 Lottie 后用遮罩画出来。
// 遮罩只取透明度，data URI 里的填充色只是占位，不影响显示颜色。
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'

// icon 为 null：保留原生形状，只加动效。
// motion：悬停（按钮或菜单项）时播放的关键帧 `bwt-native-<motion>`，关键帧写在 nativeControls.scss。
// pieces：要分部件做动画的图标（第四百二十五轮，影院模式 / 全屏）。把 mingcute 图标拆成几块、每块带一个类名，
// 输出到 src/contentScripts/nativeIconPieces.generated.ts，由 nativeIconParts.ts 追加进原生 <svg>。
interface NativePiece { part: number | number[], name: string }
interface NativeIcon { label: string, icon: string | null, grid: 24 | 18 | 36, native?: string, selector?: string, part?: number | number[], motion?: string, pieces?: NativePiece[] }

const ROOT = join(import.meta.dirname, '..')
const icons = JSON.parse(readFileSync(join(ROOT, 'scripts/native-icons.json'), 'utf8')) as NativeIcon[]
const set = JSON.parse(readFileSync(join(ROOT, 'node_modules/@iconify/json/json/mingcute.json'), 'utf8')) as { icons: Record<string, { body: string }> }

function fail(message: string): never {
  console.error(message)
  process.exit(1)
}

// sparkles-2：播放页操作栏「提问」代理按钮（第 576 轮，watchAskButton.ts），面板打开时用实心
const MASKS = ['thumb-up-2-line', 'thumb-up-2-fill', 'notification-line', 'sparkles-2-line', 'sparkles-2-fill']

// 同一条原生路径出现两次时，后一条会覆盖前一条（第四百一十九轮踩过：采集「已赞」路径时 YouTube 还没换图标，
// 采到的是未赞路径，结果所有未赞的评论都显示成实心拇指）
const seen = new Map<string, string>()
for (const item of icons) {
  const key = item.selector ?? item.native ?? fail(`${item.label} 既没有 native 也没有 selector`)
  const prev = seen.get(key)
  if (prev)
    fail(`原生路径 / 选择器重复：「${prev}」与「${item.label}」`)
  seen.set(key, item.label)
}

// mingcute 的一条路径里常用相对 m 接续多段子路径（每段以 z 闭合，闭合后当前点回到该段起点），
// 拆段时把每段开头的 m 换算成绝对坐标。两数之间只有后一个以 - 或 . 开头时才允许省略分隔符（SVG 路径语法）
function splitSubpaths(d: string): string[] {
  const num = String.raw`(-?(?:\d+(?:\.\d+)?|\.\d+))`
  const heads = [...d.matchAll(new RegExp(String.raw`(m)\s*${num}(?:[\s,]+|(?=[-.]))${num}`, 'gi'))]
  const parts: string[] = []
  let start = [0, 0]
  heads.forEach((m, k) => {
    const [x, y] = [Number(m[2]), Number(m[3])]
    start = m[1] === 'M' ? [x, y] : [start[0] + x, start[1] + y]
    const end = k + 1 < heads.length ? heads[k + 1].index : d.length
    const fmt = (n: number) => String(Number(n.toFixed(3)))
    parts.push(`M${fmt(start[0])} ${fmt(start[1])}${d.slice(m.index! + m[0].length, end)}`)
  })
  return parts
}

function iconPath(name: string) {
  const body = set.icons[name]?.body ?? fail(`mingcute 里没有 ${name}`)
  const attrs = [...body.matchAll(/<path([^>]*)>/g)].map(m => m[1]).find(a => a.includes('currentColor'))
  const d = attrs?.match(/ d="([^"]+)"/)?.[1] ?? fail(`${name} 没有 currentColor 路径`)
  return { d, evenodd: body.includes('fill-rule="evenodd"') }
}

function pickParts(name: string, d: string, part: number | number[]) {
  const subpaths = splitSubpaths(d)
  return [part].flat().map(i => subpaths[i] ?? fail(`${name} 没有第 ${i} 段子路径`)).join('')
}

const lines: string[] = []
for (const name of MASKS) {
  const body = set.icons[name]?.body ?? fail(`mingcute 里没有 ${name}`)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body.replaceAll('currentColor', 'black')}</svg>`
  lines.push(`  --bwt-native-mask-${name}: url("data:image/svg+xml,${encodeURIComponent(svg)}");`)
}
for (const item of icons) {
  if (item.native?.includes('"'))
    fail(`${item.label} 的原生路径含双引号`)
  const selector = item.selector ?? `path[d="${item.native}"]`
  if (item.icon) {
    const full = iconPath(item.icon)
    const d = item.part === undefined ? full.d : pickParts(item.icon, full.d, item.part)
    const decl = [`d: path("${d}");`]
    if (full.evenodd)
      decl.push('fill-rule: evenodd;')
    if (item.grid === 18)
      decl.push('transform: scale(0.75);', 'transform-origin: 0 0;')
    if (item.grid === 36)
      decl.push('transform: translate(3px, 3px) scale(1.25);', 'transform-origin: 0 0;')
    const what = item.part === undefined ? item.icon : `${item.icon} 第 ${[item.part].flat().join('、')} 段`
    lines.push(`  // ${item.label} → mingcute:${what}`, `  ${selector} { ${decl.join(' ')} }`)
  }
  if (item.motion) {
    if (item.grid !== 24)
      fail(`${item.label}：非 24 格图标已用 transform 缩放，不能再加动效`)
    // 已按下的切换按钮（已赞 / 已踩等）悬停时不播；刚被用户取消、指针还没离开的（.bwt-toggle-quiet，见 nativeIconParts.ts）也不播
    lines.push(
      `  // ${item.label}：悬停动效 ${item.motion}（以路径自身包围盒为变形基准，原点由关键帧决定）`,
      `  ${selector} { transform-box: fill-box; transform-origin: center; }`,
      `  :is(button:not([aria-pressed="true"], .bwt-toggle-quiet), yt-list-item-view-model):hover ${selector} { animation: bwt-native-${item.motion} var(--bwt-native-motion-duration) var(--bwt-native-motion-ease); }`,
    )
  }
}

const OUT = join(ROOT, 'src/styles/adaptedStyles/nativeIcons.scss')
writeFileSync(OUT, [
  '// ⚠️ 由 scripts/gen-native-icons.ts 根据 scripts/native-icons.json 生成，不要手改。',
  ':is(html.bewlytube-design, html.bewlytube-shell):not(.bewlytube-original) {',
  ...lines,
  '}',
  '',
].join('\n'))
// 按仓库的 prettier 规则格式化（长路径会被折行），否则 bun run lint 不通过
spawnSync('bunx', ['eslint', '--fix', OUT], { cwd: ROOT, stdio: 'inherit' })

// 分部件数据
const pieces: Record<string, Array<{ d: string, name: string, evenodd: boolean }>> = {}
for (const item of icons.filter(i => i.pieces)) {
  if (!item.native || !item.icon)
    fail(`${item.label}：分部件图标需要 native 与 icon`)
  const full = iconPath(item.icon)
  pieces[item.native] = item.pieces!.map(p => ({ d: pickParts(item.icon!, full.d, p.part), name: p.name, evenodd: full.evenodd }))
}
const PIECES_OUT = join(ROOT, 'src/contentScripts/nativeIconPieces.generated.ts')
writeFileSync(PIECES_OUT, [
  '// ⚠️ 由 scripts/gen-native-icons.ts 根据 scripts/native-icons.json 的 pieces 字段生成，不要手改。',
  '// 键 = 原生 <path> 的 d 原文；值 = 追加进该 <svg> 的各部件（类名供 nativeControls.scss 写动画）。',
  'export interface NativeIconPiece { d: string, name: string, evenodd: boolean }',
  `export const NATIVE_ICON_PIECES: Record<string, NativeIconPiece[]> = ${JSON.stringify(pieces, null, 2)}`,
  '',
].join('\n'))
spawnSync('bunx', ['eslint', '--fix', PIECES_OUT], { cwd: ROOT, stdio: 'inherit' })
console.log(`已生成 ${icons.length} 条，分部件 ${Object.keys(pieces).length} 个`)
