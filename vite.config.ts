import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import UnoCSS from 'unocss/vite'

// Pages 子路径或自定义域名根路径可通过 BASE_URL 环境变量覆盖，本地默认保持 /code-viewer-preview/
const rawBase = process.env.BASE_URL || '/code-viewer-preview/'
const baseWithSlash = rawBase === './' || rawBase.startsWith('/') ? rawBase : `/${rawBase}`
const base = baseWithSlash.endsWith('/') ? baseWithSlash : `${baseWithSlash}/`

// https://vite.dev/config/
export default defineConfig({
  base,
  plugins: [vue(), ...(!process.env.VITEST ? [vueDevTools()] : []), UnoCSS()],
  oxc: {
    jsx: {
      runtime: 'automatic'
    }
  },
  resolve: {
    alias: [
      {
        find: /^@belos-street\/code-viewer-react\/plugin$/,
        replacement: fileURLToPath(new URL('./packages/react/src/plugin.ts', import.meta.url))
      },
      {
        find: /^@belos-street\/code-viewer-react\/plugins$/,
        replacement: fileURLToPath(new URL('./packages/react/src/plugins.ts', import.meta.url))
      },
      {
        find: /^@belos-street\/code-viewer-react\/tokenizer$/,
        replacement: fileURLToPath(new URL('./packages/react/src/tokenizer.ts', import.meta.url))
      },
      {
        find: /^@belos-street\/code-viewer-react$/,
        replacement: fileURLToPath(new URL('./packages/react/src/index.ts', import.meta.url))
      },
      {
        find: /^@belos-street\/code-viewer\/plugin$/,
        replacement: fileURLToPath(new URL('./packages/vue/src/plugin.ts', import.meta.url))
      },
      {
        find: /^@belos-street\/code-viewer\/plugins$/,
        replacement: fileURLToPath(new URL('./packages/vue/src/plugins.ts', import.meta.url))
      },
      {
        find: /^@belos-street\/code-viewer\/tokenizer$/,
        replacement: fileURLToPath(new URL('./packages/vue/src/tokenizer.ts', import.meta.url))
      },
      {
        find: /^@belos-street\/code-viewer$/,
        replacement: fileURLToPath(new URL('./packages/vue/src/index.ts', import.meta.url))
      },
      {
        find: /^@belos-street\/code-viewer-core\/plugin$/,
        replacement: fileURLToPath(new URL('./packages/core/src/plugin.ts', import.meta.url))
      },
      {
        find: /^@belos-street\/code-viewer-core\/plugins$/,
        replacement: fileURLToPath(new URL('./packages/core/src/plugins-entry.ts', import.meta.url))
      },
      {
        find: /^@belos-street\/code-viewer-core\/tokenizer$/,
        replacement: fileURLToPath(new URL('./packages/core/src/tokenizer-entry.ts', import.meta.url))
      },
      {
        find: /^@belos-street\/code-viewer-core$/,
        replacement: fileURLToPath(new URL('./packages/core/src/index.ts', import.meta.url))
      },
      {
        find: '@',
        replacement: fileURLToPath(new URL('./src', import.meta.url))
      }
    ]
  },
  server: {
    host: '0.0.0.0',
    hmr: true,
    port: 5173
  }
})
