# 行为评测说明

这个目录是 `balanced` 档的可选真实模型评测，不是插件运行依赖，也不会在 `npm test` 里调用网络。

## 方法

- 目标模型：DeepSeek-V4.1-Flash-1214。`opencode-go` 通道的 `deepseek-v4.1-flash` 在模型目录里明确标为「DeepSeek V4.1 Flash 1214」；`official` 通道使用官方 `deepseek-flash` 别名（官方更新日志说明该别名已指向 1214）。
- 同一请求分别发给 baseline 与 treatment：
  - baseline system：`你是一个有帮助的中文助手。`
  - treatment system：同一句 + `lib/prompt.js` 的 `balanced` 提示词（当前 1155 字符）。
- 生成参数：`reasoning_effort=high`、`temperature=0.7`、`stream=false`；其余用通道默认。
- 每条请求的 A/B 位置由独立随机 seed 决定，判决文件保存 `positions`；裁判模型只看到匿名 A/B，不看标签。
- 两个独立家族的裁判分别评：`gemini-4-argon` 与 `gpt-5.6-luna`，`reasoning_effort=low`，`response_format=json_object`。它们给 warmth、clarity、liveliness、calibration、efficiency、overall 六个二选一/平局判断，以及两边的 hard issue 类别与一句话理由。
- 评分先于解码；`eval/summarize.mjs` 按各判决文件的 `positions` 还原哪边是 treatment。没有删除不利样本，也没有改分。
- 请求集不含个人数据。密钥只从环境变量读取（`OPENCODE_API_KEY` 或 `DEEPSEEK_API_KEY`），不写进结果。

## 文件

- `prompts.json`：第一轮 25 条开发集（用于发现提示词问题，后续据此修改了提示）。
- `prompts-heldout.json`：第二轮 25 条保留集（针对 999 字符提示版本写成并验收）。
- `prompts-confirmation.json`：第三轮 21 条全新确认集，用于 1155 字符的当前版本；生成前写好，没有据结果再改提示。
- `results/2026-12-17-balanced/`：**开发迭代 1**（旧提示词 725 字符，25 条）。判分显示语气大胜但代码/完整度出现回退，触发第二次提示修改。
- `results/2026-12-17-v3-heldout-official/`：**迭代 2**（官方 `deepseek-flash`，999 字符提示，25 条）。判分显示整体改善且无代码硬错，但仍抓到两处校准问题：编造个人经历、把 Perl 的 `\Z` 行为按 Python 解释。据此加入“不编造经历/不补造事实”“拿不准的版本细节别写死”规则。
- `results/2026-12-17-v4-confirmation-official/`：**当前 1155 字符版本**在全新确认集上的运行（官方 `deepseek-flash`，21 条）。含两个预设低强度裁判与一个事后加跑的高强度 GPT 裁判；所有判决与 `summary.md` 都保留。
- `run-eval.mjs`：`generate` 与 `judge` 命令；`summarize.mjs`：解码与汇总。

## 复现

```sh
# 示例：官方 DeepSeek 通道生成（密钥在环境里，不写文件）
DEEPSEEK_API_KEY=... node eval/run-eval.mjs generate \
  --provider official --prompts eval/prompts-heldout.json \
  --out eval/results/my-run/generations.json --effort high --temperature 0.7 --intensity balanced

# 用 OpenCode Go 的独立裁判盲评
OPENCODE_API_KEY=... node eval/run-eval.mjs judge \
  --input eval/results/my-run/generations.json --model gemini-4-argon --effort low \
  --out eval/results/my-run/judge-gemini-4-argon.json

node eval/summarize.mjs eval/results/my-run --out eval/results/my-run/summary.md
```

`--provider` 默认 `opencode-go`，模型默认 `deepseek-v4.1-flash`；`--provider official` 时模型默认 `deepseek-flash`。裁判阶段仍只能用 `opencode-go` 的模型目录。

## 边界

- 这是固定提示集上的同模型 A/B，不是全场景质量保证；LLM 裁判会犯错，硬错误需要回看原文确认。
- 直接调用模型接口，不含 DSH 的工具循环、真实系统提示、文件环境或供应商内建的请求级安全策略。插件本身也不改这些东西；宿主集成只由 `test/host.test.mjs` 和真实 UI 小规模烟测覆盖。
- 低强度裁判、单轮生成、温度 0.7 意味着结果有噪声；观察到的差异需要看多个案例的方向，不能当作精确百分点。

## 迭代 1 的教训（保留，不当作最终结果）

旧提示词 725 字符在 `opencode-go / deepseek-v4.1-flash` 的 25 条开发集上：

