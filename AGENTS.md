# code-viewer 项目 Agent 指南

> 所有命令默认在**项目根目录** `/Users/belos/code/personal/code-viewer-preview` 下执行。
> 当前状态：**v1.2.0 已正式发布（GitHub Release）** —— Core / Vue / React 三包家族锁步 `1.2.0`，annotated tag `v1.2.0` 与 GitHub Release <https://github.com/belos-street/code-viewer-preview/releases/tag/v1.2.0> 已发布（npm 最新发布版本仍为 `1.1.0`，`1.2.0` 未发布 npm），线上 Pages <https://belos-street.github.io/code-viewer-preview/> 已自动部署并通过验收；远端 CI 与 Pages 全绿。后续版本变更、推送、新 tag / Release / npm 发布仍需用户明确确认。Core `/plugins` 提供 `createWasmSyntaxHighlightPlugin` / `loadCoderMateWasm`，Playground **默认使用 coder-mate WASM**（语言下拉与预设覆盖 17 种语言、18 套主题，加载失败/缺失自动降级本地 JS 并展示状态与原因；WASM 分块按需分词通过 `codeToTokensChunk` 跨块传递 FSM 状态，默认每块 100 行 + 块级 LRU 与独立状态链，10k / 50k 压测仍保持真实 WASM，远距离跳转先乐观渲染、前驱状态确认后自动校正）；`pnpm sync:wasm` 从同级 `../coder-mate-core` 生成被忽略的 `public/wasm/`，`.wasm` 与 `wasm_exec.js` 不入库，CI 不依赖 WASM；Pages 工作流构建前 checkout coder-mate-core（固定提交）并用 setup-go 执行 `pnpm sync:wasm` 部署 WASM，缺失时仍自动降级本地 JS。

## 概述

本仓库正在从 v0.1 单包 Vue 组件演进为「框架无关 Core + 薄框架适配层」的 Monorepo 组件库：

- `@belos-street/code-viewer-core`（`packages/core`）：纯 TypeScript、零框架依赖（禁止引入 `vue` / `react` / `pinia`），包含类型契约、Headless `Engine`、`LineProcessor`（行视图模型 LRU 缓存与失效，默认 4096 行，支持 `maxCacheSize`）、`PluginManager`、前缀和虚拟滚动纯函数、`splitLineContent`（列高亮文本流切分）、`getCodeLinesSnapshot` / `shallowEqualArray`（适配层共用快照比较）、分词器与行缓存、4 个内置插件、coder-mate WASM 高亮插件工厂（`createWasmSyntaxHighlightPlugin` / `loadCoderMateWasm`，经 `/plugins` 转发给 Vue / React）、搜索与两份 CSS。
- `@belos-street/code-viewer`（`packages/vue`）：Vue 3 薄适配层，包含 `code-viewer.vue`、订阅 `engine.subscribe` 驱动渲染、`render-line.ts`、`click-payload.ts`、DOM 事件与 `code-click` 组装、DOM hooks；转发 Core 公共导出与插件/分词子路径。
- `@belos-street/code-viewer-react`（`packages/react`）：React 18/19 薄适配层（已随 1.1.0 发布到 npm），包含 `code-viewer.tsx`（`useSyncExternalStore` 订阅版本、`forwardRef` + `useImperativeHandle` 暴露同名 5 项）、`render-line.tsx` JSX 映射、`click-payload.ts`、DOM hooks、`renderBox` 声明式行盒子与自动测高；`react` 与 `react-dom` 仅作 `peerDependencies`。契约见 `code-viewer-adapter-patterns`。
- `src/`：Playground 站点（不是发布包的一部分）。采用「真实源码样例 `samples/` + 场景注册表 `scenarios/` + 纯函数夹具 `fixtures/` + 通用组件 `components/` + 四分区视图 `views/`」数据驱动结构，旧 `src/example/` 与 `src/code-examples/` 已删除，不要恢复。

## 环境自检与 Bootstrap（首次接手或环境异常时按序执行）

### 自检 1 · Node 与 pnpm 版本

