# Warm Collab 验证记录

日期：2026-12-17（Asia/Shanghai）。所有结论均对应本次实际命令输出；没有把静态检查或旧模型评测当作当前版本的效果证据。

## 0.1.1（2026-12-18）

- 运行时代码与 0.1.0 相同（含 `a3630f2` 的过期锁回收修复与读失败 fail-closed）。
- 修好回归测试 `test/lock-race-child.mjs` 的等待条件：只有两个并发进程确实相遇时才等待对方重建锁，避免 B 先拿到 reclaim claim 时空等 2 秒、超过生产锁超时。连续 20 次 `npm test` 均为 46/46。
- 用旧 `lib/state.js` 复跑该回归测试仍会失败，说明它仍能抓住原竞态。

## 环境与安装

- 运行中 DSH：`0.3.0-rc.2`（`cordis_inspect` Runtime.getVersion）。
- 目标 profile：desktop；插件以 link 安装到 `/Users/michaelli/Desktop/dsh-warm-collab`。
- 安装前备份：`/Users/michaelli/.dsh/profile-backups/desktop-before-warm-collab-20261217-141308/`，含 `package.json`、`cordis.patch.yml`、`pnpm-lock.yaml`、`cordis.yml`、`SHA256SUMS.txt`。
- `plugin_manager install_bundle target=/Users/michaelli/Desktop/dsh-warm-collab` 返回：`stage: enable`、`enabled: true`、`changed: true`、`application: applied`、`warnings: []`。随后修改代码，用 `plugin_manager set_plugin target=include:warm-collab enabled:true` 触发 profile 重组，返回 `application: applied`。
- `cordis_inspect` 的 `conversation.input.left`：occupants 含 `{registrant:"warm-collab", id:"warm-collab", order:45, active:true}`。
- 在已登录的 DSH Web 页面（127.0.0.1:64892）实际看到 `role=switch` 的「暖流协作风格：已开启」；点击变为 `aria-checked=false`、标题「暖流已关闭 · 点击开启 · 平衡档」，状态文件写 `enabled:false`；再点击恢复 `true`。验证后删除状态文件，回到「新会话默认开启」且没有残留显式记录。
- 安装后宿主确实在 system prompt 中注入了 `warm-collab:style` 段（可在会话系统消息中看到当前 1155 字符 balanced 提示）；`cordis_inspect` 的 Host Config 目录没有该 row 的 schema（插件未声明 Config schema），配置读取仍由 loader 传入并在 `apply` 校验；错误类型会显式回报而不是静默接受。

## 自动化

- `npm test`：**46 tests, 46 pass, 0 fail, exit 0**（2026-12-17 发布前复跑）。
- 覆盖：三档提示/长度/安全护栏；状态默认、隔离、持久化、损坏恢复、未知版本备份、不可读文件保护、双进程并发、锁回收互斥回归、路径稳定；Host 注入/关闭、scope、路由方法/Content-Type/body 上限、Origin/Host/loopback/scheme/Sec-Fetch-Site、错误收敛、写失败后重新读取实际状态；Client 模块、locale、slot 注册、同源 fetch、失败拒绝；清单、导出、SVG、文档断言。
- 发布前独立复审发现并修复了锁回收的 TOCTOU 竞态：两个进程同时判定同一把过期锁可回收时，慢者会删掉快者刚建的新锁，导致两次写入都成功却静默丢失其一。现在用 `.lock.claim` 互斥回收，并在 `test/state.test.mjs` 固定了双进程回归场景。根因是「检查 → unlink」不是原子操作。
- 额外：`npm pack --dry-run` 验证打包文件列表；`xmllint --noout icon.svg` 通过；`node --check` 所有 JS 通过；`git diff --check` 干净。

## 真实模型行为评估

