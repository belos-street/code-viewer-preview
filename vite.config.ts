import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import vueDevTools from 'vite-plugin-vue-devtools'
import UnoCSS from 'unocss/vite'

// https://vite.dev/config/
export default defineConfig({
  base: '/code-viewer-preview/',
  plugins: [vue(), vueJsx(), ...(!process.env.VITEST ? [vueDevTools()] : []), UnoCSS()],
  resolve: {
    alias: [
      {
        find: /^@belos-street\/code-viewer\/plugin$/,
        replacement: fileURLToPath(new URL('./packages/vue/src/plugin.ts', import.meta.url))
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
