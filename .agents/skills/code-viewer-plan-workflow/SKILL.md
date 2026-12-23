---
name: code-viewer-plan-workflow
description: 按 upgrade_plan 阶段计划推进开发、门禁确认、实测记录回填与本地分批提交。在开始新阶段、编写或执行升级计划、回填验收结果或做阶段提交时使用。不用于无计划的单行小修。
---

# 升级计划推进与阶段提交规范

以 `upgrade/v1.0/upgrade_plan.md` 作为阶段范围、契约与验收状态的唯一事实来源（根 `README.md` 是面向使用者的说明文档，不当作内部阶段计划）。完成 v1.0 计划外的大项增补时，在计划文末追加新章节（如 `## 10`、`## 11`）而不是悄悄改已归档的实测历史。

## 阶段执行顺序（严格执行）

1. **读计划与现状**：先读 `upgrade_plan.md` 的目标章节、前置门禁、文件清单、提交批次与测试计划，再 `git status --short` 和 `git log --oneline -5` 确认基线与未提交改动。若工作区有他人/上次遗留未提交改动，先识别，不随意回滚。
2. **前置门禁检查**：
   - 若计划写明「先输出信息架构 / 视觉 / 方案并等用户确认」（如 V1-P2 前置门禁）：先输出简明方案（布局/分区、设计 token、交互细节）并用 `AskUserQuestion` 让用户确认后再写业务代码。用户只说「开始某阶段」不等于跳过了计划明示的方案确认门禁，但可在提问中提供「确认方案直接做完」选项减少往返。
   - 技术栈依赖升级若属于独立步骤，单独验证与提交，不和业务特性混在一堆 commit 里。
3. **先小步落地契约，再扩展实现**：公共类型、事件 payload、子路径先定下来写进代码，再写实现与适配，避免上下游返工。每完成一个模块先跑局部 `type-check` 与相关单测（`pnpm test:unit --run <路径>`）及早纠偏。
4. **全量出口验证**：阶段范围代码写完后，按 `.agents/skills/code-viewer-release-gate/SKILL.md` 跑全量出口检查（`verify-gate.mjs --site` 已内含 type-check、非写入 eslint、`test:coverage`（含 Core 覆盖率阈值）、build:lib 与 build）与浏览器实测。任何一项不过都先修好再提交，不要在红灯状态下「先提交再说」。
5. **清理与删除门禁**：计划要求「浏览器验收通过后删除旧目录/文件」的，必须确认：新页面已接管且无引用（grep 验证）、浏览器实测通过，然后再用 DeleteFile 工具删除。删除大批文件后若 `vue-tsc --build` 报 TS6053，清 `node_modules/.tmp/*.tsbuildinfo` 再复跑检查。
6. **本地分批提交**：按下节规则提交后，把 commit hash、真实命令输出摘要、测试文件数/用例数、基准与浏览器实测证据写回 `upgrade_plan.md`，并勾选对应 checkbox（`- [ ]` 改为 `- [x]`），同步更新文件顶部状态行。

## 本地分批 commit 规范

- 默认**只本地 commit，绝不 push**。不 `git commit --amend`、不 rebase、不 reset 已提交历史（工作区未提交的 `git reset -q` 只用于清空暂存区是可以的）。
- **P4 远端与发布动作单独授权**：V1-P4 的「纯本地工程收口」只包含覆盖率门禁、CI / Pages 工作流文件、中英文文档与旧 `build-docs.mjs` 清理。`git push`、版本升 `1.0.0`（含 React 是否同步锁步）、打 `v1.0.0` tag、创建 GitHub Release、npm publish 均属于远端/发布副作用，必须等用户明确确认后单独执行，不得混入本地收口 commit 或自动顺带做掉。
- 严格按计划在 `提交批次` 里写好的顺序与 commit message 分批提交；若某文件跨两个主题，按「让每个批次内聚、主题名与内容相符」归类，必要时在 commit body 第二段（多个 `-m`）补充说明，不随意改用户已确认的标题。
- 每批提交用显式路径暂存：

```bash
git reset -q
git add -A -- path/to/a.ts path/to/b.vue
git commit -m "feat(core): 明确的中文提交标题"
```

- 提交前确认：
  - `dist/`、`node_modules/`、`.tgz`、临时测试文件没有混入。
  - `.trae-html-share-packages/` 等本地产物不主动提交（若被外部工具自动提交过，不回滚历史，后续也不再碰它）。
  - `AGENTS.md` 与 `.agents/skills/**` 属于项目工程协作配置，可以在专门的 `chore:` 提交中入库；`upgrade/v1.0/upgrade_plan.md` 默认不混入代码 commit（只有用户明确要求把 plan 文档提交入库时才单独 commit）。
  - 若发现 `upgrade_plan.md` 已被外部工具纳入 git 跟踪而显示 `M`，代码 commit 里依然不要 `git add` 它，保持其修改留在工作区即可。

## 实测记录回填格式（写进对应阶段小节）

每条记录都要有可核对的事实，避免只写「已通过」三个字：

- **提交列表**：hash + 完整提交标题，注明「未 push」。
- **出口命令**：每条命令退出码与关键输出摘要（测试文件数 / 用例数 / Duration、各入口 gzip/原始体积、Vite 构建耗时）。
- **基准数据**：粘贴真实 benchmark 输出（如 10k buildOffsets、二分查询耗时、最大切片长度），注明计时段不含断言开销、不设脆弱毫秒阈值。
- **浏览器证据**：实际页面 URL（本地 dev `http://localhost:5173/code-viewer-preview/` 与 preview 区分），做了哪些点击/输入/切换动作、观察到的 DOM 数值或文案（如行列号、区间 `[20, 30)`、DOM 行数上界）、375px `scrollWidth` 是否等于 `innerWidth`、console error 是否为 0。
- **遇到的问题与修复**（可选但有价值）：阶段执行中真实发现并修掉的 bug 或性能瓶颈写一两句根因与修法，方便后续 Agent 不重蹈覆辙（例如增量 tsbuildinfo 缓存、textarea 塞 50k 行导致光栅化慢所以压测只让预览承载全量数据）。
