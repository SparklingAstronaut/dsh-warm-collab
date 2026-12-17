# 行为评测说明

这个目录是 `balanced` 档的可选真实模型评测，不是插件运行依赖，也不会在 `npm test` 里调用网络。

## 方法

- 目标模型：DeepSeek-V4.1-Flash-1214。`opencode-go` 通道的 `deepseek-v4.1-flash` 在模型目录里明确标为「DeepSeek V4.1 Flash 1214」；`official` 通道使用官方 `deepseek-flash` 别名（官方更新日志说明该别名已指向 1214）。
- 同一请求分别发给 baseline 与 treatment：
  - baseline system：`你是一个有帮助的中文助手。`
  - treatment system：同一句 + `lib/prompt.js` 的 `balanced` 提示词（当前 999 字符）。
- 生成参数：`reasoning_effort=high`、`temperature=0.7`、`stream=false`；其余用通道默认。
- 每条请求的 A/B 位置由独立随机 seed 决定，判决文件保存 `positions`；裁判模型只看到匿名 A/B，不看标签。
- 两个独立家族的裁判分别评：`gemini-4-argon` 与 `gpt-5.6-luna`，`reasoning_effort=low`，`response_format=json_object`。它们给 warmth、clarity、liveliness、calibration、efficiency、overall 六个二选一/平局判断，以及两边的 hard issue 类别与一句话理由。
- 评分先于解码；`eval/summarize.mjs` 按各判决文件的 `positions` 还原哪边是 treatment。没有删除不利样本，也没有改分。
- 请求集不含个人数据。密钥只从环境变量读取（`OPENCODE_API_KEY` 或 `DEEPSEEK_API_KEY`），不写进结果。

## 文件

- `prompts.json`：第一轮 25 条开发集（用于发现提示词问题，后续据此修改了提示）。
- `prompts-heldout.json`：第二轮 25 条新的保留集（调优后、正式生成前写的，未据其内容再改提示词）。
- `results/2026-12-17-balanced/`：**开发迭代 1**（旧提示词 725 字符，25 条）。判分显示语气大胜但代码/完整度出现回退，触发第二次提示修改。
- `results/2026-12-17-v3-heldout-official/`：**修订后 balanced 在保留集上的正式运行**（官方 `deepseek-flash`，999 字符提示）。由于 OpenCode Go 5 小时窗口在判分阶段用尽，生成改走官方通道；同一轮的 judge 见该目录 `judge-*.json`。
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

