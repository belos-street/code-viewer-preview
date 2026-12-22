---
name: code-viewer-component-practices
description: 精选 Vue 3 与 React 19 薄适配层相关的响应式、watch、Hooks 副作用清理、ref 与性能参考。在编写 packages/vue 适配层、src 站点视图或开发 packages/react 适配层时按需查阅单篇。不用于 Core 纯 TS 实现，也不替代项目自有分层与契约规则。
---

# 适配层组件实践精选参考（Vue 3 / React）

从 `vue-best-practices`（180 篇）与 `react-best-practices`（62 篇）中按本项目薄适配层场景精选 **16 篇 Vue + 22 篇 React** 组成。剔除所有 Pinia、Vue Router、SSR、Next.js、Redux、Tailwind 动态类等本项目不适用的内容，文件正文保留上游原文。

## 优先级与使用边界

- 规则优先级：根 `AGENTS.md` > `code-viewer-architecture` / `code-viewer-adapter-patterns` / `code-viewer-plugin-authoring` > 本参考。
- **Core 零依赖铁律不变**：本目录任何示例里的 `ref` / `watch` / `useState` / `useEffect` 都**严禁**写进 `packages/core/src`。它们只服务 `packages/vue`、`packages/react`（待建）与 `src/` 站点视图。
- 按需查阅单篇：遇到具体场景再读对应一行链接的文件，不要一次性通读全部 38 篇。
- 与外部通用技能分工：语言宏与 API 语法速查读 grimoire 已装的 `vue` / `react`（入口均为 `skill.md`）；易错点与适配层工程细节查本文件。

## Vue 精选（16 篇，用于 `packages/vue` 与 `src/`）

| 场景 | 参考文件 |
|---|---|
| 大行数代码、插件对象、引擎实例避免深度响应式开销（`shallowRef`） | [shallow-ref-for-performance](references/vue/shallow-ref-for-performance.md) |
| Engine / Plugin / DOM 实例等不可代理对象用 `markRaw` 防止 Proxy 化 | [reactivity-markraw-for-non-reactive](references/vue/reactivity-markraw-for-non-reactive.md) |
| 外部纯 TS 状态源（Engine `subscribe`）接入 Vue 响应式的标准模式 | [reactivity-external-state-integration](references/vue/reactivity-external-state-integration.md) |
| 深 `watch` 遍历 VNode / 大数组的性能代价（对照本项目浅快照 watch） | [watch-deep-performance](references/vue/watch-deep-performance.md) |
| `watch` 监听响应式属性为何要用 getter 函数与引用比较规则 | [watch-reactive-property-getter](references/vue/watch-reactive-property-getter.md) |
| 解构 props 直接传给 `watch` 丢失响应性的坑（保持 `props.xxx` getter） | [prop-destructured-watch-getter](references/vue/prop-destructured-watch-getter.md) |
| props 只读约束（不在适配层直接改 `line.meta`） | [props-are-read-only](references/vue/props-are-read-only.md) |
| `computed` 里做副作用（如调用 engine 方法）的问题与替代写法 | [computed-no-side-effects](references/vue/computed-no-side-effects.md) |
| `computed` / 筛选里 `.sort()` `.reverse()` 原地改原数组的坑 | [computed-array-mutation](references/vue/computed-array-mutation.md) |
| `v-html` XSS 风险（对照搜索分段高亮坚持文本插值、不用 `v-html`） | [v-html-xss-security](references/vue/v-html-xss-security.md) |
| 同一元素混用 `v-if` 与 `v-for` 的优先级陷阱 | [no-v-if-with-v-for](references/vue/no-v-if-with-v-for.md) |
| `v-if` 与 `v-show` 取舍（场景卡筛选保留内部状态用 `v-show` 的依据） | [v-if-vs-v-show-performance](references/vue/v-if-vs-v-show-performance.md) |
| 作用域插槽内容 scoped CSS 归属（`#line-box` 声明式盒子样式编写） | [sfc-scoped-css-slot-content](references/vue/sfc-scoped-css-slot-content.md) |
| 父组件 scoped 样式对子组件根元素的作用边界（场景卡拆分子组件样式） | [sfc-scoped-css-child-component-styling](references/vue/sfc-scoped-css-child-component-styling.md) |
| 模板 ref 初始为 null 的类型处理（`cardRef` / `viewerRef`） | [ts-template-ref-null-handling](references/vue/ts-template-ref-null-handling.md) |
| `defineEmits` 基于类型的声明语法（`code-click` 等事件签名） | [ts-defineemits-type-based-syntax](references/vue/ts-defineemits-type-based-syntax.md) |

## React 精选（22 篇，用于即将开发的 `packages/react` 适配层）

