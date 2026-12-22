import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig, type Plugin } from 'vite'
import dts from 'vite-plugin-dts'

const packageRoot = fileURLToPath(new URL('.', import.meta.url))
const outDir = resolve(packageRoot, 'dist')

const stripCssImports = (css: string): string => css.replace(/@import\s+(?:url\(\s*)?['"][^'"]+['"]\s*\)?\s*;/g, '')

const concatCss = (files: string[]): string =>
  files.map((file) => stripCssImports(readFileSync(resolve(packageRoot, file), 'utf8')).trim()).join('\n\n') + '\n'

function emitCssPlugin(): Plugin {
  return {
    name: 'code-viewer-core-emit-css',
    closeBundle() {
      mkdirSync(resolve(outDir, 'plugin'), { recursive: true })
      const coreCss = concatCss(['src/styles/var.css', 'src/styles/scroll.css', 'src/styles/index.css'])
      const pluginCss = concatCss([
        'src/styles/syntax-highlight.css',
        'src/styles/line-number.css',
        'src/styles/column-highlight.css'
      ])
      writeFileSync(resolve(outDir, 'style.css'), coreCss, 'utf8')
      writeFileSync(resolve(outDir, 'plugin', 'style.css'), pluginCss, 'utf8')
    }
  }
}

export default defineConfig({
  plugins: [
    dts({
      tsconfigPath: resolve(packageRoot, 'tsconfig.build.json'),
      entryRoot: resolve(packageRoot, 'src'),
      outDir,
      exclude: ['src/**/__tests__/**']
    }),
    emitCssPlugin()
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
      external: ['mitt']
    }
  }
})
