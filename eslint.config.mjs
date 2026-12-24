import antfu from '@antfu/eslint-config'
import simpleImportSort from 'eslint-plugin-simple-import-sort'

export default antfu(
  {
    // Design docs are prose with illustrative snippets, not sources to lint
    markdown: false,
    formatters: {
      css: 'prettier',
      prettierOptions: {
        printWidth: 120,
        singleQuote: false,
      },
    },
    rules: {
      'vue/max-attributes-per-line': [
        'error',
        {
          singleline: {
            max: 5,
          },
          multiline: {
            max: 5,
          },
        },
      ],
      'no-alert': 'off',
      'style/quote-props': 'off',
    },
    eslint: {
      ignorePatterns: [
        'dist',
        'node_modules',
        'public',
        'extension',
        // Design docs hold illustrative code snippets, not real sources
        'docs',
        'docs/**',
        '**/*.md',
      ],
    },
  },
  {
    // 由 Logic 的脚本插件加载，保留第三方发行包原样。
    ignores: ['video/LogicProMCP-macOS-arm64/Scripts/LogicProMCP-Scripter.js'],
  },
  {
    plugins: {
      'simple-import-sort': simpleImportSort,
    },
    rules: {
      'import/order': 'off',
      'sort-imports': 'off',
      'simple-import-sort/imports': 'error',
      'simple-import-sort/exports': 'error',
    },
  },
)
