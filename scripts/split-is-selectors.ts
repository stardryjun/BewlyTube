// 构建期变换：拆开 adapted.css 中让 Chrome 无法高效匹配的 :is()（第五百五十、五百五十一轮，docs/15 第六节）。
//
// 依据（ego lite 实测，未查 Chrome 源码证实，均为推测）：
// - 第 549 / 550 轮：最右复合没有标签 / 类 / id 的选择器落进通用桶，每个元素都要逐条匹配；拆开最右段 :is() 后
//   整树重算由约 17 µs/节点降到约 14.5 µs/节点。
// - 第 551 轮：最右为 `*` 的 79 条里，祖先有标签 / 类 / id 的 67 条删掉无差别（祖先布隆过滤器能快速排除），
//   祖先只写在多参数 :is() 里的 12 条删掉降到约 11～12.7 µs/节点。于是对这类选择器拆开最近一层祖先复合里的 :is()。
//
// 变换保证：
// 1. 匹配集合不变：`X :is(a, .b, c d)` → `X a`、`X .b`、`X d:where(c d)`（再补特异度）；拆不出标签 / 类 / id 的参数留在一条 `X :is(...)` 里；
//    祖先复合同理：`X :is(a, .b) *` → `X a *`、`X .b *`。
// 2. 特异度不变：:is() 取参数最高特异度，拆开后低于原值的部分用恒为真的 `:not(#bwt-spec-pad)` 等补齐；
//    某一位超过原值时把前缀包进 :where() 再补；仍补不齐的参数退回剩余组，每条输出都断言特异度逐位相等。
// 第 553 轮（Chrome 追踪「选择器统计」逐条定位，docs/15 第六节）又加了四处：
// 3. 复合内按检查代价重排（:has() 最后、要走祖先链的其次），全部选择器的最右复合都做；
// 4. 特异度超出时只把最左几段包进 :where()，后面祖先的键仍进布隆过滤器；
// 5. 最右键只有 div / span 时也拆祖先 :is()，拆出的选择器去掉占位后最多再拆两层；
// 6. 属性选择器参数也单独拆出（Chrome 按属性名分桶）。
// 第 554 轮（选择器统计 + 注入探针规则：Chrome 祖先布隆过滤器只记属性名、不记属性值）：
// 7. `ytd-browse[page-subtype="X"]` 改写为 `ytd-browse[data-bwt-st-x]`（内容脚本 browseSubtypeMarks.ts 镜像打标），特异度不变；
// 8. 祖先复合里每个参数都带 `data-bwt-*` 页面标记的 :is() 拆开，让标记直接进布隆过滤器（:is() 里的键不进）。
// 第 555 轮：9. 最右弱键 div / span 使祖先 :is() 补不齐特异度时，把弱键包进 :where() 腾出标签位再拆（Chrome 仍按其分桶）。
// 第 556 轮：10. 前缀是根元素复合（`html…`）时，最右无键的组合符参数整条展开：`html… :is(#chips > *)` → `html… #chips > *`，
//    参数最左复合带 html 以外的标签或 id 才展开（不可能是根元素，匹配不变）；
// 11. 最近的祖先复合只有 div / span 时再往左找 :is()：`X :is(a, .b) > div > *` → `X a > div > *`、`X .b > div > *`。
// 第 557 轮：12. 最右有强键、但祖先的键只写在多参数 :is() 里时，同样拆最近一层祖先 :is()（布隆过滤器用不上 :is() 里的键）。
// 第 563 轮：13. 第 9 条推广到最右的全部标签（不只 div / span）：祖先 :is() 里有 id / 类参数时，标签参数要靠腾出标签位才补得齐。
// 源码 SCSS 不变，只改编译产物。
import postcss from 'postcss'
import selectorParser from 'postcss-selector-parser'

import { subtypeMarkName } from '../src/contentScripts/browseSubtypeMarks'

type Spec = [number, number, number]
type Node = selectorParser.Node
type Selector = selectorParser.Selector

const PAD_ID = 'bwt-spec-pad'
const LEGACY_PSEUDO_ELEMENTS = new Set([':before', ':after', ':first-line', ':first-letter'])
const MAX_ARG_PSEUDOS = new Set([':is', ':not', ':has', ':matches'])