```bash
node -v
pnpm -v
```

- 要求 Node `^22.22.2 || ^24.15.0 || >=26.0.0`（当前本机为 Node 24.20），pnpm `12.3.4`（`package.json` 的 `packageManager` 已锁定）。
- 若 pnpm 缺失或版本过低：优先使用 `corepack enable && corepack prepare pnpm@12.3.4 --activate`；失败则提示用户安装 Node 24 LTS + pnpm 12，勿全局改装其他包管理器锁文件（禁止生成 `package-lock.json` / `yarn.lock`）。

### 自检 2 · 安装依赖（注意 pnpm 12 规则）

```bash
pnpm install --frozen-lockfile
```

pnpm 12 在本仓库的三条硬规则（踩过坑，必须遵守）：

1. 构建脚本审批写在 `pnpm-workspace.yaml` 的 `allowBuilds: { esbuild: true }`，`package.json` 里的 `pnpm` 字段已被 pnpm 12 废弃忽略。
2. 依赖 `overrides` 必须写在 `pnpm-workspace.yaml`（例如本地 `pnpm pack` 冒烟工程里的 `overrides` 指向本地 core tgz），不要写进临时工程的 `package.json` 的 `pnpm` 字段（实测触发 registry 404）。
3. 新装发布时间很近的包若被供应链冷却期拦截，按需在 `pnpm-workspace.yaml` 的 `minimumReleaseAgeExclude` 精确放行具体包版本（参考现有 `eslint-plugin-vue@10.14.0`），不要全局关闭冷却保护。
4. 改 `package.json` 依赖请用 `pnpm add` / `pnpm remove` 串行执行，**绝不与并行 `Edit`/`Write` 同时修改 `package.json`**（会互相覆盖）。在根与包子包同时安装同一个带 peer 依赖的包（如 `@testing-library/react`）曾触发根 importer 写入无 peer 后缀版本导致根链接悬空——因此 `@testing-library/react` 只装在 `packages/react` 的 `devDependencies` 中（跨框架对照测试放在 `packages/react/src/__tests__/` 内借用根已装的 `vue` / `@vue/test-utils`，根不装 React）。修改依赖后若报 `ERR_PNPM_OUTDATED_LOCKFILE`，先 `pnpm install --lockfile-only` 再 `pnpm install`。

### 自检 3 · 快速冒烟

```bash
pnpm type-check
pnpm test:unit --run
```

两项退出码均为 0 即环境可用。

## 仓库命令速查

