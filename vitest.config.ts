import { fileURLToPath } from 'node:url'
import { mergeConfig, defineConfig, configDefaults } from 'vitest/config'
import viteConfig from './vite.config.ts'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      setupFiles: [fileURLToPath(new URL('./vitest.setup.ts', import.meta.url))],
      include: [
        'packages/**/__tests__/**/*.spec.{ts,tsx}',
        'src/**/__tests__/**/*.spec.{ts,tsx}'
      ],
      exclude: [...configDefaults.exclude, 'e2e/**'],
      root: fileURLToPath(new URL('./', import.meta.url))
    }
  })
)
