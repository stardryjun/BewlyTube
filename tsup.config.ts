import type { Options } from 'tsup'
import { defineConfig } from 'tsup'

import { isDev } from './scripts/utils'

const commonOptions: Options = {
  outDir: 'extension/dist',
  target: 'esnext',
  ignoreWatch: ['**/extension/**'],
  splitting: false,
  sourcemap: false,
  platform: 'browser',
  minifyWhitespace: !isDev,
  minifySyntax: !isDev,
}

export default defineConfig([
  {
    ...commonOptions,
    entry: {
      'background/index': './src/background/index.ts',
    },
    format: ['esm'],
    define: {
      '__DEV__': JSON.stringify(isDev),
      'process.env.NODE_ENV': JSON.stringify(isDev ? 'development' : 'production'),
    },
  },
  {
    ...commonOptions,
    entry: {
      'contentScripts/mainWorld': './src/contentScripts/mainWorld.ts',
    },
    format: ['iife'],
  },
])
