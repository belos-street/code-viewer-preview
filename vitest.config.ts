import { fileURLToPath } from 'node:url'
import { mergeConfig, defineConfig, configDefaults } from 'vitest/config'
import viteConfig from './vite.config.ts'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      css: true,
      setupFiles: [fileURLToPath(new URL('./vitest.setup.ts', import.meta.url))],
      include: [
        'packages/**/__tests__/**/*.spec.{ts,tsx}',
        'src/**/__tests__/**/*.spec.{ts,tsx}'
      ],
      exclude: [...configDefaults.exclude, 'e2e/**'],
      root: fileURLToPath(new URL('./', import.meta.url)),
      // transform 占比很小，关闭 Vitest 5 磁盘模块缓存避免 pnpm peer 后缀切换 / 覆盖率开关切换时串用旧模块图
      fsModuleCache: false,
      coverage: {
        provider: 'v8',
        reporter: ['text', 'json-summary'],
        skipFull: true,
        // Vitest 5 指定 include 后默认统计全部匹配文件（含未被测试 import 的文件），保证分母诚实
        include: ['packages/core/src/**/*.ts'],
        exclude: ['packages/core/src/__tests__/**'],
        // 计划底线为 Core 语句覆盖率 ≥ 70%（§5.4），门禁在此之上留安全余量防回退
        thresholds: {
          statements: 90,
          lines: 90,
          branches: 85,
          functions: 95
        }
      }
    }
  })
)