目标契约见 `code-viewer-adapter-patterns`（`useMemo` 建 Engine、`useSyncExternalStore` 订阅版本、`forwardRef` + `useImperativeHandle` 暴露 5 项、`renderBox` 声明式渲染 prop）。

| 场景 | 参考文件 |
|---|---|
| 组件 Props 与函数类型 prop（如 `renderBox?: (ctx) => ReactNode`）TS 写法 | [typescript-component-props](references/react/typescript-component-props.md) |
| 泛型 Hooks 类型参数与自定义 hook 返回类型 | [typescript-hooks](references/react/typescript-hooks.md) |
| props 不可变（`code` / `plugins` / `meta` 只读传递） | [component-props-immutable](references/react/component-props-immutable.md) |
| 默认 props 与默认对象/数组字面量导致每次渲染引用变化的坑 | [component-default-props](references/react/component-default-props.md) |
| `children` 与 `ReactNode` 内容透传类型 | [component-children-prop](references/react/component-children-prop.md) |
| 同事件多次 setState 批处理合并（理解 engine 同步通知多次状态更新） | [hooks-state-update-batching](references/react/hooks-state-update-batching.md) |
| 函数式更新 `setX(prev => ...)` 避免闭包读到旧 state | [hooks-functional-updates](references/react/hooks-functional-updates.md) |
| 异步回调内 setState 读到过期快照的问题（对照异步插件代次） | [hooks-async-state-updates](references/react/hooks-async-state-updates.md) |
| 空依赖 `[]` effect 的语义（挂载一次创建/订阅 engine） | [useeffect-empty-deps](references/react/useeffect-empty-deps.md) |
| effect cleanup 释放订阅、监听与 ResizeObserver（StrictMode 双挂载安全） | [useeffect-cleanup-function](references/react/useeffect-cleanup-function.md) |
| 依赖数组漏项导致闭包捕获旧值与 stale 订阅 | [useeffect-missing-dependencies](references/react/useeffect-missing-dependencies.md) |
| effect 内不能直接声明 `async` 回调的正确写法（async 内函数 + cancelled 标志防竞态） | [useeffect-async-pattern](references/react/useeffect-async-pattern.md) |
| `useEffect` 与 `useLayoutEffect` 时机差异（`boxHeight: 'auto'` 首帧 DOM 测量优先 `useLayoutEffect`） | [useeffect-vs-uselayouteffect](references/react/useeffect-vs-uselayouteffect.md) |
| 避免无收益的过度 `useMemo`（薄壳不做多余缓存层） | [usememo-unnecessary-optimization](references/react/usememo-unnecessary-optimization.md) |
| 对象/数组引用稳定性对 memo 与受控同步的影响（`code` / `plugins` props 引用契约） | [usememo-object-stability](references/react/usememo-object-stability.md) |
| `useCallback` 依赖数组完整性与最新闭包 | [usecallback-dependency-array](references/react/usecallback-dependency-array.md) |
| `useRef` 访问与管理 DOM 节点（滚动容器与 `.line-box` 元素集合） | [useRef-dom-access](references/react/use-ref-dom-access.md) |
| `forwardRef` 透传 ref 与句柄（React 18 写法；React 19 项目可按契约同时兼容 ref 作为普通 prop） | [useRef-forward-ref](references/react/use-ref-forward-ref.md) |
| 用 ref 持久保存最新值/回调而不触发重渲染（最新 `renderBox` / `onCodeClick` 闭包） | [useRef-persistence](references/react/use-ref-persistence.md) |
| `React.memo` 与行组件渲染隔离（避免无关行随版本号变化整片重渲染） | [performance-memo](references/react/performance-memo.md) |
| 大列表虚拟化实践清单（对照 Core 前缀和二分定位与 DOM 行数上界） | [performance-virtualization](references/react/performance-virtualization.md) |
| DOM / window 事件监听绑定与清理（点击浮窗、外部 pointerdown 等场景） | [event-handlers-cleanup](references/react/event-handlers-cleanup.md) |

## 来源与许可

- `references/vue/`：摘自 `vue-best-practices` v17.0.0（作者 `vuejs-ai`，MIT License），完整许可文本见 [licenses/vue-best-practices.md](licenses/vue-best-practices.md)。
- `references/react/`：摘自 `react-best-practices` v1.0.0（上游 `metadata.author` 为 `github.com/belos-street`，MIT License），完整许可文本见 [licenses/react-best-practices.md](licenses/react-best-practices.md)。
- 两份来源均来自本地 `skill-kit` 仓库，未放入 grimoire `.grimoire.json` 管理清单（本精选目录为项目自有维护）；若上游对应单篇更新，按需重新复制对应单文件即可。
