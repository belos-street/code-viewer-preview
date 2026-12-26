---
name: code-viewer-adapter-patterns
description: 规范 Vue 薄适配层组件、hooks 渲染映射与事件暴露写法，并约束新框架适配层对齐契约。在修改 CodeViewer 组件、虚拟滚动 hook、renderLine 或新增 React 等适配层时使用。不用于 Core 纯函数实现。
---

# 框架适配层编写规范（Vue 当前 / React 对齐）

适配层职责只有一个：把 Core 的纯数据状态与 `LineViewModel` 翻译成当前框架的渲染树，并把 DOM 事件/尺寸翻译成 Core 调用。适配层不重新实现缓存、分词、插件 diff 或前缀和算法。

## Vue 薄壳组件结构（`packages/vue/src/code-viewer.vue`）

- **引擎创建**：`createCodeViewerEngine({ code: props.code, language: props.language, theme: props.theme, size: props.size, maxCacheSize: props.maxCacheSize })` 创建一次（setup 内单例）；用 `shallowRef(engine.getVersion())` 存版本号，`engine.subscribe` 回调里同步新版本号驱动重渲染。
- **props 同步**：5 个非立即 `watch`（code / language / theme / size / plugins）分别调 `engine.setXxx`。`props.code` 监听使用 Core 共用 `getCodeLinesSnapshot(props.code)` + `shallowEqualArray`（标量与引用快照数组，含 `line.id`、`line.content`、`meta.boxHeight`、`meta.boxEstimatedHeight`、`meta.boxData`、`meta.boxContent`、`meta.columnHighlights` 等字段），禁止 `deep: true` 深遍历含 VNode 的 `meta.boxContent`；`props.plugins` 监听用 `() => props.plugins.slice()` + `shallowEqualArray` 只比较元素引用（与 React 对齐，不做 deep 遍历）。初始插件在 `onMounted` 里 `await engine.setPlugins(props.plugins)` 完成后再 `engine.processVisibleLines(visibleLines.value)`，用 `initialPluginsReady` 标志挡住初始过程中的中间处理。
- **视图模型获取**：渲染时 `engine.getLineViewModel(line.id) ?? createBaseLineViewModel(line)` 传给 `renderLine`；未处理完异步插件前先用基础文本渲染，插件完成后 engine `notify` 自动触发重渲染。辅助函数里读取版本 ref 值确保渲染 effect 追踪到版本。
- **defineExpose 固定 5 项**：`{ pluginManager: engine.pluginManager, scrollToLine, search, updateLinesMeta, refresh }`，不得删减或改名；卸载时先 `unsubscribeEngine()` 再 `void engine.destroy()`。

## `render-line.ts` 渲染映射约定

保持与 Core 及其他未来框架适配层一致的 DOM 结构：

```text
div.view-line-content (style = vm.style)
├── span.line-number          （仅当 vm.lineNumber !== undefined）
└── div.line-content
    └── 由 Core splitLineContent(vm.content, vm.columnHighlights) 生成的连续文本片段：
        - 无高亮/无 token 属性的纯文本片段直接输出字符串
        - 其余映射为 span（key、class = token.className + 高亮时的 column-highlight、style = token.style 与高亮 style 合并、data-<kebab> = token.data[k]）
```

列高亮不再使用绝对定位 `left/width: Nch` 覆盖层（中文 / Tab / emoji 会错位），而是把 `.column-highlight` 作为文本流内联 span 包裹命中片段；`.column-highlight` 保持 `pointer-events: none`，点击仍由 `.line-content` 冒泡与 `code-click` 处理。修改映射时同步检查 CSS 类名是否仍存在于 Core `styles/*.css` 与各主题选择器中。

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

## 声明式行盒子与自动高度（Vue `#line-box` / React `renderBox`）

业务方传纯数据 `meta.boxData` 即可驱动行下方盒子，无需写 `h()` / `createElement`，也无需手算像素高度。Vue 与 React 共享 Core 同一套纯函数与测量入口：