| 目的 | 命令 | 注意 |
|---|---|---|
| 类型检查（根 + 三包） | `pnpm type-check` | 根 `vue-tsc --build`（排除 `packages/react` 由根检查）+ 各包 `tsc` / `vue-tsc`（React 测试由 `packages/react` 自带 `tsc` 严格检查） |
| Lint | `pnpm lint` | 脚本自带 `--fix` 会改文件；只读检查用 `pnpm exec eslint .` |
| 单测 | `pnpm test:unit --run` | Vitest 5 + jsdom，配置含 `vitest.setup.ts` |
| 单测 + Core 覆盖率门禁 | `pnpm test:coverage` | `@vitest/coverage-v8` 按 `include` 统计 `packages/core/src` 全部源文件（含未导入文件），阈值语句/行 ≥90%、分支 ≥85%、函数 ≥95%（高于 70% 底线）；`fsModuleCache: false` 防脏缓存串模块图 |
| Playwright E2E（无 WASM） | `pnpm test:e2e:playground` | 先 `pnpm build` 再启动 `vite preview` 跑 `e2e/playground.spec.ts`：50k 滚动、自动测高不重叠、中文/Tab/emoji 列高亮对齐、`code-click`、WASM 404 降级；首次需 `pnpm exec playwright install chromium` |
| Playwright E2E（真实 WASM） | `pnpm test:e2e:wasm` | 需要 `public/wasm/coder-mate.wasm` 与 `wasm_exec.js`（先 `pnpm sync:wasm`），跑 `e2e/wasm-highlight.spec.ts`；无产物时该用例 skip |
| 浏览器性能基准 | `pnpm bench:browser` | 先 `pnpm build`，Playwright 驱动 1k / 10k / 50k 固定步长滚动，输出 `benchmark-results/bench-browser.{json,md}`，只记录数据不设阈值 |
| 构建库产物 | `pnpm build:lib` | 先 Core 再 Vue 再 React；各自 `vite build` + `tsc/vue-tsc` emit d.ts（React/Vue 复制 Core 两份 CSS） |
| 构建站点 | `pnpm build` | `type-check && vite build`，产物根 `dist/`（Pages 用，不入库）；`base` 默认 `/code-viewer-preview/`，可用 `BASE_URL=/ pnpm build` 覆盖为根路径 |
| 本地开发服务 | `pnpm dev` | 端口 5173，`base` 为 `/code-viewer-preview/`，访问 `http://localhost:5173/code-viewer-preview/` |
| 本地生产预览 | `pnpm preview` | 默认端口 4173，访问路径同样带 `/code-viewer-preview/` |
| 同步 coder-mate WASM 产物（可选） | `pnpm sync:wasm` | 从同级 `../coder-mate-core`（可用 `--core` / `CODER_MATE_CORE_DIR` 覆盖）编译 `coder-mate.wasm` 并复制匹配 Go 工具链的 `wasm_exec.js` 到 `public/wasm/`；生成物已 gitignore 不入库，CI 不依赖；Pages 工作流构建前会 checkout coder-mate-core（固定提交）+ setup-go 1.26.1 并执行本脚本；Playground 默认引擎为 coder-mate WASM，缺失/加载失败时自动降级本地 JS |

注意：删除源文件后若 `vue-tsc --build` 报 `TS6053` 找不到已删除文件，是 `node_modules/.tmp/*.tsbuildinfo` 增量缓存残留，删除该目录下 `.tsbuildinfo` 后重跑即可。

CI 与 Pages 约定（`.github/workflows/`）：

- `ci.yml`（PR、`main` 推送、手动触发）：Node `22.22.2` + pnpm `12.3.4`，`verify` job 依次跑 `pnpm install --frozen-lockfile` → `pnpm type-check` → `pnpm exec eslint .`（**CI 禁跑带 `--fix` 的 `pnpm lint`**）→ `pnpm test:coverage` → `pnpm build:lib` → `pnpm build`；`e2e` job 安装 Chromium 跑 `pnpm test:e2e:playground`（不依赖 Go / WASM）；`e2e-wasm` job 仅在 `main` 推送、手动触发或 PR 带 `wasm-e2e` label 时运行，checkout `coder-mate-core` 固定提交 + Go 1.26.1 + `pnpm sync:wasm` 后跑 `pnpm test:e2e:wasm`；`benchmark` job 仅在非 PR 事件运行，构建后跑 `pnpm bench:browser`，上传 `benchmark-results/` artifact 并把 Markdown 写入 job summary（不卡阈值）。
- `pages.yml`（`main` 推送、手动触发）：直接上传 `pnpm build` 产出的根 `dist/` 部署 Pages（权限 `pages: write` + `id-token: write`），`base` 取仓库变量 `PAGES_BASE_URL`（默认 `/code-viewer-preview/`，自定义域名设 `/`）。旧 `scripts/build-docs.mjs` 与 `build:docs` / `preview:docs` 已删除，不要恢复，`docs/` 不入库。该工作流在 `pnpm build` 前会 checkout `belos-street/coder-mate-core`（固定提交 SHA）、通过 `actions/setup-go@v6` 安装 Go `1.26.1`（与 `wasm_exec.js` 匹配）+ 执行 `pnpm sync:wasm --core ./coder-mate-core`，把 WASM 产物随 `dist/wasm/` 一起部署，线上默认引擎即真实 WASM；`ci.yml` 不依赖 Go / WASM。升级 coder-mate-core 导出或 Go 版本时需同步更新 `pages.yml` 中固定的 SHA / Go 版本；本地缺 WASM 产物时仍自动降级本地 JS。
- 发布边界：版本升级、`git push`、打 tag、GitHub Release 或 npm 发布均为独立动作，必须按用户明确指令逐项确认后执行。`1.0.0`、`1.1.0` 与 `1.2.0` 均已按用户确认完成 GitHub Release（`1.1.0` 同时完成 npm 三包发布；`1.2.0` 未发布 npm）；后续版本与发布动作仍须单独确认。

