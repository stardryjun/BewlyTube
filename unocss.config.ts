import { presetIcons, presetTypography, presetUno, transformerDirectives } from 'unocss'
import { defineConfig } from 'unocss/vite'

const remRE = /(-?[.\d]+)rem/g

/** 图标类：`i-<集合>:<名字>`（如 `i-mingcute:home-5-line`） */
const iconRE = /\bi-[a-z\d]+:[a-z\d-]+/g

export default defineConfig({
  content: {
    pipeline: {
      include: [
        '**/*.{js,ts}',
        /\.(vue|svelte|[jt]sx|mdx?|astro|elm|php|phtml|html)($|\?)/,
      ],
    },
  },
  blocklist: [
    'ps',
    'container',
  ],
  /**
   * 只从源码里提取图标类（第四百五十一轮）。
   *
   * style.css 由 manifest 注入到 YouTube 页面本身。默认提取器会把 TS / Vue 注释里的普通单词
   * （grid、hidden、inline-block、flex……）当成工具类生成出来，这些不带任何作用域的全局规则直接命中
   * YouTube 原生元素（实测 `.grid` 命中 ytd-two-column-browse-results-renderer、`.inline-block` 命中原生链接、
   * `.hidden` 命中原生提示框），交还原生页面后也照样生效。我们的组件只用 BEM 类名 + 图标类，
   * 工具类只通过 `--uno:` 指令使用 —— 指令由 transformerDirectives 直接解析，不走提取器，不受影响。
   * 同理去掉了 presetAttributify：模板里没有属性化写法，它只会生成 `[hidden=""]` 这类命中原生的规则。
   */
  extractorDefault: false,
  /**
   * 预设的 `--un-*` 占位变量只挂在影子根里的应用子树上（第四百八十七轮）。
   * 第 538 轮起 uno.css 已随 style.css 隔离在影子根中、不再注入宿主页面，此处继续保留该作用域作为防线。
   */
  theme: {
    preflightRoot: [
      '#bewlytube-wrapper,#bewlytube-wrapper *,#bewlytube-wrapper ::before,#bewlytube-wrapper ::after',
      '#bewlytube-wrapper ::backdrop',
    ],
  },
  extractors: [
    {
      name: 'bwt-icons-only',
      extract: ({ code }) => code.match(iconRE) ?? [],
    },
  ],
  presets: [
    presetUno(),
    presetIcons({
      extraProperties: {
        'display': 'inline-block',
        'vertical-align': 'middle',
        'width': '1.2em',
        'height': '1.2em',
      },
    }),
    presetTypography(),

    {
      name: 'text-size-transformer',
      postprocess: (util) => {
        util.entries.forEach((i) => {
          const value = i[1]

          if (typeof value === 'string' && remRE.test(value)) {
            i[1] = value.replace(remRE, (_, num: number) => {
              return `calc(var(--bwt-base-font-size) * ${num})`
            })
          }
        })
      },
    },
  ],
  transformers: [
    transformerDirectives(),
  ],
})