function add(a: Spec, b: Spec): Spec {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

function cmp(a: Spec, b: Spec): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]
}

function isPseudoElement(n: Node): boolean {
  return n.type === 'pseudo' && (n.value.startsWith('::') || LEGACY_PSEUDO_ELEMENTS.has(n.value.toLowerCase()))
}

function maxSpec(list: Selector[]): Spec {
  let best: Spec = [0, 0, 0]
  for (const s of list) {
    const sp = specOfSelector(s)
    if (cmp(sp, best) > 0)
      best = sp
  }
  return best
}

function specOfNode(n: Node): Spec {
  switch (n.type) {
    case 'id':
      return [1, 0, 0]
    case 'class':
    case 'attribute':
      return [0, 1, 0]
    case 'tag':
      return [0, 0, 1]
    case 'pseudo': {
      if (isPseudoElement(n))
        return [0, 0, 1]
      const name = n.value.toLowerCase()
      if (name === ':where')
        return [0, 0, 0]
      if (MAX_ARG_PSEUDOS.has(name))
        return maxSpec(n.nodes)
      return [0, 1, 0]
    }
    default:
      return [0, 0, 0]
  }
}

export function specOfSelector(sel: Selector): Spec {
  return sel.nodes.reduce<Spec>((acc, n) => add(acc, specOfNode(n)), [0, 0, 0])
}

/**
 * :is() 参数能否单独成桶：标签 / 类 / id 之外，属性选择器 Chrome 也按属性名分桶（第五百五十三轮选择器统计：
 * `:is([class*=…], …)` 剩余组对每个元素都要试，是最贵的几条之一；属性桶只收有该属性的元素）。
 */
function isArgKey(n: Node): boolean {
  return isKey(n) || n.type === 'attribute'
}

function isKey(n: Node): boolean {
  return n.type === 'tag' || n.type === 'class' || n.type === 'id'
}

/** 最右复合在 nodes 中的起始下标 */
function rightmostStart(nodes: Node[]): number {
  let i = nodes.length - 1
  while (i >= 0 && nodes[i].type !== 'combinator')
    i--
  return i + 1
}

/** 生成补特异度用的恒为真伪类：页面上不存在该 id / 类 / 标签，所以 :not() 永远成立 */
function pads(d: Spec): Node[] {
  const out: Node[] = []
  const make = (inner: string): Node => selectorParser().astSync(`:not(${inner})`).first.first
  for (let i = 0; i < d[0]; i++) out.push(make(`#${PAD_ID}`))
  for (let i = 0; i < d[1]; i++) out.push(make(`.${PAD_ID}`))
  for (let i = 0; i < d[2]; i++) out.push(make(PAD_ID))
  return out
}

/**
 * 复合内简单选择器的检查代价档位（第五百五十三轮）：Chrome 按书写顺序逐个检查同一复合里的简单选择器，
 * 一个不成立就停（实测 `:has(button):is(#chips > *)` 约为 `:is(#chips > *)` 的 8 倍，`:focus-within:is(…)` 约为一半）。
 * 0：id / 类 / 属性 / 无参伪类；1：参数不带组合符的函数伪类；2：参数带组合符（要沿祖先链匹配）；3：含 :has()（要搜子树）。
 */