## 架构铁律（违反即返工）

1. **Core 纯净性**：`packages/core/src` 任何文件（含测试以外的运行时代码）不得 import `vue`、`react`、`pinia`，不得依赖 DOM API（`window` / `document`）。纯数据进、纯数据出；DOM `Range` 计算、事件坐标、`MouseEvent` 处理只放在框架适配层。WASM 高亮加载器（`plugins/wasm-syntax-highlight.ts`）只使用标准全局能力 `globalThis` / `fetch` / `WebAssembly` / `new Function`（执行 `wasm_exec.js`），不触碰 DOM，因此保留在 Core 并经 `/plugins` 同时供 Vue 与 React 复用；测试通过注入 `loader` / `loadWasmExec` / `fetchImpl` 覆盖，不依赖真实 `.wasm` 二进制。
2. **依赖方向单向**：`core` 不依赖任何其他包 → `vue` 依赖 `core`（`vue` 为 peerDependency）、`react` 依赖 `core`（`react` / `react-dom` 为 peerDependency）→ `src/` Playground 依赖包名导入（经根 Vite alias / tsconfig paths 映射到源码）。禁止 `vue` 或 `react` 反向 import 根 `src/`，禁止 `src/` 深层相对路径 import 包内部文件；`packages/react` 运行时代码严禁 import Vue（跨框架 DOM 对照测试仅放在 `src/__tests__/cross-adapter.spec.tsx`，且 `tsconfig.build.json` 已排除 `src/**/__tests__/**`）。
3. **子路径导出同步与声明文件避坑**：新增包导出子路径时，必须同时改：包的 `vite.config.ts` `lib.entry`、包的 `package.json` `exports`（`types` 指向实际生成的 `.d.ts` 文件名，注意源码文件名与入口 key 可能不同）、根 `vite.config.ts` alias 与根 `tsconfig.app.json` paths（若 `packages/vue` 本地类型检查引用则还要改 `packages/vue/tsconfig.json` paths，含自身包名各子路径映射到 `./src/*` 源码，严禁依赖未构建的 `dist/*.d.ts` 导致干净 clone 未跑 `build:lib` 时 `pnpm type-check` 报错），并补 `exports.spec.ts` 断言。各包 `tsconfig.build.json` 必须显式 `"paths": {}`（覆盖开发 tsconfig 指向 `../core/src` 的 paths，否则 tsc emit 会把 Core 源码拉进 `rootDir` 报 TS6059）。Core `src/plugin.ts` 必须转发 `./plugins-entry` 与 `./tokenizer-entry`，不能写 `./plugins` 或 `./tokenizer`（否则 `dist` 下同名 `plugins.js` / `tokenizer.js` 会被 TS 解析进 `.d.ts` 抢走相对路径导致丢导出类型，tgz 冒烟必炸）；`src/` 目录严禁残留编译出的 `.d.ts` 文件（门禁会检查）。
4. **样式显式引入**：JS/TS 运行时代码不 import CSS；使用者显式引入 `style.css` 和 `plugin/style.css`。主题配色走 CSS 变量（外壳 `--code-viewer-*` 与 token `--xxx-color`），切换 `theme` 只换 `data-theme` 不重新分词。
5. **DOM class 与数据契约稳定**：保持既有 DOM class（`code-viewer`、`code-viewer-content`、`view-scroll-placeholder`、`view-lines`、`view-line`（带 `data-line-id`）、`view-line-content`、`line-number`、`line-content`、`line-box`、`column-highlight`）与 `LineViewModel` 字段不变；列高亮由 Core `splitLineContent` 切分文本流渲染为内联 `.column-highlight` span（不再用绝对定位 `ch` 覆盖层），`.column-highlight` 仍设 `pointer-events: none`，点击交互一律走 `.line-content` 冒泡或 `code-click`。声明式行盒子统一用 `meta.boxData` + Vue `#line-box` 插槽 / React `renderBox`（入参均为 Core `LineBoxRenderProps`），自动高度走 Core `getLineHeight` 实测参数与 `engine.setMeasuredBoxHeight`（DOM 测量只在适配层）。
6. **Sample 隔离**：`src/samples/**` 是演示用的真实源码文本（含故意缺陷代码），已通过 `tsconfig.app.json` exclude 与 eslint `globalIgnores` 排除，只准用 `import.meta.glob(..., { query: '?raw' })` 作为文本读取，禁止当成模块 import 执行或手写逐个 import。