- 完整方法、原始记录和每轮判决见 [`eval/README.md`](../eval/README.md)、`eval/results/…/generations.json`、`judge-*.json`、`summary.md`。
- 开发迭代 1（旧 725 字符提示、OpenCode Go `deepseek-v4.1-flash`、25 条）：发现了代码/SQL 正确性与完整度回退，不能作为交付证据（两名裁判的总体偏好 75% / 44%，合并 29 胜 20 负 1 平 = 59.2% 非平局胜率，硬问题 6:0）。据此修订了提示。
- 迭代 2（999 字符提示、官方 `deepseek-flash`、25 条 heldout）：Gemini overall 78.3%、clearer 66.7%；GPT overall 52.0%、clearer 40.0%。仍发现 treatment 编造个人经历、Perl `\Z` 过度概括两处校准问题。据此加入“不编造经历/不补造事实”“拿不准的版本细节别写死”。
- **迭代 3 / 当前版本**（1155 字符提示、官方 `deepseek-flash`、21 条新 confirmation）：Gemini 低推理 overall 84.2%、clearer 42.1%、warmer 81.3%、lively 88.9%，硬问题 0:0；GPT 低推理 overall 42.9%、clearer 33.3%；事后加跑 GPT 高推理 overall 38.1%、clearer 28.6%。效率：输出 token -5.3%、平均 prompt tokens 63→825、平均耗时 +10.7%。
- **验收结论：未完全通过。** 暖与灵动有证据，但清晰度未达到预设 60% 非平局胜率，GPT 总体偏好不站插件，属于“可试用候选”。未把这一版宣传为达到 GPT-6.3 体感或通过全部门槛。
- 代码/UX 独立审查（两个只读子代理）发现并修复：状态文件多进程丢更新（文件锁）、不可读/未知版本文件被覆盖（前置备份/拒写）、2001 条裁剪造成偏好翻转（改为省略默认等价项、永不静默淘汰）、路由 loopback/scheme/same-site 校验过宽、配置类型静默接受、跨会话旧写入污染、无 hover/失败反馈、disabled 丢焦点等。剩余已知限制写进 README/详情。

## 高强度裁判复判

- Gemini 4 Argon @ high（同一批生成，只重判）：warmer 93.8%、clearer 66.7%、lively 100%、calibrated 90%、efficient 63.2%、overall 82.4%（14-3-4），硬问题 0:0 → 这一票三主目标过线。
- GPT-6.3 Astra @ high（Codex Desktop 自带 CLI 0.178.0-alpha.5，`--ignore-user-config --ephemeral --sandbox read-only --model gpt-6.3-astra -c model_reasoning_effort="high"`，21/21 成功）：warmer 50.0%、clearer 33.3%、lively 80.0%、calibrated 35.3%、efficient 52.4%、overall 38.1%（8-13-0），硬问题 6:2 → 明确不站插件，并指出事实 slip。
- **结论维持：效果不稳定，不能算稳定通过。** 强裁判 Gemini high 支持“更暖、更清楚、更生动”，强裁判 GPT-6.3 Astra high 反对“更清楚”。OpenCode Go 每周额度耗尽后 Grok 仅 5/21（放 attempts，不计）；DeepSeek V4 Pro 判分按用户要求不计。
- 之后 Antigravity 的模型列表出现 Gemini 4 Neon，补跑 `gemini-4-neon-high` 成功 19/21（另 2 条 individual quota 失败）：warmer 88.2%、clearer 56.3%、lively 100%、calibrated 72.7%、efficient 70.6%、overall 83.3%（15-3-1），硬问题 0:0。与 Argon 同家族，不算独立第三家族；总体支持 treatment，但 clarity 仍略低于 60 且缺 2 条，不改变“未稳定通过”。

## 边界与未验证项

- 未做真正的模型权重后训练；插件只是推理期提示。没有改模型能力上限、原生多模态或采样参数。
- 固定提示集 + LLM 裁判不是全场景保证；裁判会出错、结论有分歧，硬问题需回看原文确认。低推理与高推理 GPT 都被保留，不挑选有利分数。
- 未测试其他模型、其他 profile、Windows、DSH 0.3.x 其他版本；未把 gentle/expressive 做真实模型行为验收。
- 英文界面、亮色主题、键盘操作仅做了代码检查（看门狗审查还做了只读 DOM 探测）；未人工完成全部主题的视觉审计。

## 图标更新（2026-12-17 晚）

- 按用户选择把太阳字形换成 2A「色谱短条」，后按反馈整体调暖：三根错落圆头条，珊瑚 `#FF6B5E`、蜜杏 `#FFA45F`、琥珀 `#FFC857`。开启实心彩色条，关闭同形状单色空心条；`aria-checked`、`aria-label`、`aria-busy` 语义不变。
- `icon.svg` 同步换成 36×36 的三色色谱短条，三根条形用同色渐变；文案（README、中英 locale）去掉“太阳”称呼，改为“色谱短条”。
- 新增测试断言配色、三个 `<rect>` 与旧太阳文案/旧橙色值移除。
- 后续微调：先试过倾斜 `rotate(-9 12 12)`，按反馈确认后改回竖直；三根条宽度 2.9 → 3.4、rx 1.45 → 1.7，中心保持 7.35/12/16.65。按钮保留 `marginLeft: -8px`，与「完全权限」间隙 4px。最终截图见 `icon-options-v2/2a-live-final.png`；`2a-live-before-after.png` 是倾斜尝试的中间记录。
- 按反馈再调暖一档：2A 由珊瑚/杏/紫藤改为珊瑚 `#FF6B5E`、蜜杏 `#FFA45F`、琥珀 `#FFC857`，去掉冷紫；开关与插件图标同步，暖色前后对比在 `icon-options-v2/2a-warm-final.png`。
