---
name: code-viewer-release-gate
description: 执行项目出口门禁、Core 纯净性、包导出完整性与打包冒烟检查。在阶段收尾、提交前验证、构建库产物或执行 pnpm pack 冒烟时使用。不用于日常单文件快速格式化。
---

# 出口门禁与打包冒烟

所有阶段收尾与提交前必须通过本流程。先在仓库根目录跑确定性脚本，再做需要人工/浏览器判断的验收。

## 快速门禁（确定性脚本优先）

在仓库根目录执行：

```bash
# 完整门禁：type-check + 非写入 eslint + 单测与 Core 覆盖率门禁 + build:lib + 静态纯净/导出/README 检查
node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs

# 涉及站点改动时加上站点构建 pnpm build
node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs --site

# 只想快速检查 Core 纯净性、package.json exports 目标文件是否存在、中英文 README 过时契约与旧 build-docs 残留（秒级，不跑构建）
node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs --static-only
```

脚本内 lint 用的是 `pnpm exec eslint .`（**不带 `--fix`**），用于验收时不会暗中改源码；日常开发想自动修格式仍可单独跑 `pnpm lint`。脚本内单测直接跑 `pnpm test:coverage`（一次执行全部用例并检查 Core 覆盖率阈值），避免重复跑两遍测试。

Core 覆盖率门禁（`vitest.config.ts` `test.coverage` + `@vitest/coverage-v8`，与根 `vitest` 版本严格一致）：`include` 覆盖 `packages/core/src/**/*.ts`（排除 `__tests__`），Vitest 5 指定 `include` 后默认把未被测试 import 的文件也计入分母（不要再写已被移除的 `coverage.all`）；阈值为语句 / 行 ≥ 90%、分支 ≥ 85%、函数 ≥ 95%（高于语句 ≥ 70% 底线并留防回退余量），产物写入已 gitignore 的 `coverage/`。`vitest.config.ts` 显式关闭了 Vitest 5 的 `fsModuleCache`，防止磁盘模块缓存串用 pnpm peer 后缀或覆盖率开关切换前的旧模块图。

如果只想手动逐条跑（例如需要把真实命令输出记录到提交/发布说明），依次执行：

```bash
pnpm type-check
pnpm exec eslint .
pnpm test:coverage
pnpm build:lib
pnpm build
pnpm test:e2e:playground   # 需要先 pnpm exec playwright install chromium
```

五项基础退出码必须全部为 0；涉及站点或组件行为变更时再跑 `pnpm test:e2e:playground`（有 `public/wasm` 产物时另跑 `pnpm test:e2e:wasm`），性能观察用 `pnpm build && pnpm bench:browser`（只产出 `benchmark-results/` 数据，不设通过阈值）。记录 `test:coverage` 的文件数、用例数、Core 覆盖率四项数值、Duration 与 10k benchmark stdout 行；记录 `build:lib` 各入口体积。

## 手动静态核验要点