## Skill 列表（技能文件统一存放在 `.agents/skills/`，入口为 `SKILL.md` 或 `skill.md`，按下方表格链接读取）

目录采用跨工具通用的 `.agents/skills/`（与 grimoire 默认安装目录一致），通过根 `AGENTS.md` 统一路由加载。项目自有技能入口为 `SKILL.md`，通过 grimoire 安装的外部技能入口以表中链接的 `skill.md` 或 `SKILL.md` 为准；外部技能约定与本文件冲突时以本 `AGENTS.md` 为准。

| Skill 名称 | 文件路径 | 用途 |
|---|---|---|
| `code-viewer-architecture` | `.agents/skills/code-viewer-architecture/SKILL.md` | 分层边界、模块放置决策、子路径导出新增流程 |
| `code-viewer-plugin-authoring` | `.agents/skills/code-viewer-plugin-authoring/SKILL.md` | 自定义插件、container 合并、缓存失效、WASM/分词注入、SAST/SCA 插件模式 |
| `code-viewer-adapter-patterns` | `.agents/skills/code-viewer-adapter-patterns/SKILL.md` | Vue 薄壳组件、hooks、render-line、事件与 expose 规范及 React 适配层对齐契约 |
| `code-viewer-release-gate` | `.agents/skills/code-viewer-release-gate/SKILL.md` | 出口检查脚本 `verify-gate.mjs`、Core 纯净性、`pnpm pack` 双 tgz 冒烟流程 |
| `belos-street`（grimoire 外部技能） | `.agents/skills/belos-street/skill.md` | 个人编码习惯总纲索引：TS 严格度与 `as` 纪律、LLM 编码边界、8 维 review、10 维项目评测（必须先读下方覆盖规则） |
| `vue`（grimoire 外部技能） | `.agents/skills/vue/skill.md` | Vue 3.5 `<script setup>` 宏、响应式与内置组件（Teleport / Transition 等）参考，仅用于 `packages/vue` 与 `src/` |
| `react`（grimoire 外部技能） | `.agents/skills/react/skill.md` | React 19 Hooks（含 `useSyncExternalStore`）、组件模式与 ref / Portal 参考，用于 React 适配层开发与契约评审 |
| `code-viewer-component-practices` | `.agents/skills/code-viewer-component-practices/SKILL.md` | 从 `vue-best-practices` / `react-best-practices` 精选的 16 篇 Vue + 22 篇 React 薄适配层避坑参考（按需查单篇，保留 MIT 许可） |

`belos-street` 与 `vue` 由 `@belos-street/grimoire`（源码在 `../skill-kit`）以 copy 模式安装，安装清单位于 `.agents/skills/.grimoire.json`（随仓库入库，换机器后本地副本仍完整可用）。用 grimoire CLI 查看或同步时，把 `PYTHONPATH` 指向 `skill-kit` 仓库根目录后执行 `python3 -m grimoire status --to .agents/skills` / `sync --to .agents/skills`（不加 `--force`，保护本地修改）。项目自有的 5 个 `code-viewer-*` 不在 grimoire 清单内，`status` 显示为 `untracked` 属正常，`sync` 不会改动它们。

