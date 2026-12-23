import { copyFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig, type Plugin } from 'vite'

const packageRoot = fileURLToPath(new URL('.', import.meta.url))
const outDir = resolve(packageRoot, 'dist')

function copyCoreCssPlugin(): Plugin {
  return {
    name: 'code-viewer-react-copy-css',
    closeBundle() {
      const coreDist = resolve(packageRoot, '../core/dist')
      mkdirSync(resolve(outDir, 'plugin'), { recursive: true })
      copyFileSync(resolve(coreDist, 'style.css'), resolve(outDir, 'style.css'))
      copyFileSync(resolve(coreDist, 'plugin', 'style.css'), resolve(outDir, 'plugin', 'style.css'))
    }
  }
}

export default defineConfig({
  oxc: {
    jsx: {
      runtime: 'automatic'
    }
  },
  plugins: [copyCoreCssPlugin()],
  build: {
    outDir,
    emptyOutDir: true,
    sourcemap: true,
    lib: {
      entry: {
        index: resolve(packageRoot, 'src/index.ts'),
        plugin: resolve(packageRoot, 'src/plugin.ts'),
        plugins: resolve(packageRoot, 'src/plugins.ts'),
        tokenizer: resolve(packageRoot, 'src/tokenizer.ts')
      },
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.js`
    },
    rollupOptions: {
      external: [/^react($|\/)/, /^react-dom($|\/)/, /^@belos-street\/code-viewer-core/]
    }
  }
})
