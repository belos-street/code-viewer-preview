---
name: code-viewer-release-gate
description: 执行项目出口门禁、Core 纯净性、包导出完整性与打包冒烟检查。在阶段收尾、提交前验证、构建库产物或执行 pnpm pack 冒烟时使用。不用于日常单文件快速格式化。
---

# 出口门禁与打包冒烟

所有阶段收尾与提交前必须通过本流程。先在仓库根目录跑确定性脚本，再做需要人工/浏览器判断的验收。

## 快速门禁（确定性脚本优先）

在仓库根目录执行：

```bash
# 完整门禁：type-check + 非写入 eslint + 单测 + build:lib + 静态纯净/导出/README 检查
node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs

# 涉及站点改动时加上站点构建 pnpm build
node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs --site

# 只想快速检查 Core 纯净性、package.json exports 目标文件是否存在、README 过时契约（秒级，不跑构建）
node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs --static-only
```

脚本内 lint 用的是 `pnpm exec eslint .`（**不带 `--fix`**），用于验收时不会暗中改源码；日常开发想自动修格式仍可单独跑 `pnpm lint`。

如果只想手动逐条跑（例如需要把真实命令输出贴进 plan 记录），依次执行：

```bash
pnpm type-check
pnpm lint
pnpm test:unit --run
pnpm build:lib
pnpm build
```

五项退出码必须全部为 0。记录 `test:unit` 的文件数、用例数、Duration 与 10k benchmark stdout 行；记录 `build:lib` 各入口体积。

## 手动静态核验要点

- **Core 纯净性**：`packages/core/package.json` 的 dependencies / devDependencies / peerDependencies 不含 `vue`、`react`、`pinia`；`packages/core/dist` 的 `.js` 和 `.d.ts` 中 grep `from 'vue'`、`from 'react'`、`from 'pinia'` 零匹配。
- **包元数据**：Vue `package.json` 的 `peerDependencies` 含 `vue`，`dependencies` 含 `@belos-street/code-viewer-core`，不含 `pinia` / `react`；两包均无 `"private": true` 阻塞发布（版本号 bump 属 P4）。
- **exports 与产物**：两包 `package.json` `exports` 中声明的每个 `types` 和 `import` 路径在对应 `dist/` 下真实存在；用 Node ESM 实际 import 一次 `dist/index.js`、`dist/plugin.js`、`dist/plugins.js`、`dist/tokenizer.js`（多入口共享 chunk 由相对路径互相 import 属正常产物结构，包内相对导入不受 exports 限制）。
- **仓库卫生**：无 `lib/` 目录与 `lib/*` 源码别名残留；`docs/`、根 `dist/`、`packages/*/dist/` 未被 git 跟踪；`src/example` 与 `src/code-examples` 已删除不得恢复。

## 双 tgz `pnpm pack` 冒烟（对外安装消费验证必做）

Monorepo 未发布到 npm，外部工程验证必须让 Core tgz 通过 override 被找到。步骤：

1. 先 `pnpm build:lib`，再打包（打包前删除包根旧 `.tgz` 避免混淆）：
   ```bash
   pnpm --filter @belos-street/code-viewer-core pack --pack-destination /tmp/cv-pack-smoke
   pnpm --filter @belos-street/code-viewer pack --pack-destination /tmp/cv-pack-smoke
   ```
2. 解包检查两个 tgz 内 `package/package.json` 的 `"@belos-street/code-viewer-core": "workspace:*"` 已被 pnpm 重写为具体版本号，且包含 `dist` 与 `LICENSE`（若有）。
3. 在系统临时目录（如 `mktemp -d`）建全新最小 Vue 3 + Vite + TS 消费工程：
   - `package.json` 用 `"file:/tmp/.../code-viewer-0.1.0.tgz"` 声明依赖（以及 vue、devDependencies typescript / vue-tsc / vite / @vitejs/plugin-vue）。
   - **必须在临时工程的 `pnpm-workspace.yaml` 写 overrides**（pnpm 12 忽略 `package.json` 的 `pnpm` 字段）：
     ```yaml
     overrides:
       '@belos-street/code-viewer-core': file:/绝对路径/core-0.1.0.tgz
     ```
     若临时工程报构建脚本审批错误，同文件补 `allowBuilds: { esbuild: true }`。
   - `pnpm install` 后在 `node_modules/@belos-street/code-viewer-core` 执行 `readlink -f` 确认解析到本地 tgz 而不是 registry。
4. 写最小 SFC：挂载 `CodeViewer` + 4 个内置插件、两份 CSS（`style.css` 与 `plugin/style.css`）显式 import；测试：① 切换 `:code`、`:language`、`:theme`、`:size`；② 不装高亮插件时切换 8 套 `theme` 外壳变量仍生效；③ `code-click` / `scrollToLine` / `search` / `pluginManager` 调用类型检查。
5. 在临时工程依次跑通：`pnpm exec vue-tsc --noEmit`、`pnpm exec vite build`、jsdom 客户端挂载冒烟（断言 `.line-number`、`.token.keyword`、`.column-highlight` 或 `data-theme` 存在且无 console error）。
6. 冒烟完成后清理临时目录与包根临时 `.tgz`（`.gitignore` 已忽略 `*.tgz` 但保持目录整洁）。

## 浏览器交互验收门禁（涉及 `src/` 或组件行为变更时）

- 使用 Chrome DevTools MCP（优先生产构建 preview 验证性能指标；dev 服务也确认能正常渲染）。
- 严格一次只发**一个**浏览器工具调用，禁止同一消息里并行发 `navigate_page` + `take_snapshot` 或 `click` + `evaluate_script`（会竞态读到旧 DOM 或拿错 uid）；`emulate` / `HMR` / 导航后旧 uid 失效，重新 `take_snapshot` 获取 uid。
- `evaluate_script` 的 `function` 里只写纯 JavaScript（不写 `as HTMLElement` 等 TS 语法），只读 DOM 与计算值，不用它代替真实 `click` / `fill` / `fill_form`。
- `<select>` 用 `fill` 时传**选项文本 label**（如 `'VS Code Dark'`）而非 value（`fill_form` 同理）；勾选框用 `'true'` / `'false'`。
- 375px 移动视口用 `emulate` 的 `viewport: '375x812x2,mobile,touch'` 模拟（窗口最小宽度限制下 `resize_page` 不一定能到 375），检查 `document.documentElement.scrollWidth <= window.innerWidth`；测完用 `emulate` `viewport: ''` 恢复。
- 收尾查 `list_console_messages` `types: ['error']` 必须为空。