function checkCost(n: Node): number {
  if (n.type !== 'pseudo' || !n.nodes.length)
    return 0
  if (/:has\(/i.test(n.toString()))
    return 3
  // 参数最右复合左边是 `>` / `+`：多数元素查一次父 / 兄弟就排除；是后代 / `~`：不成立时要一直走到根（`:not(X *)` 成立时也是）
  let worst = 1
  for (const arg of n.nodes) {
    const i = rightmostStart(arg.nodes) - 1
    if (i < 0)
      continue
    const c = (arg.nodes[i].value ?? '').trim()
    worst = Math.max(worst, c === '>' || c === '+' ? 1.5 : 2)
  }
  return worst
}

/** 稳定排序：便宜、选择性强的检查在前，复合是「且」关系，顺序不改变匹配结果与特异度 */
function byCheckCost(nodes: Node[]): Node[] {
  return nodes.map((n, i) => ({ n, i, c: checkCost(n) })).sort((a, b) => a.c - b.c || a.i - b.i).map(x => x.n)
}

/** 按「标签在前、伪元素在后」的顺序拼出新复合 */
function buildCompound(simple: Node[], extra: Node[]): Node[] {
  const tags = simple.filter(n => n.type === 'tag')
  const rest = byCheckCost(simple.filter(n => n.type !== 'tag' && n.type !== 'universal' && !isPseudoElement(n)))
  const elements = simple.filter(isPseudoElement)
  const lead = tags.length ? tags : simple.filter(n => n.type === 'universal').slice(0, 1)
  const out = [...lead, ...rest, ...extra, ...elements]
  // 复合内部不能有空白，否则会被读成后代组合符
  for (const n of out) n.spaces = { before: '', after: '' }
  return out
}

function cloneAll(nodes: Node[]): Node[] {
  return nodes.map(n => n.clone({}) as Node)
}

function makeSelector(nodes: Node[]): Selector {
  const sel = selectorParser.selector({ value: '', nodes: [] } as any)
  // 复合选择器的子节点不会是 Selector，这里放宽为通用容器以便追加
  for (const n of nodes) (sel as selectorParser.Container).append(n)
  return sel
}

/** 给 prefix + compound + suffix 补齐到目标特异度（补齐占位放在 compound 内）；补不齐返回 null */
function padTo(prefix: Node[], compound: Node[], suffix: Node[], target: Spec): Selector | null {
  const tryBuild = (pre: Node[]): Selector | null => {
    const cur = specOfSelector(makeSelector([...cloneAll(pre), ...cloneAll(compound), ...cloneAll(suffix)]))
    const d: Spec = [target[0] - cur[0], target[1] - cur[1], target[2] - cur[2]]
    if (d.some(x => x < 0))
      return null
    return makeSelector([...cloneAll(pre), ...buildCompound(cloneAll(compound), pads(d)), ...cloneAll(suffix)])
  }
  const direct = tryBuild(prefix)
  if (direct)
    return direct
  // 前缀从左起逐段多包一段进 :where() 清零特异度后再补，取包得最少的一种。
  // 第五百五十三轮：只包最左几段（多是 html.bewlytube-shell 这类过滤不掉任何元素的祖先），
  // 后面祖先复合留在 :where() 外，它们的标签 / 类 / id 仍能进 Chrome 的祖先布隆过滤器（:where() 里的不进）
  for (let i = 0; i < prefix.length; i++) {
    if (prefix[i].type !== 'combinator' || i === 0)
      continue
    const where = selectorParser.pseudo({ value: ':where' })
    where.append(makeSelector(cloneAll(prefix.slice(0, i))))
    const built = tryBuild([where, ...prefix.slice(i)])
    if (built)
      return built
  }
  return null
}

function isIsPseudo(n: Node): n is selectorParser.Pseudo {
  return n.type === 'pseudo' && n.value.toLowerCase() === ':is'
}

/** 复合里有 `html` 标签（含 `:where(html…)` 这种前缀被包过一次的） */
function hasHtmlTag(compound: Node[]): boolean {
  return compound.some(n => (n.type === 'tag' && n.value.toLowerCase() === 'html')
    || (n.type === 'pseudo' && n.value.toLowerCase() === ':where' && n.nodes.length === 1
      && !n.nodes[0].nodes.some(x => x.type === 'combinator') && hasHtmlTag(n.nodes[0].nodes)))
}

/** 前缀是否恰为「根元素复合 + 后代组合符」，如 `html.bewlytube-shell:not(.bewlytube-original) ` */
function isRootPrefix(prefix: Node[]): boolean {
  const last = prefix[prefix.length - 1]
  if (!last || last.type !== 'combinator' || last.value.trim() !== '')
    return false
  const compound = prefix.slice(0, -1)
  return !compound.some(n => n.type === 'combinator') && hasHtmlTag(compound)
}

/**
 * 参数最左复合不可能匹配根元素：带 html 以外的标签，或带 id（YouTube 的 html 元素没有 id，第五百五十六轮实测）。
 * 这时 `html… :is(c > d)` 里的 c 必在 html 之内，等价于 `html… c > d`。
 */
function leftCannotBeRoot(arg: Selector): boolean {
  let end = 0
  while (end < arg.nodes.length && arg.nodes[end].type !== 'combinator') end++
  return arg.nodes.slice(0, end).some(n => n.type === 'id' || (n.type === 'tag' && n.value.toLowerCase() !== 'html'))
}

/**
 * 根前缀下的组合符参数可以整条展开（第五百五十六轮）：最右无键的参数（如 `#chips > *`）用 `d:where(c > d)` 拼不出键，
 * 展开成 `html… #chips > *` 后祖先键 `#chips` 进布隆过滤器
 */
function rootExpandable(arg: Selector, root: boolean): boolean {
  return root && arg.nodes.some(x => x.type === 'combinator') && leftCannotBeRoot(arg)
}

/**
 * 拆开 nodes[start, end) 这个复合里的第一个 :is()；不能拆时返回 null。
 * `P :is(L1, …, Ln) S` 等价于各条 `P Ri:where(Li) S` 之并（Ri 为 Li 最右复合的标签 / 类 / id），单复合参数直接内联。
 */
function splitCompoundIs(sel: Selector, start: number, end: number, target: Spec, info?: { rest: boolean }): Selector[] | null {
  const compound = sel.nodes.slice(start, end)
  if (compound.some(isKey))
    return null
  const prefix = sel.nodes.slice(0, start)
  const root = isRootPrefix(prefix)
  // 取第一个至少有一个参数能拆出标签 / 类 / id 的 :is()（如 `:is(:hover, …):is(a, .b)` 取后者）
  const isIdx = compound.findIndex(n => isIsPseudo(n)
    && n.nodes.some(arg => arg.nodes.slice(rightmostStart(arg.nodes)).some(isArgKey) || rootExpandable(arg, root)))
  if (isIdx < 0)
    return null
  const suffix = sel.nodes.slice(end)
  const others = compound.filter((_, i) => i !== isIdx)
  const isNode = compound[isIdx] as selectorParser.Pseudo

  // 每个参数可有几种拼法（pre 接在前缀后，k 并入复合）：先试原样；补不齐时试「键 + :where(其余)」（第五百五十五轮）
  const keyed: { pre: Node[], k: Node[] }[][] = []
  const keyedArgIndex: number[] = []
  const leftovers: Selector[] = []
  for (const [argIndex, arg] of isNode.nodes.entries()) {
    const argStart = rightmostStart(arg.nodes)
    const argCompound = arg.nodes.slice(argStart)
    if (!argCompound.some(isArgKey)) {
      if (rootExpandable(arg, root)) {
        // 根前缀下整条展开：`html… :is(#chips > *)` → `html… #chips > *`（第五百五十六轮）
        const pre = cloneAll(arg.nodes.slice(0, argStart))
        pre[0].spaces = { ...pre[0].spaces, before: '' }
        keyedArgIndex.push(argIndex)
        keyed.push([{ pre, k: cloneAll(argCompound) }])
      }
      else {
        leftovers.push(arg)
      }
      continue
    }
    keyedArgIndex.push(argIndex)
    if (argStart === 0) {
      // 参数是单个复合：直接并入。备选：键以外的部分（如 `:not(tp-yt-paper-toast *)` 里的标签位）整体放进 :where()，
      // 匹配不变、特异度归零，由补齐占位补回——原选择器标签位不够时只能这样拆
      const rest = argCompound.filter(n => !isArgKey(n))
      const alts = [{ pre: [], k: cloneAll(argCompound) }]
      if (rest.length) {
        const wrap = selectorParser.pseudo({ value: ':where' })
        wrap.append(makeSelector(cloneAll(rest)))
        alts.push({ pre: [], k: [...cloneAll(argCompound.filter(isArgKey)), wrap] })
      }
      keyed.push(alts)
    }
    else {
      // 参数带组合符：取其最右复合的标签 / 类 / id 做键，整条参数放进 :where() 保持匹配不变；
      // 用 :where() 而不用 :is()，避免键的特异度算两次，参数其余部分的特异度由补齐占位补回
      const wrap = selectorParser.pseudo({ value: ':where' })
      wrap.append(arg.clone({}) as Selector)
      keyed.push([{ pre: [], k: [...cloneAll(argCompound.filter(isArgKey)), wrap] }])
    }
  }
  const sameSpec = (s: Selector | null): s is Selector => !!s && cmp(specOfSelector(s), target) === 0

  let done: { arg: Selector, sel: Selector }[] = []
  keyed.forEach((alts, i) => {
    const arg = isNode.nodes[keyedArgIndex[i]]
    const s = alts.map(a => padTo([...prefix, ...cloneAll(a.pre)], [...cloneAll(others), ...a.k], suffix, target)).find(sameSpec)
    // 特异度补不齐的参数退回剩余组，仍留在 :is() 里
    if (s)
      done.push({ arg, sel: s })
    else
      leftovers.push(arg)
  })

  const restSelector = (): Selector | null => {
    const rest = selectorParser.pseudo({ value: ':is' })
    for (const l of leftovers) rest.append(l.clone({}) as Selector)
    const s = padTo(prefix, [...cloneAll(others), rest], suffix, target)
    return sameSpec(s) ? s : null
  }

  let rest: Selector | null = null
  if (leftovers.length) {
    rest = restSelector()
    if (!rest) {
      // 剩余组只在字典序上不超过原值，逐位相减可能为负：把特异度最高的参数也放回剩余组，
      // 剩余组特异度即等于原 :is()，补齐量与原选择器其余部分无关
      const maxArgSpec = maxSpec(isNode.nodes)
      const top = done.find(d => cmp(specOfSelector(d.arg), maxArgSpec) === 0)
      if (!top)
        return null
      done = done.filter(d => d !== top)
      leftovers.push(top.arg)
      rest = restSelector()
      if (!rest)
        return null
    }
  }
  if (!done.length)
    return null
  if (info)
    info.rest = !!rest
  return [...done.map(d => d.sel), ...(rest ? [rest] : [])]
}

/**
 * 祖先复合里能被 Chrome 祖先布隆过滤器用来快速排除的键数（第 551 轮实测：祖先没有这类键的选择器才贵）。
 * html、.bewlytube-shell、[dark]、div、span 几乎是每个元素的祖先，过滤不掉任何元素，不计。
 */
const NO_FILTER_TAGS = new Set(['html', 'div', 'span'])
const NO_FILTER_CLASSES = new Set(['bewlytube-shell'])
const NO_FILTER_ATTRS = new Set(['dark'])
function ancestorFilterKeys(sel: Selector): number {
  const end = rightmostStart(sel.nodes)
  let n = 0
  for (const x of sel.nodes.slice(0, end)) {
    if (x.type === 'id'
      || (x.type === 'tag' && !NO_FILTER_TAGS.has(x.value.toLowerCase()))
      || (x.type === 'class' && !NO_FILTER_CLASSES.has(x.value))
      || (x.type === 'attribute' && !NO_FILTER_ATTRS.has(x.attribute))) {
      n++
    }
  }
  return n
}

/** 补特异度的占位 `:not(#bwt-spec-pad)` 等 */
function isPad(n: Node): boolean {
  if (n.type !== 'pseudo' || n.value.toLowerCase() !== ':not' || n.nodes.length !== 1 || n.nodes[0].nodes.length !== 1)
    return false
  const x = n.nodes[0].nodes[0]
  return (x.type === 'id' || x.type === 'class' || x.type === 'tag') && x.value === PAD_ID
}

/** 去掉全部顶层复合里的占位（它们恒为真，去掉不改变匹配） */
function stripPads(sel: Selector): Selector {
  const out = sel.clone({}) as Selector
  for (const n of [...out.nodes]) {
    if (isPad(n))
      n.remove()
  }
  return out
}

/** 节点所在复合（容器内两个组合符之间的一段） */
function compoundOf(n: Node): Node[] {
  const nodes = (n.parent as selectorParser.Container).nodes as Node[]
  const i = nodes.indexOf(n)
  let a = i
  let b = i
  while (a > 0 && nodes[a - 1].type !== 'combinator') a--
  while (b < nodes.length - 1 && nodes[b + 1].type !== 'combinator') b++
  return nodes.slice(a, b + 1)
}

/**
 * 属性节点是否挂在 `ytd-browse` 上：先看它自己所在的复合；复合里没有标签且所在 :is() / :not() 等参数只有这一个复合时，
 * 再看伪类所在的复合（如 `ytd-browse:not(:is([page-subtype="a"], …))`）。
 * `ytd-rich-grid-renderer[page-subtype="shorts"]` 这类挂在别的元素上的不改。
 */
function onBrowse(n: Node): boolean {
  let cur: Node = n
  for (;;) {
    const tag = compoundOf(cur).find(x => x.type === 'tag')
    if (tag)
      return tag.value.toLowerCase() === 'ytd-browse'
    const container = cur.parent as selectorParser.Selector
    const pseudo = container?.parent as Node | undefined
    if (!pseudo || pseudo.type !== 'pseudo' || container.nodes.some(x => x.type === 'combinator'))
      return false
    cur = pseudo
  }
}

/** `ytd-browse[page-subtype="X"]` → `ytd-browse[data-bwt-st-x]`（含嵌套在伪类参数里的），返回改写处数 */
function rewritePageSubtype(sel: Selector): number {
  let n = 0
  sel.walkAttributes((a) => {
    if (a.attribute !== 'page-subtype' || a.operator !== '=' || a.insensitive || a.value === undefined)
      return
    const name = subtypeMarkName(a.value)
    if (!name || !onBrowse(a))
      return
    a.replaceWith(selectorParser().astSync(`[${name}]`).first.first)
    n++
  })
  return n
}

/** 参数是单个复合，且带脚本打的 `data-bwt-*` 页面标记属性（只在少数页面的祖先上出现，能被布隆过滤器排除） */
function isPageMarkArg(arg: Selector): boolean {
  return !arg.nodes.some(x => x.type === 'combinator')
    && arg.nodes.some(x => x.type === 'attribute' && x.attribute.startsWith('data-bwt-'))
}

/** SCSS `$bwt-spec-pad-*` 补特异度用的参数（`ytd-browse#bwt-specificity-pad`），页面上没有这个 id，永不匹配 */
function isNeverMatchArg(arg: Selector): boolean {
  return arg.nodes.some(x => x.type === 'id' && x.value === 'bwt-specificity-pad')
}

/**
 * 拆开祖先复合里「每个参数都是页面标记」的 :is()（永不匹配的补特异度参数直接丢掉，特异度由占位补回）：`:is(ytd-browse[data-bwt-st-a], ytd-browse[data-bwt-st-b]) X`
 * → `ytd-browse[data-bwt-st-a] X`、`ytd-browse[data-bwt-st-b] X`。从最右的祖先复合找起，只拆一个；任一参数补不齐特异度就不拆。
 */
function splitPageMarkAncestor(sel: Selector, target: Spec): Selector[] | null {
  let end = rightmostStart(sel.nodes) - 1
  while (end > 0) {
    const start = rightmostStart(sel.nodes.slice(0, end))
    const compound = sel.nodes.slice(start, end)
    const idx = compound.findIndex(n => isIsPseudo(n) && n.nodes.length > 1
      && n.nodes.some(isPageMarkArg) && n.nodes.every(a => isPageMarkArg(a) || isNeverMatchArg(a)))
    if (idx >= 0) {
      const isNode = compound[idx] as selectorParser.Pseudo
      const others = compound.filter((_, i) => i !== idx)
      const prefix = sel.nodes.slice(0, start)
      const suffix = sel.nodes.slice(end)
      const out: Selector[] = []
      for (const arg of isNode.nodes.filter(isPageMarkArg)) {
        const s = padTo(prefix, [...cloneAll(others), ...cloneAll(arg.nodes)], suffix, target)
        if (!s || cmp(specOfSelector(s), target) !== 0)
          return null
        out.push(s)
      }
      return out
    }
    end = start - 1
  }
  return null
}

/** 尝试拆分一条选择器；不需要或不能拆时返回 null */
function splitSelector(sel: Selector, target: Spec = specOfSelector(sel)): { parts: Selector[], where: 'rightmost' | 'ancestor' | 'page' } | null {
  // 0. 祖先里的页面标记 :is() 先拆（第五百五十四轮）：不论最右有没有键，都让页面标记进布隆过滤器
  const page = splitPageMarkAncestor(sel, target)
  if (page)
    return { parts: page, where: 'page' }
  const start = rightmostStart(sel.nodes)
  const rightKeys = sel.nodes.slice(start).filter(isKey)
  // 最右键只有 div / span：分桶里元素太多，近似无键（第五百五十三轮选择器统计：`… :is(tp-yt-paper-tab, …) div` 对每个 div 都沿祖先链匹配）
  const weakKey = rightKeys.length > 0
    && rightKeys.every(n => n.type === 'tag' && NO_FILTER_TAGS.has(n.value.toLowerCase()))
  // 1. 最右复合只有 :is()：拆开后落进标签 / 类 / id 分桶
  const right = rightKeys.length ? null : splitCompoundIs(sel, start, sel.nodes.length, target)
  if (right)
    return { parts: right, where: 'rightmost' }
  // 2. 祖先没有可用于快速排除的键：拆开最近一层祖先复合里的 :is()。
  //    最右无键（如 `*`）或只有 div / span 时第 551 / 553 轮起就拆；最右有强键时第 557 轮起也拆：
  //    选择器统计里 `⌂ :is(chip-shape, …) yt-touch-feedback-shape` 这类 0 次排除，桶里每个元素都要沿祖先链逐个试 :is() 参数
  if (start < 2 || ancestorFilterKeys(sel) > 0)
    return null
  let combIdx = start - 1
  let ancStart = rightmostStart(sel.nodes.slice(0, combIdx))
  // 最近的祖先复合只有 div / span（如 `X :is(a, .b) > div > *`）：再往左找一层，直到碰到 :is()（第五百五十六轮）
  while (ancStart >= 2 && isWeakOnly(sel.nodes.slice(ancStart, combIdx))) {
    combIdx = ancStart - 1
    ancStart = rightmostStart(sel.nodes.slice(0, combIdx))
  }
  const info = { rest: false }
  const anc = splitCompoundIs(sel, ancStart, combIdx, target, info)
  // 3. 最右键只有 div / span 且有参数补不齐（原选择器标签位不够：祖先参数的标签加上最右的 span 要占两位）：
  //    把最右的弱键包进 :where() 腾出标签位再拆（第五百五十五轮探针：Chrome 对 `X :where(span)` 仍按 span 分桶，
  //    祖先 X 进布隆过滤器；`:is(tp-yt-paper-toast, …) span` 统计 373 µs、0 次排除，拆成 4 条后合计约 13 µs、全部排除）
  //    第五百六十三轮：最右是强标签（h1、yt-formatted-string、button 等）时同样处理。剩下的 18 条里 14 条是这个原因：
  //    祖先 :is() 里有 id 或类参数（如 `:is(ytd-menu-renderer, #menu)`），:is() 特异度取 id / 类那一位，
  //    标签参数拆出来多占一个标签位，补不齐
  const rightTag = sel.nodes.slice(start).some(n => n.type === 'tag')
  if (rightTag && (!anc || info.rest)) {
    const weakInfo = { rest: false }
    const weak = splitCompoundIs(wrapWeakKeys(sel, !weakKey), ancStart, combIdx, target, weakInfo)
    if (weak && !weakInfo.rest)
      return { parts: weak, where: 'ancestor' }
  }
  return anc ? { parts: anc, where: 'ancestor' } : null
}

/** 复合只由 div / span 标签与不含 :is() 的简单选择器组成（近似无键，也没有可拆的 :is()） */
function isWeakOnly(compound: Node[]): boolean {
  const keys = compound.filter(isKey)
  return keys.length > 0 && keys.every(n => n.type === 'tag' && NO_FILTER_TAGS.has(n.value.toLowerCase()))
    && !compound.some(isIsPseudo)
}

/**
 * 最右复合里的 div / span 标签换成 `:where(div)` / `:where(span)`：匹配不变，特异度少一个标签位。
 * allTags 为真时最右复合里的全部标签都换（第五百六十三轮）
 */
function wrapWeakKeys(sel: Selector, allTags = false): Selector {
  const out = sel.clone({}) as Selector
  for (const n of out.nodes.slice(rightmostStart(out.nodes))) {
    if (n.type === 'tag' && (allTags || NO_FILTER_TAGS.has(n.value.toLowerCase()))) {
      const where = selectorParser.pseudo({ value: ':where' })
      where.append(makeSelector([selectorParser.tag({ value: n.value })]))
      where.spaces = { ...n.spaces }
      n.replaceWith(where)
    }
  }
  return out
}

/**
 * 最右复合里第一个伪元素之前的部分按检查代价重排（标签 / `*` 留在开头）；
 * 伪元素及其后的用户动作伪类（如 `::-webkit-scrollbar:hover`）位置不动。没有变化时返回 false。
 */
function reorderRightmost(sel: Selector): boolean {
  const start = rightmostStart(sel.nodes)
  const compound = sel.nodes.slice(start)
  let cut = compound.findIndex(isPseudoElement)
  if (cut < 0)
    cut = compound.length
  const head = compound.slice(0, cut)
  const isLead = (n: Node): boolean => n.type === 'tag' || n.type === 'universal' || n.type === 'nesting'
  const lead = head.filter(isLead)
  const middle = head.filter(n => !isLead(n))
  const sorted = byCheckCost(middle)
  if (sorted.every((n, i) => n === middle[i]) && head.slice(0, lead.length).every((n, i) => n === lead[i]))
    return false
  const firstSpaces = compound[0].spaces.before
  const next = [...lead, ...sorted, ...compound.slice(cut)]
  for (const n of compound) n.remove()
  for (const n of next) {
    n.spaces = { before: '', after: '' }
    ;(sel as selectorParser.Container).append(n)
  }
  next[0].spaces.before = firstSpaces
  return true
}

export interface SplitStats {
  /** 拆开最右复合 :is() 的原选择器条数 */
  split: number
  /** 拆开最近一层祖先复合 :is() 的原选择器条数 */
  ancestorSplit: number
  /** 因特异度补不齐而保持原样的条数 */
  kept: number
  /** 拆出的新选择器条数 */
  produced: number
  /** 最右复合按检查代价重排过的输出选择器条数 */
  reordered: number
  /** `[page-subtype="X"]` 改写为 `[data-bwt-st-x]` 的处数 */
  subtypeRewritten: number
  /** 拆开祖先页面标记 :is() 的选择器条数（含拆出后再拆的） */
  pageSplit: number
}

export function splitIsSelectors(css: string): { css: string, stats: SplitStats } {
  const stats: SplitStats = { split: 0, ancestorSplit: 0, kept: 0, produced: 0, reordered: 0, subtypeRewritten: 0, pageSplit: 0 }
  const root = postcss.parse(css)
  root.walkRules((rule) => {
    const parent = rule.parent
    if (parent?.type === 'atrule' && /keyframes$/i.test((parent as postcss.AtRule).name))
      return
    rule.selector = selectorParser((selectors) => {
      const seen = new Set<string>()
      const next: Selector[] = []
      selectors.each((sel) => {
        stats.subtypeRewritten += rewritePageSubtype(sel)
        const result = splitSelector(sel)
        // 拆出的选择器可能还能再拆（如最右拆成 `… :is(祖先) div` 后再拆祖先），最多再拆两层；
        // 页面标记拆分不计层数（参数只有几页，且拆完后还要走原来的最右 / 祖先拆分）
        const deep = (s: Selector, depth: number): Selector[] => {
          // 先去掉上一层补的占位再拆，目标仍是补齐后的特异度，否则占位会让这一层补不齐
          const r = depth < 3 ? splitSelector(stripPads(s), specOfSelector(s)) : null
          if (r?.where === 'page')
            stats.pageSplit++
          return r ? r.parts.flatMap(p => deep(p, r.where === 'page' ? depth : depth + 1)) : [s]
        }
        const parts = result?.parts.flatMap(p => deep(p, result.where === 'page' ? 0 : 1))
        const start = rightmostStart(sel.nodes)
        const unkeyedIs = !sel.nodes.slice(start).some(isKey) && sel.nodes.slice(start).some(isIsPseudo)
        if (result) {
          stats[result.where === 'rightmost' ? 'split' : result.where === 'ancestor' ? 'ancestorSplit' : 'pageSplit']++
          stats.produced += parts!.length
        }
        else if (unkeyedIs) {
          stats.kept++
        }
        for (const p of parts ?? [sel.clone({}) as Selector]) {
          if (reorderRightmost(p))
            stats.reordered++
          const key = p.toString().trim()
          if (seen.has(key))
            continue
          seen.add(key)
          next.push(p)
        }
      })
      selectors.removeAll()
      for (const s of next) selectors.append(s)
    }).processSync(rule.selector)
  })
  return { css: root.toString(), stats }
}
