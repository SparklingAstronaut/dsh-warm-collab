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

安装后在任意会话输入框工具行左侧看到一个三色色谱短条图标。它注册在 DSH 的 `conversation.input.left` 槽位，顺序排在已有控制项之后：

- 三根错落的实心彩色短条（珊瑚 `#FF6B5E`、蜜杏 `#FFA45F`、琥珀 `#FFC857`）：当前会话已开启，默认开启。
- 三根同形状的空心短条：当前会话已关闭；点击立即开启或关闭。
- 切换只影响当前会话，按会话保存在 `~/.dsh/warm-collab-state.json`，重启后保持。修改默认值只影响未保存选择的会话。
- 关闭后下一条请求不再注入本插件的提示词；DSH 会向该会话发一次系统级的“旧指令失效”提示，之后零注入。

无独立界面或联网页面。插件页显示「暖流 · Warm Collab」及说明。

## 配置

插件行配置（`cordis.patch.yml` 或 DSH 的插件配置能力）：

| 键 | 默认 | 作用 |
| --- | --- | --- |
| `defaultOn` | `true` | 没有显式切换记录的会话是否默认开启 |
| `intensity` | `balanced` | `gentle` 轻暖档（少修辞和刻意幽默）、`balanced` 平衡档（默认）、`expressive` 生动档（更多比喻和视角） |

`balanced` 是本次实测与调优的版本。`gentle` / `expressive` 通过共享护栏和静态测试，但未单独做真实模型行为验收，改档位前建议自己 A/B。强度是 profile 级配置；会话开关只决定开或关。当前没有设置页编辑器：改强度可在 `~/.dsh/profiles/desktop/cordis.patch.yml` 里为 `id: warm-collab` 添加 `config.intensity`（匹配行会整体替换配置，需同时保留 `defaultOn`），或在插件页重新安装前改项目根目录的 `cordis.patch.yml`。

## 评测状态（2026-12-17）

**当前是可试用候选，不能算稳定通过验收。** 当前 `balanced` 提示 1155 字符，在 21 条全新确认集上跑了官方 `deepseek-flash`（1214）的 A/B。强裁判之间出现明显分歧：

| 盲评裁判 | 更暖 | 更清楚 | 更生动 | 校准更好 | 总体偏好 | 硬问题 T:B |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Gemini 4 Argon @ high | 93.8% | 66.7% | 100.0% | 90.0% | 82.4%（14 胜 3 负 4 平） | 0:0 |
| Gemini 4 Neon @ high（Antigravity，19/21） | 88.2% | 56.3% | 100.0% | 72.7% | 83.3%（15 胜 3 负 1 平） | 0:0 |
| GPT-6.3 Astra @ high（Codex CLI） | 50.0% | 33.3% | 80.0% | 35.3% | 38.1%（8 胜 13 负） | 6:2 |

低推理的 Gemini 4 Argon 与 GPT-5.6 Luna（两档）结果更低且相互矛盾，明细都在 [`eval/README.md`](eval/README.md)。**两个 Gemini 强裁判都更偏向 treatment（Argon 全过线，Neon 清晰度 56.3% 略低于门槛、差 2 条没跑完），GPT-6.3 Astra high 则认为更暖更生动但更不清楚、更不校准，还指出多处事实问题。** 因此不能说通过：强裁判仍分歧、Neon 没跑满 21 条。请当试用版，不要当已验证的 6.3 模拟器。

数字是非平局胜率；完整数据、之前两轮迭代、失败案例和裁判原始理由都在 `eval/results/2026-12-17-v4-confirmation-official/summary.md`。效率实测：不新增模型调用，输出 token 少 5.3%，平均耗时多 10.7%，平均输入增加 762 token（63 → 825）。

### 什么时候建议关

- 你更喜欢中性、直白、少修辞的回答。
- 已经装了强人设、强口癖或另一个风格插件，叠加后回答变长、变油或互相打架。
- 某个技术任务里发现它为了“生动”多给了比喻或观点，或回答开始显得像在表演。
- 只想在闲聊或写作时用：点色谱短条开关关掉当前会话；其他会话不受影响。插件页的总开关是 profile 全局的启停，不等同于会话开关。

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

安装前先备份整个 profile（至少 `package.json`、`cordis.patch.yml`、`pnpm-lock.yaml`；本次备份还含 `cordis.yml` 与 `SHA256SUMS.txt`）。本次在本机留下的备份在 `~/.dsh/profile-backups/desktop-before-warm-collab-20261217-141308`。卸载后插件不再加载；`~/.dsh/warm-collab-state.json` 可保留供重装恢复，也可手动删除。若需恢复安装前状态：完全退出 DSH，把备份里的文件抄回 `~/.dsh/profiles/desktop/`，删除 `~/.dsh/warm-collab-state.json`，再启动。

### 排查

- **看不到色谱短条开关**：确认 插件 页里「暖流 · Warm Collab」已启用、profile 是 desktop；再看其他会话是否显示。读取失败会显示错误状态，点击可重试；仍不行则卸载重装并查看 Host 日志。
- **点了没变**：写入超时（5 秒）或失败后，插件会重新读取实际状态（最多再等 5 秒）。若读取也失败，点击开关重试。
- **开关显示开启但回答没变**：确认用的是 balanced 档；提示层影响有限，不是所有任务都会出现大幅体感差异。看 `eval/` 的实测范围。
- **状态文件坏了**：读取异常时沿用最近成功读取的显式选择，无记录则暂停注入。请检查权限或从备份恢复，随后点击重试。若文件损坏，可先移走它再重试。手动删除 `~/.dsh/warm-collab-state.json` 可重置所有会话的显式开关。
- **状态锁一直超时**：先确认没有其他 DSH 进程正在切换状态。若锁确实残留（例如进程在持有锁时被强杀），完全退出 DSH 后删除 `~/.dsh/warm-collab-state.json.lock`，以及可能存在的 `.lock.claim`，再重试；状态文件与会话选择不会受影响。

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
- `client.js` — 输入框色谱短条开关
- `locale/`、`icon.svg` — 插件市场显示资源
- `docs/DETAIL.md`、`docs/superpowers/` — 细节、设计与计划
- `eval/` — 预注册行为评测脚本、提示集与结果

## 许可

MIT。提示词、代码、图标均为本项目原创，无第三方代码或素材。