- **Core 共用契约**（已在 Core 实现并单测）：
  - `LineBoxRenderProps = { line: CodeLine; meta: Partial<PluginMeta>; viewModel?: LineViewModel }`（Vue 插槽 props 与 React `renderBox` 入参同构）。
  - `shouldRenderLineBox(line, hasBoxRenderer)`：有 `boxContent` 或有 `boxData !== undefined` 必渲染；提供渲染器且显式写了 `boxHeight`（数字或 `'auto'`）也渲染。`isAutoBoxHeight(meta)` 判断自动高度：`boxHeight === 'auto'` 或有 `boxData` 且未给合法数字 `boxHeight`。
  - `getLineHeight(line, defaultHeight, measuredBoxHeight?)` 额外高度优先级：**显式固定数字 `boxHeight` > 实测 `measuredBoxHeight`（仅 auto 行） > 估算 `boxEstimatedHeight`（默认 `defaultHeight × 3`） > `boxHeightMultiplier`**。
  - `engine.setMeasuredBoxHeight(lineId, height)` / `getMeasuredBoxHeight(lineId)`：0.5px 死区去重后写 Map 并 `notify()`（bump version）；`setCode` 清理已不存在行的记录，`destroy` 清空。
- **Vue 薄壳实现要点**（已在 `code-viewer.vue` 落地，改动时保持这些不变量）：
  - 用 `const slots = defineSlots<{ 'line-box'?: (props: LineBoxRenderProps) => unknown }>()` 声明插槽；`.line-box` 用 `shouldRenderLineBox(line, Boolean(slots['line-box']))` 控制 `v-if`；内部 `line.meta?.boxContent` 存在渲染节点，否则 `<slot name="line-box" ...>`。
  - `useVirtualScroll` 必须传 `getItemHeight: (line, defaultHeight) => getLineHeight(line, defaultHeight, engine.getMeasuredBoxHeight(line.id))`（内部读取 `engineVersion`），这样行 `top` / 总高 / 占位统一走前缀和。
  - 自动行 `.line-box` style 返回 `{ height: 'auto' }`（Core CSS 已给 `.line-box` `flex-shrink: 0`），代码行 `renderLine` 结果用 `cloneVNode` 追加 `{ height: lineHeight + 'px', flexShrink: 0 }` 防止首帧估算高度时挤压代码行。
  - DOM 测量封装在 `hooks/use-line-box-measure.ts`：按 lineId 缓存稳定函数 ref 防止每次渲染 unobserve/observe 抖动，`ResizeObserver` 监听尺寸、只上报 `> 0` 高度（跳过 jsdom 0 与 `display:none`），无 RO 时 `onUpdated` 兜底重测，`onBeforeUnmount` `disconnect()` 并清 Map。禁止把 `getBoundingClientRect` 写进 Core。
  - `getCodeLinesSnapshot`（Core 共用）浅快照必须包含 `meta.boxHeight`、`meta.boxEstimatedHeight`、`meta.boxData`（引用比较），保证 `boxData` 数组替换触发 `setCode`，同时仍禁止深遍历 VNode。

## React 薄壳实现要点（`packages/react` 已落地，改动时保持）与未来新框架契约

`packages/react`（`@belos-street/code-viewer-react`）已实现并通过单测、tgz 安装冒烟与跨框架 DOM 对照测试（文件全 kebab-case：`code-viewer.tsx` / `render-line.tsx` / `click-payload.ts` / `hooks/*`）。维护时遵守：

