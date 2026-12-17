# 暖流 Warm Collab 实现计划

> 执行方式：Native，由当前会话直接按 TDD 实施，完成后做独立复核。

**Goal:** 交付可在 DSH 0.3.0-rc.2 desktop profile 使用、默认中档开启、会话级可关的本地行为风格插件。

**Architecture:** 无依赖 ESM Host 注册系统提示段并暴露受鉴权同源保护的状态路由；无构建 Client 通过模块加载器注册 composer 图标开关；状态按会话写入 profile sidecar。

**Tech Stack:** Node.js ESM、node:test、Cordis plugin API、DSH Client slot API、原生 `fetch`；行为验证用 OpenCode Go 的 1214 HTTP 接口。

**Spec:** `docs/superpowers/specs/2026-12-17-warm-collab-design.md`

## Global Constraints

- 目标 DSH：`0.3.0-rc.2`；模型：`deepseek-v4.1-flash`（catalog 名称 DeepSeek V4.1 Flash 1214）。
- 无运行时第三方依赖，不联网（仅测试脚本可选联网评测），不读取凭据（测试脚本由环境变量注入）。
- 只加系统提示，不改工具、采样、安全策略、用户其他配置。
- 当前 balanced 提示 1155 字符；确认集实测 prompt tokens 63 → 825（+762，含基础 system）。
- 会话关闭/卸载后不再注入任何风格文本。

## Review Focus

- 路由收到伪造 Origin、超大 body、非法 JSON、非法 sessionId 时拒绝，不污染状态文件。
- 状态文件缺失、损坏、部分会话为 false、未知会话回落到默认开启。
- 提示只在有 `session.id` 的 programmatic assembly 中注入；禁用或关闭返回空字符串。
- Client 在 Host 状态读取失败时显示可重试错误态，写入失败回滚并给出 live status。
- 行为评测防泄漏：盲化标签、记录原始输出、先判分后揭示映射；不从 pilot 输出挑样本。

### Task 1: 提示与状态纯函数

- [x] 写失败测试：`test/prompt.test.mjs`、`test/state.test.mjs`。
- [x] 实现 `lib/prompt.js`、`lib/state.js`。

### Task 2: Host 插件与路由

- [x] 写失败测试：`test/host.test.mjs`，覆盖默认/关闭/三档、空 session、路由校验与鉴权默认值。
- [x] 实现 `index.js`、`cordis.patch.yml`、`package.json`。

### Task 3: Client 开关、locale、图标

- [x] 写失败测试：`test/client.test.mjs` 与 `test/package.test.mjs`。
- [x] 实现 `client.js`、`locale/*.json`、`icon.svg`、README/DETAIL 文档。

### Task 4: 真实模型行为验证

- [x] 写预注册场景 `eval/prompts.json`（并经三轮：dev → heldout → confirmation）。
- [x] 跑 baseline/treatment 各一次，保存原始输出但不提交敏感数据。
- [x] 用独立模型盲评，汇总胜率/平局、输出 token、耗时、提示开销与硬门槛。结果：**未完全达标**，见 eval/README。

### Task 5: 安装到 desktop profile、真实 UI 验证与回滚

- [x] 先备份 profile 关键文件与 plugin 列表，留恢复命令。
- [x] 用 `plugin_manager install_bundle` 安装项目；确认 Host 加载、Client 注册按钮（cordis_inspect / CUA）。
- [x] 在真实会话验证默认开启、关闭、持久化；必要时回滚。
- [x] 完成交付审查与 doublecheck_report，报告安装/加载/实测/未验证项。
