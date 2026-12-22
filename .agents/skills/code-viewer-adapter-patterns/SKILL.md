---
name: code-viewer-adapter-patterns
description: 规范 Vue 薄适配层组件、hooks 渲染映射与事件暴露写法，并约束新框架适配层对齐契约。在修改 CodeViewer 组件、虚拟滚动 hook、renderLine 或新增 React 等适配层时使用。不用于 Core 纯函数实现。
---

# 框架适配层编写规范（Vue 当前 / React 对齐）

适配层职责只有一个：把 Core 的纯数据状态与 `LineViewModel` 翻译成当前框架的渲染树，并把 DOM 事件/尺寸翻译成 Core 调用。适配层不重新实现缓存、分词、插件 diff 或前缀和算法。

## Vue 薄壳组件结构（`packages/vue/src/code-viewer.vue`）

- **引擎创建**：`createCodeViewerEngine({ code: props.code, language: props.language, theme: props.theme, size: props.size })` 创建一次（setup 内单例）；用 `shallowRef(engine.getVersion())` 存版本号，`engine.subscribe` 回调里同步新版本号驱动重渲染。
- **props 同步**：5 个非立即 `watch`（code / language / theme / size / plugins）分别调 `engine.setXxx`。`props.code` 监听使用**标量与引用快照数组**（遍历读取 `line.id`、`line.content`、`meta.boxHeight`、`meta.boxContent`、`meta.columnHighlights` 等字段返回 `unknown[]`），禁止 `deep: true` 深遍历含 VNode 的 `meta.boxContent`（大文件盒子会被深度遍历拖慢）。初始插件在 `onMounted` 里 `await engine.setPlugins(props.plugins)` 完成后再 `engine.processVisibleLines(visibleLines.value)`，用 `initialPluginsReady` 标志挡住初始过程中的中间处理。
- **视图模型获取**：渲染时 `engine.getLineViewModel(line.id) ?? createBaseLineViewModel(line)` 传给 `renderLine`；未处理完异步插件前先用基础文本渲染，插件完成后 engine `notify` 自动触发重渲染。辅助函数里读取版本 ref 值确保渲染 effect 追踪到版本。
- **defineExpose 固定 5 项**：`{ pluginManager: engine.pluginManager, scrollToLine, search, updateLinesMeta, refresh }`，不得删减或改名；卸载时先 `unsubscribeEngine()` 再 `void engine.destroy()`。

## `render-line.ts` 渲染映射约定

保持与 Core 及其他未来框架适配层一致的 DOM 结构：

```text
div.view-line-content (style = vm.style)
├── span.line-number          （仅当 vm.lineNumber !== undefined）
└── div.line-content
    ├── span.column-highlight × N （style: left = startColumn + 'ch', width = (endColumn - startColumn) + 'ch', ...item.style）
    └── 行内容：string 直接文本；Token[] 映射为 span（key、class = token.className、style = token.style、data-<kebab> = token.data[k]）
```

修改映射时同步检查 CSS 类名是否仍存在于 Core `styles/*.css` 与各主题选择器中。

## DOM hooks 编写规则（`packages/vue/src/hooks/`）

- `use-item-size.ts`：`MaybeRefOrGetter<CodeItemSize>` + `toValue` + Core `CODE_SIZE_MAP` 的 `computed`，不自行复制尺寸表。
- `use-virtual-scroll.ts`：`items` / `itemHeight` 支持 `MaybeRefOrGetter` + `toValue`；`offsets` 用 Core `computeOffsets` 计算；返回字段固定为 `visibleLines, totalHeight, scrollTop, scrollToLine, getLinePosition, getLineStyle, getBoxStyle`。
- 事件与资源清理：
  - `scroll` 监听用 rAF 合并（有挂起 rAF 时不重复 schedule，不采用取消重排导致连续滚动饿死）。
  - `onMounted` 时把 `containerRef.value` 捕获到局部变量 `containerEl`；`onUnmounted` 用该捕获引用 `removeEventListener`、`resizeObserver.disconnect()`、`cancelAnimationFrame`（卸载时 `containerRef.value` 可能已置空）。
  - `ResizeObserver` 使用前检查 `typeof ResizeObserver !== 'undefined'`，无 observer 时回退监听 window resize。
  - `scrollToLine` 使用 Core `getScrollTopForLine`，`behavior` 根据 `window.matchMedia?.('(prefers-reduced-motion: reduce)').matches` 选 `'auto'` 或 `'smooth'`。

## 点击事件 `code-click` 约定

- 点击列号与坐标换算放在 `packages/vue/src/click-payload.ts`（`createCodeClickPayload`）这类独立纯函数模块中，SFC 只写 `handleContentClick` 转发 `emit('code-click', payload)`，保证逻辑可脱离挂载单测。
- 只在 `.line-content` 内部触发；用 `document.caretRangeFromPoint`（回退 `caretPositionFromPoint`）+ `Range.selectNodeContents(lineContentEl)` / `setEnd` 求字符列；`matchedRange` 优先取 `LineViewModel.columnHighlights`（含插件合并结果），其次 `line.meta?.columnHighlights`；`meta` 原样透传。
- payload 保持纯数据（不要把 `MouseEvent` 放进 Core `CodeClickPayload`），供 `position: fixed` 浮窗直接消费 `position.x/y`。

## 新增其他框架适配层（React v1.1 规划契约）检查清单

新增包 `packages/react`（`@belos-street/code-viewer-react`）时按此对齐：

1. **包与 CSS**：`dependencies` 为 `@belos-street/code-viewer-core: workspace:*`，`peerDependencies` 为 `react`（与 `react-dom`）；入口 `index`（导出组件并 re-export core 公共 API，不 re-export 内置插件到根）与 `plugin` / `plugins` / `tokenizer` 子路径转发 core 对应子路径；两份 CSS 从 Core 复制。
2. **组件状态**：内部 `useMemo(() => createCodeViewerEngine(initialOptions), [])` + `useSyncExternalStore(engine.subscribe, engine.getVersion)`（Core 的这两个方法是箭头函数属性，已绑定 this 可直接传入）；`useEffect` 同步 props 到 `engine.setXxx` 与 `engine.processVisibleLines(visibleLines)`；卸载 effect cleanup 调 `engine.destroy()`。
3. **DOM 与样式一致性**：渲染出的标签、class、`data-line-id`、`data-theme`、行内 style（left/width ch、height/lineHeight px）必须与 Vue 版一致（CSS 才能零修改复用）；行盒子 ReactNode 通过 `meta.boxContent`（React 中即 ReactNode）或可选 `renderBox` prop 渲染。
4. **事件与命令式句柄**：props 事件名用 `onCodeClick?: (payload: CodeClickPayload) => void`（同一 `CodeClickPayload`）；`forwardRef` + `useImperativeHandle` 暴露与 Vue 完全一致的 5 项（`pluginManager`、`scrollToLine`、`search`、`updateLinesMeta`、`refresh`）。
5. **验收**：DOM 结构/class/文本对照测试 + pack tgz 临时 React 工程 `tsc` 与 `vite build` + 挂载渲染冒烟。