- **StrictMode 生命周期**：引擎用 `useState(() => createCodeViewerEngine(...))` 每实例创建一次；挂载 `useEffect` cleanup 用 `mountCountRef` 计数 + `queueMicrotask` 延迟 `engine.destroy()`（计数 `> 0` 说明是 StrictMode 模拟卸载重挂载则取消销毁），`setPlugins` 初始 Promise 回调带 `cancelled` 守卫。绝不把裸 `engine.destroy()` 直接放在同步 cleanup 里。
- **`processVisibleLines` 非幂等**：Core 该方法每次都会 `runProcess()`，严禁放在依赖 `version` 或无 deps 的 effect 里。只在 `visibleIdsKey`（可见行 id 拼接）变化且 `initialReadyRef.current === true` 时调用。
- **props 同步**：用无依赖数组 effect + `prevPropsRef` 浅比较（`code` 用 Core 共用 `getCodeLinesSnapshot`，`plugins` 用 Core `shallowEqualArray` 按元素引用比较）触发 `setCode`/`setLanguage`/`setTheme`/`setSize`/`setPlugins`，更新前先把快照写回 `prevPropsRef`，天然避免循环，也不会因动态 `code.length` 变化触发 React 依赖数组长度警告。
- **其余对齐规则**（包配置 / `useSyncExternalStore` / DOM class / `renderBox` 与测高 / 5 项句柄）见下方清单。下方清单同样适用于新增 Svelte 等其他框架适配层：

**包与薄壳清单**：

1. **包与 CSS**：`dependencies` 为 `@belos-street/code-viewer-core: workspace:*`，`peerDependencies` 为 `react`（与 `react-dom`）；入口 `index`（导出组件并 re-export core 公共 API，不 re-export 内置插件到根）与 `plugin` / `plugins` / `tokenizer` 子路径转发 core 对应子路径；两份 CSS 从 Core 复制。目录与文件名用 kebab-case（如 `code-viewer.tsx` 或 `code-viewer.ts`）。
2. **组件状态**：内部 `useMemo(() => createCodeViewerEngine(initialOptions), [])` + `useSyncExternalStore(engine.subscribe, engine.getVersion)`（Core 的 `subscribe` / `getVersion` 是箭头函数属性已绑定 this，可直接传入）；`useEffect` 同步 props 到 `engine.setXxx` 与 `engine.processVisibleLines(visibleLines)`；卸载 effect cleanup 调 `engine.destroy()`（注意 StrictMode 双挂载下引擎生命周期设计）。Props 中的 `code` / `plugins` 数组按引用比较同步（用 ref 存最新 props 避免数组引用不稳导致每次渲染全量 `setCode`）。
3. **DOM、样式与声明式行盒子一致性**：渲染出的标签、class（含 `.line-box`）、`data-line-id`、`data-theme`、行内 style 必须与 Vue 版一致（CSS 零修改复用）。
   - 提供 `renderBox?: (props: LineBoxRenderProps) => ReactNode` prop；用 Core `shouldRenderLineBox(line, Boolean(renderBox))` 与 `isAutoBoxHeight` 判断，`.line-box` 里先判断 `meta.boxContent`（ReactNode 直接渲染），否则调用 `renderBox?.({ line, meta: line.meta ?? {}, viewModel })`，业务方直接返回 JSX（无需 `React.createElement`）。
   - `offsets` 用 `computeOffsets(codeLines, defaultHeight, (line, dh) => getLineHeight(line, dh, engine.getMeasuredBoxHeight(line.id)))` 计算。
   - 自动盒子测量放在 `useLayoutEffect`（首帧绘制前测量防闪动）+ `ResizeObserver`（或 ref 回调测量 + effect 清理），回调里调 `engine.setMeasuredBoxHeight(lineId, el.getBoundingClientRect().height)`；`setMeasuredBoxHeight` 触发 engine version 变化，经 `useSyncExternalStore` 自动驱动重算 offsets，无需额外 `useState` 镜像测量 Map。渲染 `renderBox` 前把最新 `renderBox` 函数存进 ref 避免闭包过期。
4. **事件与命令式句柄**：props 事件名用 `onCodeClick?: (payload: CodeClickPayload) => void`（同一 `CodeClickPayload`，点击列号逻辑复用 `click-payload` 同思路纯函数但放在 React 包内）；`forwardRef` + `useImperativeHandle` 暴露与 Vue 完全一致的 5 项（`pluginManager`、`scrollToLine`、`search`、`updateLinesMeta`、`refresh`）。
5. **验收**：DOM 结构/class/文本对照测试 + 声明式 `renderBox` 自动测高单测 + pack tgz 临时 React 工程 `tsc` 与 `vite build` + 挂载渲染冒烟。
