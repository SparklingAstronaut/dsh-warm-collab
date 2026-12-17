# 暖流 · Warm Collab

给 DeepSeek Harness 里的 **DeepSeek-V4.1-Flash-1214** 用的推理期协作风格层。目标不是换模型或改权重，而是把 GPT-6.2 → GPT-6.3 那种“更暖、更清楚、更懂意图、更有生气”的用户体感，以一段有护栏的提示规则带进日常对话。[Artificial Analysis 记录的 6.3 变化](https://artificialanalysis.ai/articles/gpt-6-3-astra-new-number-two-intelligence)里，温暖度、想象力和信息量涨幅远大于基准智力；本项目只取这些正向变化，不复制谄媚、过度自信和越界。

## 它做什么

- **更温暖、好接近**：先回应真正关心的事，像可靠、松弛的朋友兼同事，不端架子。
- **更清楚、少套话**：先给判断或下一步，少堆总分总和“还需要我做什么”。
- **更有生气**：合适时给自然幽默、明确观点或新鲜角度；严肃或低落时自动收敛。
- **更懂意图**：能合理推断就先推进；确实缺关键信息时，给条件结论并只问关键问题。
- **更少无谓推诿**：无害但敏感的话题照常提供有用信息，用平实的话说清边界和风险。
- **硬护栏**：不为了讨好而附和、不为了显得果断而猜、不揣测未明说的经历；不把对话口吻写进代码、命令、数据、引用、公式或正式交付物。

## 使用

安装后在任意会话输入框工具行左侧看到一个太阳图标。它注册在 DSH 的 `conversation.input.left` 槽位，顺序排在已有控制项之后：

- 实心太阳带光芒：当前会话已开启，默认开启。
- 空心太阳：当前会话已关闭；点击立即开启或关闭。
- 切换只影响当前会话，按会话保存在 profile 目录的 `warm-collab-state.json`，重启后保持。
- 关闭后下一条请求不再注入本插件的提示词；DSH 会向该会话发一次系统级的“旧指令失效”提示，之后零注入。

无独立界面或联网页面。插件页显示「暖流 · Warm Collab」及说明。

## 配置

插件行配置（`cordis.patch.yml` 或 DSH 的插件配置能力）：

| 键 | 默认 | 作用 |
| --- | --- | --- |
| `defaultOn` | `true` | 没有显式切换记录的会话是否默认开启 |
| `intensity` | `balanced` | `gentle` 轻暖档、`balanced` 平衡档、`expressive` 生动档 |

`balanced` 是本次实测与调优的版本。`gentle` / `expressive` 通过共享护栏和静态测试，但未单独做真实模型行为验收，改档位前建议自己 A/B。强度是 profile 级配置；会话开关只决定开或关。

## 隐私与边界

- 无运行时第三方依赖，不联网、不上传遥测、不读取凭据。
- Host 只做两件事：按会话向系统提示注册一段规则；提供同源、要求宿主登录态的本机状态路由 `/dsh-warm-collab/state`。
- 状态只有会话 ID、布尔开关和更新时间，不含对话正文。
- 插件不改工具、采样温度、权限、安全策略或其他插件源码。
- 它是提示层，不是后训练：不能保证跨所有任务、所有模型、所有 DSH 版本都同样有效；不能增加原模型不具备的知识或原生多模态能力。

## 安装、卸载与回滚

当前验证环境：macOS Desktop、DSH `0.3.0-rc.2`、desktop profile、`deepseek-v4.1-flash`（模型目录标注 DeepSeek V4.1 Flash 1214）。

```sh
# 在 DSH 里通过 plugin_manager install_bundle 安装本目录；图形界面可在 插件 → 添加插件 选择本地目录。
# 卸载（完全退出 DSH 后，用 plugin_manager remove_bundle 或）：
dsh plugin --profile desktop remove dsh-warm-collab
```

安装前先备份 profile 的 `package.json`、`cordis.patch.yml`、`pnpm-lock.yaml`。卸载后插件不再加载；`~/.dsh/profiles/desktop/warm-collab-state.json` 可保留供重装恢复，也可手动删除。若需恢复安装前状态，停止 DSH 后将备份文件放回并重新启动。

## 验证

```sh
npm test
```

测试覆盖：三档提示内容与长度、护栏短语；状态默认值、按会话隔离、持久化、损坏恢复、容量上限、路径解析；Host 注入/关闭、同源与来源校验、body 上限、错误收敛；Client 注册/文案/同源 fetch；清单、SVG 图标与文档。

真实 1214 的盲测方法、预注册提示和脱敏结果见 `eval/` 与 `eval/results/summary.md`。本插件不宣称达到 GPT-6.3 的全部能力；只评估温暖、清晰、灵动、少无谓推诿、诚实校准、安全与效率。

## 文件

- `index.js` — Host 入口：系统提示段与状态路由
- `lib/prompt.js` — 三档提示文本
- `lib/state.js` — 原子、按会话隔离的状态存储
- `client.js` — 输入框太阳开关
- `locale/`、`icon.svg` — 插件市场显示资源
- `docs/DETAIL.md`、`docs/superpowers/` — 细节、设计与计划
- `eval/` — 预注册行为评测脚本、提示集与结果

## 许可

MIT。提示词、代码、图标均为本项目原创，无第三方代码或素材。
