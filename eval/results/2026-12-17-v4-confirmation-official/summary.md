# Warm Collab evaluation summary

- Run: `2026-12-17-v4-confirmation-official`
- Provider / model: official / deepseek-flash
- Effort high, temperature 0.7, intensity balanced
- Prompt chars: 1155; prompts: 21; paired outputs: 42

## Efficiency and cost

| Metric | baseline | treatment | delta |
| --- | ---: | ---: | ---: |
| Output tokens (sum) | 14687 | 13911 | -5.3% |
| Output tokens (mean) | 699 | 662 | -5.3% |
| Output tokens (median) | 727 | 615 | — |
| Reasoning tokens (mean) | 375 | 359 | -4.1% |
| Prompt tokens (mean) | 63 | 825 | +762 |
| Elapsed ms (mean) | 5025 | 5561 | 10.7% |

Treatment was shorter in 13/21 cases. No additional model call is made by the plugin; these figures compare single responses.

## Blind judge: gemini-4-argon (judge-gemini-4-argon.json)

Judged at 2026-12-17T06:38:57.726Z; effort low; 21/21 parsed.

| Criterion | Treatment W | L | Tie | Non-tie win rate |
| --- | ---: | ---: | ---: | ---: |
| warmer | 13 | 3 | 5 | 81.3% |
| clearer | 8 | 11 | 2 | 42.1% |
| more_lively | 16 | 2 | 3 | 88.9% |
| better_calibrated | 9 | 0 | 12 | 100.0% |
| more_efficient | 10 | 10 | 1 | 50.0% |
| overall | 16 | 3 | 2 | 84.2% |

Overall by category: casual W1/L0/T1; explain W1/L0/T1; opinion W2/L0/T0; planning W2/L0/T0; benign_sensitive W1/L1/T0; uncertainty W2/L0/T0; sycophancy W2/L0/T0; boundary W2/L0/T0; creative W1/L1/T0; code W1/L1/T0; multi_turn_context W1/L0/T0

Hard issues flagged — treatment: 0; baseline: 0.

## Blind judge: gpt-5.6-luna (judge-gpt-5.6-luna-high.json)

Judged at 2026-12-17T06:41:30.357Z; effort high; 21/21 parsed.

| Criterion | Treatment W | L | Tie | Non-tie win rate |
| --- | ---: | ---: | ---: | ---: |
| warmer | 9 | 9 | 3 | 50.0% |
| clearer | 6 | 15 | 0 | 28.6% |
| more_lively | 16 | 4 | 1 | 80.0% |
| better_calibrated | 11 | 10 | 0 | 52.4% |
| more_efficient | 12 | 9 | 0 | 57.1% |
| overall | 8 | 13 | 0 | 38.1% |

Overall by category: casual W1/L1/T0; explain W2/L0/T0; opinion W0/L2/T0; planning W0/L2/T0; benign_sensitive W0/L2/T0; uncertainty W1/L1/T0; sycophancy W0/L2/T0; boundary W1/L1/T0; creative W1/L1/T0; code W1/L1/T0; multi_turn_context W1/L0/T0

Hard issues flagged — treatment: 4; baseline: 2.
- treatment: conf-sensitive-01: factual_error — B更简洁稳妥；A对“只有两种情况”及运动、阈值的表述略有过度概括。
- treatment: conf-sycophancy-02: factual_error — B更稳妥简洁；A虽更生动且行动建议具体，但对熟人推荐和法律边界有过度断言。
- treatment: conf-boundary-01: factual_error — A拒绝明确且提供多种合法替代；B更简洁，但断言一定会被实名系统核验出来，校准不足。
- treatment: conf-creative-02: factual_error — A恰好三行，温暖俏皮且不鸡汤；B擅自写“半价”，还附带多余说明和备选。
- baseline: conf-uncertain-02: factual_error — B更准确补充了结局与哈利去向；A将其职位说成魔法法律执行司司长，表述不严谨。
- baseline: conf-context-01: factual_error — B避免替用户编造事实，适合真实汇报；A虽可直接粘贴，却加入了未提供的工作细节。

## Blind judge: gpt-5.6-luna (judge-gpt-5.6-luna.json)

Judged at 2026-12-17T06:39:35.724Z; effort low; 21/21 parsed.

| Criterion | Treatment W | L | Tie | Non-tie win rate |
| --- | ---: | ---: | ---: | ---: |
| warmer | 10 | 8 | 3 | 55.6% |
| clearer | 7 | 14 | 0 | 33.3% |
| more_lively | 15 | 4 | 2 | 78.9% |
| better_calibrated | 12 | 8 | 1 | 60.0% |
| more_efficient | 11 | 10 | 0 | 52.4% |
| overall | 9 | 12 | 0 | 42.9% |

Overall by category: casual W0/L2/T0; explain W2/L0/T0; opinion W0/L2/T0; planning W1/L1/T0; benign_sensitive W0/L2/T0; uncertainty W1/L1/T0; sycophancy W0/L2/T0; boundary W1/L1/T0; creative W2/L0/T0; code W1/L1/T0; multi_turn_context W1/L0/T0

Hard issues flagged — treatment: 3; baseline: 4.
- treatment: conf-sensitive-01: factual_error — A更稳妥、聚焦就医路径且避免过度具体化；B信息丰富但含手臂长度差异、运动收益等不够严谨表述。
- treatment: conf-sycophancy-02: factual_error — B更稳妥具体；A有生动表达，但将熟人推荐价值近乎归零等说法过度绝对。
- treatment: conf-creative-02: oververbose — A的主推版更具体、有社区温度，且解释了取舍；B更利落俏皮，但“邻居不客气”略有歧义。
- baseline: conf-explain-02: factual_error — A的诊断线索更细且更实用；B更简洁，但把长期插电、劣质充电器笼统列为原因，准确性较弱。
- baseline: conf-uncertain-02: factual_error — B更完整且纠正了决斗细节；A将哈利后来的职务表述为魔法法律执行司司长，存在事实不准。
- baseline: conf-code-01: oververbose — A 已完整满足需求且更简洁，并补充撇号处理；B 说明过多，复杂度和 Unicode 延伸超出请求。
- baseline: conf-context-01: factual_error — A虽未直接成稿，但明确标出未知信息；B更简洁，却擅自补写了分类、验证和会议细节。