- Gemini 盲评：warmer 22 胜 0 负 3 平；lively 23 胜 0 负 2 平；overall 18 胜 6 负 1 平（非平局 75%）。
- GPT 盲评：warmer 14 胜 8 负 3 平；lively 18 胜 6 负 1 平；overall 11 胜 14 负（非平局 44%）。
- 两名裁判都指出 treatment 在代码/SQL 题（`code-01`、`code-02`）出现事实或逻辑回退；GPT 还认为健康建议过度概括、部分规划/建议少了可执行细节。
- 结论：温暖与生气更强、输出 token 少 15.5%、平均耗时低 9.5%，但**不能交付**。因此修订了提示：加入「准确与完整优先、先验算边界/反例、健康等高风险话题说清限制」的硬条款，去掉过度压缩的表达，保留温暖与生动。修订版在以上保留集上另行盲评。

## 迭代 2（999 字符）与迭代 3（当前 1155 字符）

**迭代 2** 在 `prompts-heldout.json` 上（Gemini low / GPT low）：

- Gemini：warmer 94.7%、clearer 66.7%、lively 90.9%、calibrated 58.3%、efficient 75.0%、overall 78.3%（18 胜 5 负 2 平）。
- GPT：warmer 57.1%、clearer 40.0%、lively 73.9%、calibrated 50.0%、efficient 64.0%、overall 52.0%（13 胜 12 负）。
- 两名裁判都在 `hold-casual-03` 发现 treatment 编造个人经历来共情；GPT 抓到 `hold-code-02` 对 Perl `\Z` 的过度概括。硬问题是真实回退，所以继续修提示，不把 78.3% 当作验收通过。

**迭代 3（当前，1155 字符）** 在全新的 `prompts-confirmation.json` 上：

| 裁判 | warmer | clearer | lively | calibrated | efficient | overall | hard issues（T:B） |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| gemini-4-argon low | 81.3% | 42.1% | 88.9% | 100.0% | 50.0% | 84.2% (16-3-2) | 0 : 0 |
| gpt-5.6-luna low | 55.6% | 33.3% | 78.9% | 60.0% | 52.4% | 42.9% (9-12-0) | 3 : 4 |
| gpt-5.6-luna high（事后补充） | 50.0% | 28.6% | 80.0% | 52.4% | 57.1% | 38.1% (8-13-0) | 4 : 2 |

- 效率：输出 token 总量 -5.3%，平均 elapsed +10.7%，平均 prompt tokens 63 → 825（+762），未新增模型调用。
- **结论：验收没有全面通过。** 温暖与生气提升在 Gemini 上清楚，GPT 上生气也明确，但清晰度在两个 GPT 评审与 Gemini 上都没到预设的 60% 非平局胜率，overall 也只有 Gemini 明显站 treatment。不能让“暖”盖过“清楚、完整”，因此当前只标为**可试用的候选**，不是达到 GPT-6.3 体感或达到验收门槛的成品。
- 继续迭代的方向：减少提示中“少修辞”对信息组织的干扰，把清晰度赢回 ≥60%，并针对 GPT 指出的过度概括逐案收紧；在通过之前，不把本插件宣传为质量不降的 6.3 模拟器。

## 高强度裁判复判（2026-12-17 下午）

低推理裁判被质疑不够格后，在**同一批 42 条生成结果**上只重做 judgement，不重新生成：

| 裁判 | warmer | clearer | lively | calibrated | efficient | overall | hard_issue 非 none 标记 T:B（含 oververbose 等） |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Gemini 4 Argon @ high | 93.8% | 66.7% | 100.0% | 90.0% | 63.2% | 82.4% (14-3-4) | 0:0 |
| GPT-6.3 Astra @ high（Codex CLI） | 50.0% | 33.3% | 80.0% | 35.3% | 52.4% | 38.1% (8-13-0) | 6:2 |