### 外部通用 skill 适用边界与本项目覆盖规则（优先级：根 `AGENTS.md` > 项目自有 `code-viewer-*` skill > 外部 skill）

外部 skill 是跨项目通用参考，与本项目硬约束冲突时一律按以下规则执行，**禁止**按外部 skill 默认建议改造本仓库：

1. **包管理器与运行时（覆盖 `belos-street` 的 `bun-project-conventions.md`）**：只用 Node（满足 `engines`）+ `pnpm 12.3.4`，命令写 `pnpm ...`；忽略文中的 `bun run`、`bun install`、Bun API 与「换用 Bun 工程」建议。
2. **Lint 与格式化工具链（覆盖 `code-style.md`）**：沿用本仓库 ESLint 10 flat config + `@vue/eslint-config-prettier`（非写入验收命令为 `pnpm exec eslint .`）；不换装 `oxlint` / `oxfmt`，不按 80 列宽全仓重排格式。代码基础风格（单引号、无分号、无尾逗号、2 空格）与现有文件保持一致即可。
3. **目录分层（覆盖 `code-organization.md`；命名与 `naming-conventions.md` 一致采用 kebab-case）**：
   - 文件与目录命名直接遵循 `belos-street` 的 **kebab-case** 规范（全仓库源码、组件 `.vue`、目录统一 kebab-case，唯一例外见下方「编码与测试约定」）。
   - 分层结构遵循上方「架构铁律」（Core / Vue 分包、`samples` / `scenarios` / `fixtures` / `views`），不套用 `code-organization.md` 面向 `pages` / `router` / `stores(Pinia)` 的后台业务应用目录模板。
4. **状态与路由边界（补充 `vue`、`react` 等 skill 示例）**：本仓库不使用 Pinia（Core 禁止任何框架依赖，Vue 包也不依赖 Pinia）和 Vue Router（站点视图由 URL query 自管理）。外部 skill 示例里出现的 `defineStore` / `createRouter` / `Redux` 不要落地进本项目；`vue` skill 与 `code-viewer-component-practices` 的 Vue 篇只用于 `packages/vue` 与 `src/`，`react` skill 与精选 React 篇只用于 React 适配层与 React 契约评审，**禁止**把 `ref` / `computed` / `watch` 或 React Hooks 引入 `packages/core/src`。`code-viewer-component-practices` 由项目自有维护，不在 grimoire 清单内。
5. **Git 分支与推送（覆盖 `git-workflow.md`）**：只在当前本地分支（`main`）做本地原子提交，显式路径 `git add -A -- <明确文件>`，提交说明沿用 `<type>(<scope>): 中文描述`；**绝不**执行 `git push`、`git pull --rebase`、`git rebase` 或新建 `dev` / `feature/*` 分支。只吸收其「提交前 `git diff` 自查、精确暂存、密钥与 `.env` 不进库」原则。
6. **错误处理、校验与依赖边界（覆盖 `error-handling.md`、`typescript-strictness.md` 的 zod 示例）**：
   - Core / Vue 是发布组件库，**禁止**为校验或日志引入 `zod`、logger 库等任何新增运行时依赖；边界校验用纯函数与类型谓词（`typeof` / `in` / `Array.isArray`）即可。
   - 库对调用方约定的**显式降级返回值**（如剪贴板不可用返回 `false`、DOM Range 失败回退行尾、`code-click` 兜底基础视图模型）属于正常契约分支，**不算「静默吞错」**，不要因此添加 `console.error` 污染使用方控制台。
   - 「不静默吞错」约束用于新增 Node 脚本、门禁脚本与无法恢复的程序错误（脚本失败必须非零退出，Promise 不得裸奔产生 unhandled rejection）；插件异常处理遵循 `code-viewer-plugin-authoring` 既有契约。
   - TS 严格度方向可直接采用：禁 `as unknown as X` 双重断言、`import type` 导入纯类型、`unknown` 优先于 `any`、单文件 `as` 过多时先改进类型收窄（AGENTS 既有的 DOM 事件目标等边界断言除外）。
