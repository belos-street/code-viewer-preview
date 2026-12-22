import { copyFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import dts from 'vite-plugin-dts'

const packageRoot = fileURLToPath(new URL('.', import.meta.url))
const outDir = resolve(packageRoot, 'dist')

function copyCoreCssPlugin(): Plugin {
  return {
    name: 'code-viewer-vue-copy-css',
    closeBundle() {
      const coreDist = resolve(packageRoot, '../core/dist')
      mkdirSync(resolve(outDir, 'plugin'), { recursive: true })
      copyFileSync(resolve(coreDist, 'style.css'), resolve(outDir, 'style.css'))
      copyFileSync(resolve(coreDist, 'plugin', 'style.css'), resolve(outDir, 'plugin', 'style.css'))
    }
  }
}

export default defineConfig({
  plugins: [
    vue(),
    dts({
      tsconfigPath: resolve(packageRoot, 'tsconfig.build.json'),
      entryRoot: resolve(packageRoot, 'src'),
      outDir,
      exclude: ['src/**/__tests__/**']
    }),
    copyCoreCssPlugin()
  ],
  build: {
    outDir,
    emptyOutDir: true,
    sourcemap: true,
    lib: {
      entry: {
        index: resolve(packageRoot, 'src/index.ts'),
        plugin: resolve(packageRoot, 'src/plugin.ts')
      },
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.js`
    },
    rollupOptions: {
      external: ['vue', /^@belos-street\/code-viewer-core/]
    }
  }
})
