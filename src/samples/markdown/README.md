# 任务队列服务

一个轻量的后台任务队列示例，用于演示 **coder-mate WASM** 的多语言高亮与 *Markdown* 样式。

## 特性

- 支持并发消费与失败重试
- 提供 `deadLetter` 死信队列
- 内置任务指标与链路追踪

## 快速开始

1. 安装依赖：`pnpm install`
2. 启动服务：`pnpm dev`
3. 提交任务：`curl -X POST /api/jobs -d '{"id":"demo"}'`

## 目录结构

```text
src/
  queue/
    producer.ts
    consumer.ts
  metrics/
    reporter.ts
```

> 提示：生产环境请开启持久化与监控告警。

更多文档见 [设计说明](https://example.com/docs/queue)。