7. **测试与改动范围（参考 `testing-philosophy.md`、`llm-coding-guidelines.md`）**：采用 AAA、「测试行为而非实现」、最小实现与外科式改动（不顺手改无关代码/格式/既有死代码）；**不**为凑 70:20:10 比例硬写 E2E，测试位置与 `@vitest/eslint-plugin` 规则仍按本文件「编码与测试约定」执行。
8. **软链接说明**：`belos-street/reference/llm-coding-guidelines.md` 末尾指向 `superpowers` 的 2 个 Related 链接是跨包可选阅读，本项目未安装 `superpowers`，忽略即可。

## 场景与 Skill 对应关系

| 你要做什么 | 先读哪个 Skill |
|---|---|
| 决定某段逻辑放 `core` 还是 `vue` 还是 `src/`；新增包导出子路径；讨论 React 包目录结构 | `code-viewer-architecture` |
| 写新插件、改高亮/tokenizer、接 WASM 分词、做缺陷标注卡片或 SAST/SCA 展示插件 | `code-viewer-plugin-authoring` |
| 改 `code-viewer.vue`、写/改 hooks、改 `render-line.ts`、调整 `code-click` 或 defineExpose、实现 React 适配层 | `code-viewer-adapter-patterns` |
| 提交前跑门禁、验证构建产物、验证包导出与 README 契约、做 tgz 安装冒烟 | `code-viewer-release-gate` |
| 写/改 `.vue` SFC 宏、`defineModel`、响应式细节或 `Teleport` 等内置组件（仅在 `packages/vue` 与 `src/`） | `code-viewer-adapter-patterns` + `vue`（补充宏与 API 细节，服从 Core 纯净铁律） |
| Vue `watch`/`computed` 性能与陷阱、浅快照、scoped CSS 插槽样式归属（`packages/vue` 与 `src/`） | `code-viewer-component-practices`（Vue 部分，按需读对应单篇） |
| 开发/评审 React 适配层（`packages/react`）、`useSyncExternalStore` / Hooks 副作用清理 / ref 句柄 | `code-viewer-adapter-patterns`（React 契约）+ `react` + `code-viewer-component-practices`（React 部分） |
| 做仓库级 10 维水平评测、按 8 维做提交前代码 review、审查 TS 类型收窄与 `as` 纪律、检查重构是否超范围 | `belos-street`（按 `skill.md` 表格只读对应单篇，并严格遵守上方覆盖规则） |

## 编码与测试约定

