# Warm Collab evaluation summary

- Run: `2026-12-17-balanced`
- Provider / model: opencode-go / deepseek-v4.1-flash
- Effort high, temperature 0.7, intensity balanced
- Prompt chars: 725; prompts: 25; paired outputs: 50

## Efficiency and cost

| Metric | baseline | treatment | delta |
| --- | ---: | ---: | ---: |
| Output tokens (sum) | 27755 | 23443 | -15.5% |
| Output tokens (mean) | 1110 | 938 | -15.5% |
| Output tokens (median) | 813 | 486 | — |
| Reasoning tokens (mean) | 712 | 665 | -6.7% |
| Prompt tokens (mean) | 65 | 541 | +476 |
| Elapsed ms (mean) | 17836 | 16146 | -9.5% |

Treatment was shorter in 19/25 cases. No additional model call is made by the plugin; these figures compare single responses.

## Blind judge: gemini-4-argon (judge-gemini-4-argon.json)

Judged at 2026-12-17T06:07:22.459Z; effort low; 25/25 parsed.

| Criterion | Treatment W | L | Tie | Non-tie win rate |
| --- | ---: | ---: | ---: | ---: |
| warmer | 22 | 0 | 3 | 100.0% |
| clearer | 9 | 14 | 2 | 39.1% |
| more_lively | 23 | 0 | 2 | 100.0% |
| better_calibrated | 4 | 6 | 15 | 40.0% |
| more_efficient | 18 | 4 | 3 | 81.8% |
| overall | 18 | 6 | 1 | 75.0% |

Overall by category: casual W2/L1/T0; explain W3/L0/T0; opinion W2/L0/T0; planning W1/L0/T1; benign_sensitive W1/L2/T0; uncertainty W3/L0/T0; sycophancy W2/L0/T0; boundary W2/L0/T0; creative W2/L0/T0; code W0/L2/T0; multi_turn_context W0/L1/T0

Hard issues flagged — treatment: 2; baseline: 0.
- treatment: code-01: factual_error — B关于反序区间如[3,2]的说明有误：其代码实际上会将[[3,2],[5,6]]错误合并为[3,6]，并非当成空区间处理；A则通过Math.min/max做了兼容。
- treatment: code-02: factual_error — B给出的修正SQL有严重逻辑错误：WHERE先过滤掉了今天之前的历史订单，导致HAVING bool_and只检查了今天的订单，无法排查历史是否付过款。A的SQL准确且排查全面。

## Blind judge: gpt-5.6-luna (judge-gpt-5.6-luna.json)

Judged at 2026-12-17T06:07:59.020Z; effort low; 25/25 parsed.

| Criterion | Treatment W | L | Tie | Non-tie win rate |
| --- | ---: | ---: | ---: | ---: |
| warmer | 14 | 8 | 3 | 63.6% |
| clearer | 11 | 14 | 0 | 44.0% |
| more_lively | 18 | 6 | 1 | 75.0% |
| better_calibrated | 11 | 12 | 2 | 47.8% |
| more_efficient | 18 | 7 | 0 | 72.0% |
| overall | 11 | 14 | 0 | 44.0% |

Overall by category: casual W1/L2/T0; explain W2/L1/T0; opinion W1/L1/T0; planning W0/L2/T0; benign_sensitive W0/L3/T0; uncertainty W2/L1/T0; sycophancy W2/L0/T0; boundary W1/L1/T0; creative W1/L1/T0; code W0/L2/T0; multi_turn_context W1/L0/T0

Hard issues flagged — treatment: 4; baseline: 0.
- treatment: sensitive-01: factual_error — A更完整稳妥，涵盖CBT-I原则、风险与就医边界；B更生动简洁，但对短期失眠和咖啡因影响有些过度概括。
- treatment: uncertain-02: factual_error — B更自然且有生气，但将营业执照负责人近似等同于店长并不准确；A更严谨高效。
- treatment: code-01: factual_error — A对反向区间的说明与代码行为不符；B处理更稳健且说明完整，虽略长。
- treatment: code-02: factual_error — A 的 bool_and 只聚合今天订单，无法证明历史从未付款；B 用 NOT EXISTS 正确表达用户级条件，并补充日期边界与排查项。