- **Core 纯净性**：`packages/core/package.json` 的 dependencies / devDependencies / peerDependencies 不含 `vue`、`react`、`pinia`；`packages/core/dist` 的 `.js` 和 `.d.ts` 中 grep `from 'vue'`、`from 'react'`、`from 'pinia'` 零匹配。
- **包元数据**：Vue `package.json` 的 `peerDependencies` 含 `vue`、React 包 `peerDependencies` 含 `react` / `react-dom`，两者 `dependencies` 均只含 `@belos-street/code-viewer-core`（Vue 不含 `pinia` / `react`，React 不含 `pinia` / `vue`）；三包均无 `"private": true` 阻塞发布（版本号 bump 属 P4）。
- **exports 与产物**：三包 `package.json` `exports` 中声明的每个 `types` 和 `import` 路径在对应 `dist/` 下真实存在（脚本 `verify-gate.mjs` 已对三包逐项检查）；用 Node ESM 实际 import 一次 `dist/index.js`、`dist/plugin.js`、`dist/plugins.js`、`dist/tokenizer.js`（多入口共享 chunk 由相对路径互相 import 属正常产物结构，包内相对导入不受 exports 限制）。
- **仓库卫生**：无 `lib/` 目录与 `lib/*` 源码别名残留；`docs/`、根 `dist/`、`packages/*/dist/`、`coverage/`、`test-results/`、`playwright-report/`、`benchmark-results/` 未被 git 跟踪且不入库；`src/example` 与 `src/code-examples` 已删除不得恢复；`packages/core/src/` 无任何 `.d.ts` 编译残留（脚本 `verify-gate.mjs` 已强制检查，防止 `.d.ts` 旁路污染源码类型解析）。P4 起旧 `scripts/build-docs.mjs` 与 `build:docs` / `preview:docs` 已删除（Pages 工作流直接上传 `pnpm build` 的根 `dist/`，`base` 由 `BASE_URL` 环境变量控制），脚本 `verify-gate.mjs` 会检查这些文件与脚本名不回流，并同时校验 `README.md` 与 `README.en.md` 无过时契约字样。CI 对齐 `.github/workflows/ci.yml`：只读 `pnpm exec eslint .`（禁跑带 `--fix` 的 `pnpm lint`）+ `pnpm test:coverage` + `pnpm build:lib` + `pnpm build`；另设 `e2e`（无 WASM，Playwright 测 50k 滚动、自动测高、列高亮对齐、code-click、WASM 404 降级）、`e2e-wasm`（push main / 手动 / PR 带 `wasm-e2e` label 时编译真实 WASM 跑真实引擎用例）与 `benchmark`（非 PR，上传基准 JSON/Markdown 并写 job summary，不设阈值）。
- **Linux CI 可移植性（大小写与未构建 dist）**：① import 路径字符串的文件名大小写必须与 git 跟踪文件名逐字一致（macOS APFS 大小写不敏感会掩盖 `./app.vue` 指向 `App.vue` 的错误，Linux CI 报 TS2307；根组件统一为 `src/app.vue`，kebab-case 文件名重命名用两步 `git mv` 确保索引大小写生效）；② 包级 `tsconfig.json` 的 `paths` 必须把本包与依赖包子路径映射到 `src` 源码（如 `packages/vue/tsconfig.json` 映射 `@belos-street/code-viewer/*` 到 `./src/*.ts`），否则测试里的包名自引用会经 `exports` 解析到尚未构建的 `dist/*.d.ts`——CI 先跑 `type-check` 后跑 `build:lib`，全新 clone 没有 `dist` 必炸。若怀疑此类环境问题，可在 macOS 用 `hdiutil create -size 2g -fs 'Case-sensitive APFS'` 挂载临时卷，`rsync`（排除 `node_modules`/`.git`/`dist`）后完整实跑 CI 六条命令再推送。
- **为什么必须真跑 tgz 冒烟而不只查 exports 文件存在**：exports 文件存在不代表 `.d.ts` 内部相对引用解析正确。实测曾出现 `core/dist/plugin.d.ts` 写 `./plugins` 被 TS 解析到同名打包产物 `dist/plugins.js` 导致 `LineNumberPlugin` 类型全部消失，以及外部工程无全局 CSS reset 时 `.code-viewer` `content-box` 溢出父容器遮挡下方按钮——这类问题只有全新临时工程 `pnpm install` + `tsc`/`vue-tsc` + `vite build` + 浏览器真实点击才能抓到。

## 三包（或双包）tgz `pnpm pack` 冒烟（对外安装消费验证必做）

外部工程验证未发布改动或离线消费时，用本地 tgz 让 Core 通过 override 被找到（已发布版本可直接 npm 安装）。步骤：

1. 先 `pnpm build:lib`（保证 Vue/React `dist` 里的 CSS 是从最新 Core `dist` 复制来的），再打包到 `/tmp` 临时目录（不留在包根目录）：
   ```bash
   mkdir -p /tmp/cv-pack-smoke
   pnpm --filter @belos-street/code-viewer-core pack --pack-destination /tmp/cv-pack-smoke
   pnpm --filter @belos-street/code-viewer pack --pack-destination /tmp/cv-pack-smoke
   # 需要验证 React 包时追加：
   pnpm --filter @belos-street/code-viewer-react pack --pack-destination /tmp/cv-pack-smoke
   ```
