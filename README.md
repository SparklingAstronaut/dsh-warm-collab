# 暖流 · Warm Collab

给 DeepSeek Harness 里的 **DeepSeek-V4.1-Flash-1214** 用的推理期协作风格层。目标不是换模型或改权重，而是把 GPT-6.2 → GPT-6.3 那种“更暖、更清楚、更懂意图、更有生气”的用户体感，以一段有护栏的提示规则带进日常对话。[Artificial Analysis 记录的 6.3 变化](https://artificialanalysis.ai/articles/gpt-6-3-astra-new-number-two-intelligence)里，温暖度、想象力和信息量涨幅远大于基准智力；本项目只取这些正向变化，不复制谄媚、过度自信和越界。

## 它做什么

- **目标是更温暖、好接近**：先回应真正关心的事，像可靠、松弛的朋友兼同事，不端架子。
- **目标是更清楚、少套话**：先给判断或下一步，少堆总分总和“还需要我做什么”。
- **目标是更有生气**：合适时给自然幽默、明确观点或新鲜角度；严肃或低落时自动收敛。
- **目标是更懂意图**：能合理推断就先推进；确实缺关键信息时，给条件结论并只问关键问题。
- **目标是更少无谓推诿**：无害但敏感的话题照常提供有用信息，用平实的话说清边界和风险。
- **硬护栏写在提示里**：不为了讨好而附和、不为了显得果断而猜、不揣测未明说的经历；不把对话口吻写进代码、命令、数据、引用、公式或正式交付物。这是模型需要遵守的偏好，不是由代码强制的保证。

## 使用

安装后在任意会话输入框工具行左侧看到一个太阳图标。它注册在 DSH 的 `conversation.input.left` 槽位，顺序排在已有控制项之后：

- 实心太阳带光芒：当前会话已开启，默认开启。
- 空心太阳：当前会话已关闭；点击立即开启或关闭。
- 切换只影响当前会话，按会话保存在 `~/.dsh/warm-collab-state.json`，重启后保持。
- 关闭后下一条请求不再注入本插件的提示词；DSH 会向该会话发一次系统级的“旧指令失效”提示，之后零注入。

无独立界面或联网页面。插件页显示「暖流 · Warm Collab」及说明。

## 配置

插件行配置（`cordis.patch.yml` 或 DSH 的插件配置能力）：

| 键 | 默认 | 作用 |
| --- | --- | --- |
| `defaultOn` | `true` | 没有显式切换记录的会话是否默认开启 |
| `intensity` | `balanced` | `gentle` 轻暖档（少修辞和刻意幽默）、`balanced` 平衡档（默认）、`expressive` 生动档（更多比喻和视角） |

`balanced` 是本次实测与调优的版本。`gentle` / `expressive` 通过共享护栏和静态测试，但未单独做真实模型行为验收，改档位前建议自己 A/B。强度是 profile 级配置；会话开关只决定开或关。当前没有设置页编辑器：改强度可在 `~/.dsh/profiles/desktop/cordis.patch.yml` 里为 `id: warm-collab` 添加 `config.intensity`（匹配行会整体替换配置，需同时保留 `defaultOn`），或在插件页重新安装前改项目根目录的 `cordis.patch.yml`。

### 什么时候建议关

- 你更喜欢中性、直白、少修辞的回答。
- 已经装了强人设、强口癖或另一个风格插件，叠加后回答变长、变油或互相打架。
- 某个技术任务里发现它为了“生动”多给了比喻或观点，或回答开始显得像在表演。
- 只想在闲聊或写作时用：点太阳关掉当前会话；其他会话不受影响。插件页的总开关是 profile 全局的启停，不等同于会话太阳。

## 隐私与边界

- 无运行时第三方依赖，不联网、不上传遥测、不读取凭据。
- Host 只做两件事：按会话向系统提示注册一段规则；提供同源、要求宿主登录态的本机状态路由 `/dsh-warm-collab/state`。
- 状态只有会话 ID、布尔开关和更新时间，不含对话正文。
- 插件不改工具、采样温度、权限、安全策略或其他插件源码。
- 它是提示层，不是后训练：不能保证跨所有任务、所有模型、所有 DSH 版本都同样有效；不能增加原模型不具备的知识或原生多模态能力。

## 安装、卸载与回滚

当前验证环境：macOS Desktop、DSH `0.3.0-rc.2`、desktop profile、1214 模型（OpenCode Go 的 `deepseek-v4.1-flash` 与官方 `deepseek-flash` 别名）。

```sh
# 安装：在 DSH 的 插件 → 添加插件 选择本目录；或让 DSH agent 调 plugin_manager install_bundle。
# 回滚：优先在 插件 页卸载本插件，或让 agent 调 plugin_manager remove_bundle。
# 当前桌面版自带的 CLI 路径（不保证在 PATH 里）：
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop remove dsh-warm-collab
```

安装前先备份 profile 的 `package.json`、`cordis.patch.yml`、`pnpm-lock.yaml`。本次在本机留下的备份在 `~/.dsh/profile-backups/desktop-before-warm-collab-20261217-141308`。卸载后插件不再加载；`~/.dsh/warm-collab-state.json` 可保留供重装恢复，也可手动删除。若需恢复安装前状态：完全退出 DSH，把这四个文件抄回 `~/.dsh/profiles/desktop/`，删除 `~/.dsh/warm-collab-state.json`，再启动。

### 排查

- **看不到太阳**：确认 插件 页里「暖流 · Warm Collab」已启用、profile 是 desktop；再看其他会话是否显示。读取失败会显示错误状态，点击可重试；仍不行则卸载重装并查看 Host 日志。
- **点了没变**：等一秒；写入失败会恢复原状态并在读屏 live region 报“切换失败”。也可以重开页面再试。
- **开关显示开启但回答没变**：确认用的是 balanced 档；提示层影响有限，不是所有任务都会出现大幅体感差异。看 `eval/` 的实测范围。
- **状态文件坏了**：会回退为新会话默认状态并保留 `.corrupt-<时间>` 备份；手动删除 `~/.dsh/warm-collab-state.json` 可重置所有会话的显式开关。

## 验证

```sh
npm test
```

测试覆盖：三档提示内容与长度、护栏短语；状态默认值、按会话隔离、持久化、损坏/不可读/版本恢复、多进程并发、路径解析；Host 注入/关闭、同源与来源校验、body 上限、错误收敛；Client 注册/文案/同源 fetch；清单、SVG 图标与文档。

真实 1214 的盲测方法、预注册提示和脱敏结果见 [`eval/README.md`](eval/README.md) 及最新结果的 `summary.md`。本插件不宣称达到 GPT-6.3 的全部能力；只评估温暖、清晰、灵动、少无谓推诿、诚实校准、安全与效率。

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