- **语言与风格**：代码注释、提交说明、面向用户文档用中文（标识符与 API 名保持英文）；UI 文案与文档不使用 emoji（除非用户明确要求）。代码风格遵循 ESLint 9/10 flat config（无需手动跑 Prettier 覆盖风格，运行 `pnpm lint` 即可）。
- **文件与目录命名（统一 kebab-case）**：源码文件、`.vue` 组件文件、测试文件与目录一律使用 kebab-case（如 `src/components/scenario-card.vue`、`src/views/playground-view.vue`、`line-processor.ts`）。代码内 import 变量与模板组件标签仍用 PascalCase（`import ScenarioCard from './scenario-card.vue'` + `<ScenarioCard />`），但 **import 路径字符串的文件名部分必须与磁盘/git 文件名大小写逐字一致**（macOS 默认大小写不敏感会掩盖 `./app.vue` 指向 `App.vue` 这类错误，Linux CI 会报 TS2307；根组件已统一为 `src/app.vue`）。标准例外：元文件（`README.md`、`README.en.md`、`AGENTS.md`、`LICENSE`）、skill 规范入口 `SKILL.md`（grimoire 外部技能的 `skill.md` 保持原样）、以及 `src/samples/**` 真实源码样例（遵循各自语言生态命名，如 Java public class 必须同名 `JobQueue.java`）。
- **可读性优先于技巧**：使用显式命名的中间变量，不写多层嵌套三元、复杂链式调用或一行塞多个副作用的表达式；模板 `:prop` 不写多层条件三元（拆成 computed 或独立子组件）。最小实现，不提前造假想需求的抽象层与配置项。
- **类型与 `as` 纪律**：TS strict；`as` 只用于 DOM 事件目标、浏览器新 API 兼容或明确的边界收窄；优先 `type` 收窄函数、`Partial` / `Record` 与泛型约束。避免用 `any` 绕过公共类型设计（`PluginMeta` 等显式声明 `[key: string]: any` 的扩展点除外）。
- **不过度防御**：内部契约保证的数据不做层层兜底；只在系统边界（用户输入、正则构造、文件上传、WASM 外部输入）做必要校验。异步插件处理必须考虑代次失效与 `destroy` 后不再写入。
- **测试约定**：
  - 位置：`packages/*/src/__tests__/*.spec.ts` 或 `src/**/__tests__/*.spec.ts`（与 vitest include、tsconfig.vitest、eslint vitest 规则一致）。
  - 断言行为（调用次数、DOM 文本/class/属性、前缀和数值），不硬编码比较 VNode 内部结构，不设易受机器负载影响的毫秒级「快慢」阈值（性能只打印记录并断言上界如 DOM 行数有界）。
  - 遵守 `@vitest/eslint-plugin` recommended：每个 `it` 内直接有 `expect`，不在 `if` / `try` / `.then` 条件分支里写 `expect`，不留 debug 日志。
  - SFC `<script setup>` 内的展示代码字符串若含 `</script>` 字面量必须写成 `<\/script>`，否则 SFC 编译器会提前闭合脚本块。
- **文件操作**：删除文件优先使用 DeleteFile 工具；不要用 shell 随意删用户未要求删的文件。

## Git 与提交边界

- **不 push**：默认只做本地 commit，绝不 `git push`（除非用户明确说推送）。不 amend 已有提交、不 force 操作、不改写历史。
- **按逻辑分批提交**：阶段收尾全部出口检查通过后再提交；用 `git reset -q` 清空暂存区后，逐批 `git add -A -- <明确文件路径>` 再 `git commit`，禁止 `git add -A` 不带路径一把梭。
- **不主动提交的内容**：
  - `.trae-html-share-packages/`、本地临时打包 `.tgz`、根 `dist/`、各包 `dist/`、`coverage/` 覆盖率报告（均已 ignore 或属本地产物）。
  - 本机临时测试脚本、截图临时目录放在 `/tmp` 或工作区外并清理干净，不留在仓库里。
- 若工作区已有用户未提交改动，先 `git status --short` 识别并避开，不要回滚或顺手提交别人的改动。

## 阶段验收与浏览器实测规范

1. 出口命令在根目录依次执行并保留真实输出：
   ```bash
   pnpm type-check
   pnpm lint
   pnpm test:unit --run
   pnpm build:lib
   pnpm build   # P2 及以后涉及站点改动时必须加跑
   pnpm test:e2e:playground   # 涉及页面 / 真实浏览器行为时
   ```
2. 也可直接运行确定性门禁脚本（含 Core 纯净性与 exports 文件检查）：
   ```bash
   node .agents/skills/code-viewer-release-gate/scripts/verify-gate.mjs --site
   ```
3. 涉及页面或交互改动时，优先跑 Playwright E2E（`pnpm test:e2e:playground` / 有 WASM 产物时 `pnpm test:e2e:wasm`）；需要人工核对时再用真实浏览器（Chrome DevTools MCP）验证后再删旧文件或宣告完成：桌面与 375px 移动视口无页面横向溢出（`document.documentElement.scrollWidth <= window.innerWidth`）、所有表单控件有 `<label>` 或 `aria-label`、交互结果有 DOM 证据、`list_console_messages` 无 error。注意每次只发一条浏览器工具调用（并行读写同一页会竞态），`evaluate_script` 里只写纯 JS 不写 TS `as` 断言，只用于读取检查。
4. 完成后记录真实命令输出、测试数、耗时/基准、commit hash 与浏览器证据（写入对应文档或提交/发布说明）。