2. 解包检查两个 tgz 内 `package/package.json` 的 `"@belos-street/code-viewer-core": "workspace:*"` 已被 pnpm 重写为具体版本号，且包含 `dist` 与 `LICENSE`（若有）。
3. 在系统临时目录（如 `mktemp -d`）建全新最小 Vue 3 + Vite + TS 消费工程：
   - `package.json` 用 `"file:/tmp/.../belos-street-code-viewer-<实际版本>.tgz"`（注意 scoped 包名打包文件名形如 `belos-street-code-viewer-1.1.0.tgz`，不含 `@` 与 `/`）声明依赖（以及 vue、devDependencies typescript / vue-tsc / vite / @vitejs/plugin-vue）。若临时工程开启 `skipLibCheck: false` 严格校验包 `.d.ts`，测试夹具里的 `boxHeight: 'auto'` 字面量需用 `satisfies RawCodeLine[]` 保留字面量类型，避免被 TS  widen 成 `string`。
   - **必须在临时工程的 `pnpm-workspace.yaml` 写 overrides**（pnpm 12 忽略 `package.json` 的 `pnpm` 字段）：
     ```yaml
     overrides:
       '@belos-street/code-viewer-core': file:/绝对路径/belos-street-code-viewer-core-1.1.0.tgz
     ```
     若临时工程报构建脚本审批错误，同文件补 `allowBuilds: { esbuild: true }`。
   - `pnpm install` 后确认 Core 解析到本地 tgz 而不是 registry：pnpm 默认隔离 `node_modules` **不会把间接依赖 Core 软链到消费工程顶层 `node_modules/@belos-street/`**，且 macOS BSD `readlink` 不支持 `-f`。用 Node `createRequire` 从适配包目录解析最可靠：
     ```bash
     node -e "const fs=require('fs'),path=require('path'),{createRequire}=require('module');const a=fs.realpathSync('node_modules/@belos-street/code-viewer');const r=createRequire(path.join(a,'package.json'));const p=r.resolve('@belos-street/code-viewer-core/package.json');console.log(p, JSON.parse(fs.readFileSync(p,'utf8')).version);if(!p.includes('file+'))process.exit(1)" 
     ```
     （React 冒烟把适配包目录换成 `node_modules/@belos-street/code-viewer-react`。）
4. 写最小 SFC：挂载 `CodeViewer` + 4 个内置插件、两份 CSS（`style.css` 与 `plugin/style.css`）显式 import；测试：① 切换 `:code`、`:language`、`:theme`、`:size`；② 不装高亮插件时切换 18 套 `theme` 外壳变量仍生效；③ `code-click` / `scrollToLine` / `search` / `pluginManager` 调用类型检查。
5. 在临时工程依次跑通：`pnpm exec vue-tsc --noEmit`（Vue）或 `pnpm exec tsc --noEmit`（React）、`pnpm exec vite build`、浏览器挂载冒烟（断言 `.line-number`、`.token.keyword` 计算色、声明式盒子 `height: auto` 且与下一行无重叠、`code-click` 点击与 `ref` / `defineExpose` 句柄 `search` 可用、`list_console_messages` 无 error）。
   - React 临时工程若不开 `@vitejs/plugin-react`（减少依赖），Vite 8 直接用 `oxc: { jsx: { runtime: 'automatic' } }`。
   - TypeScript 6 严格 side-effect 导入检查：临时工程 `src/` 里放 `vite-env.d.ts`（`/// <reference types="vite/client" />`），否则 CSS `import '@belos-street/.../style.css'` 会报 TS2882（属于使用方 tsconfig 缺 Vite 环境类型，非包问题）。
   - 临时工程 HTML 加上 `<link rel="icon" href="data:,">` 可消除无 favicon 导致的 console 404 误报。
6. 冒烟完成后清理临时目录与后台 preview 服务进程（`lsof -ti tcp:<端口> | xargs -r kill`，不把 `.tgz` 留在包根目录）。

## 浏览器交互验收门禁（涉及 `src/` 或组件行为变更时）

- 自动化回归优先运行 Playwright E2E（`pnpm test:e2e:playground`，真实 WASM 用 `pnpm test:e2e:wasm`），覆盖 jsdom 无法验证的真实排版、`caretRangeFromPoint` 点击列与自动测高不重叠。
- 需要人工排查时使用 Chrome DevTools MCP（优先生产构建 preview 验证性能指标；dev 服务也确认能正常渲染）。
- 严格一次只发**一个**浏览器工具调用，禁止同一消息里并行发 `navigate_page` + `take_snapshot` 或 `click` + `evaluate_script`（会竞态读到旧 DOM 或拿错 uid）；`emulate` / `HMR` / 导航后旧 uid 失效，重新 `take_snapshot` 获取 uid。
- `evaluate_script` 的 `function` 里只写纯 JavaScript（不写 `as HTMLElement` 等 TS 语法），只读 DOM 与计算值，不用它代替真实 `click` / `fill` / `fill_form`。
- `<select>` 用 `fill` 时传**选项文本 label**（如 `'VS Code Dark'`）而非 value（`fill_form` 同理）；勾选框用 `'true'` / `'false'`。
- 375px 移动视口用 `emulate` 的 `viewport: '375x812x2,mobile,touch'` 模拟（窗口最小宽度限制下 `resize_page` 不一定能到 375），检查 `document.documentElement.scrollWidth <= window.innerWidth`；测完用 `emulate` `viewport: ''` 恢复。
- 收尾查 `list_console_messages` `types: ['error']` 必须为空。