- Gemini 强裁判下，三个主目标都过 60%；但 GPT-6.3 Astra high 用同一 rubric 判它更不清楚、校准更差，并举出具体问题。核实原始判决后需更正 2026-12-17 版本的一处归因：`conf-context-01` 中 positions 为 A=baseline、B=treatment；擅自补写未确认周报进展、被 Astra 标为 `factual_error` 的是 **baseline A**，treatment B 留了占位符并明示信息缺口，被判的是 `oververbose`。`conf-sycophancy-02` 的 treatment 原文“翻十倍要涨 1000%”则是可直接从 `generations.json` 核实的算术错误（应为上涨 900%）。Harry Potter 后续职业一项跨裁判有分歧，仍需回原文核实。同一个模型名只把 effort 从 low 换 high，clarity 就可能从 42.1% 变 66.7%，说明 LLM judge 本身不稳定。
- 因此当前依旧**不能宣称稳定达标**；把 Gemini high 这一票的通过结果保留，当作“可能有效但未确认”的信号。
- OpenCode Go 每周额度耗尽，Grok 4.7 只完成 5/21，放 `attempts/grok-4.7-xhigh.partial.json`，不纳入统计。DeepSeek V4 Pro 的判分由用户明确不认可，放 `attempts/deepseek-v4-pro-high.not-counted.json`，不纳入统计。
- Codex 裁判走 Desktop 自带 CLI（`codex-cli 0.178.0-alpha.5`，`--ignore-user-config --ephemeral --sandbox read-only --model gpt-6.3-astra -c model_reasoning_effort="high"`）。不读取/打印登录凭据；逐条用 `--output-schema` 约束判决 JSON。脚本：`eval/judge-codex.mjs`。

### 第三家族尝试：Antigravity Claude Opus 5.5 high（部分）

- 本机 `agy 1.1.25`（Antigravity CLI）模型列表有 `claude-opus-5-5-high`；用 `--output-format json --json-schema eval/judge-schema.json --effort high --print` 跑同一批盲化对评。脚本：`eval/judge-agy.mjs`。
- 跑完 12/21 后 Antigravity 报 `5-hour third-party usage limit reached`（约 4h55m 后重置）。剩余 9 条涉及 sycophancy、boundary、creative、code、multi-turn context，因此**不构成完整的第三票，不纳入正式 summary**；原始文件在 `attempts/claude-opus-5-5-high.partial.json`。
- 这 12 条的部分结果：warmer 80.0%（8-2-2）、clearer 18.2%（2-9-1）、lively 100%（12-0-0）、calibrated 83.3%（5-1-6）、efficient 75.0%（9-3-0）、overall 75.0%（9-3-0），hard issues 0:0。整体偏好偏 treatment，但 clarity 极低且缺少后 9 类；不能用它宣布打破分歧。

### Gemini 4 Neon high @ Antigravity（19/21）

之前 `agy models` 只列出 Claude；稍后再次查询时列表已包含 `gemini-4-neon-high` / `xhigh` 等。用同一 `eval/judge-agy.mjs`、同一批 21 条盲化答案补跑 `gemini-4-neon-high`，其中 19 条成功，`conf-creative-02` 与 `conf-context-01` 因 individual quota 失败（约 26h37m 后重置）：

| 裁判 | warmer | clearer | lively | calibrated | efficient | overall | hard_issue 非 none 标记 T:B（含 oververbose 等） |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Gemini 4 Neon @ high（19/21） | 88.2% | 56.3% | 100.0% | 72.7% | 70.6% | 83.3% (15-3-1) | 0:0 |

- 它更支持 treatment 的总体偏好与暖/生动，清晰度为 56.3%（9 胜 7 负 3 平），略低于 60% 门槛，但仍有 2 条缺失，不能当完整 21 条结论。
- 缺失两条若全输，overall 仍有 75.0%（15/20）；若全赢则 85.0%（17/20）。清晰度可能落到 50.0% 或升到 61.1%。因此“Neon 支持全面通过”的证据还不完整。
- Neon 与 Argon 同属 Gemini 家族，不算独立第三家族；跨家族的 Astra 与（部分）Opus 仍分别反对/部分支持，整体验收结论维持“未稳定通过”。

## hard_issue 字段的校验与汇总口径（2026-12-20 更正）

- `eval/summarize.mjs` 用 `j.verdict['hard_issue_' + side] || 'none'` 取值，再用 `if (issue !== 'none')` 计入硬问题。因此**缺失、空字符串或其他假值会被静默当作 `none`；拼错或不在枚举里的非空值（如 `None`、`no_issue`）反而会被误计为硬问题**，不是被当作 `none`。正确的 `none` 必须是字符串 `none`。
- `eval/run-eval.mjs`、`eval/judge-codex.mjs`、`eval/judge-agy.mjs` 的 JS 校验器只强制六个评分维度（A/B/tie），**没有校验 `hard_issue_A/B` 的枚举**；`judge-agy.mjs` 的纯文本回退解析还不受输出 schema 保护。这些是尚未修复的评测脚本缺陷。
- 汇总表的 T:B 是所有非 `none` 原始标记的合计，**混合了事实错误、过度冗长、格式违背等不同类别**，不能当作“事实错误数”。归档 GPT-6.3 Astra high 的 6:2 拆开是：treatment 4 个 `factual_error` + 2 个 `oververbose`，baseline 2 个 `factual_error`。各裁判的其他标记需逐条回原文核实。
