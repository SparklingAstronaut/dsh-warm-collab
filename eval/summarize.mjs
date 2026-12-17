#!/usr/bin/env node
// Summarize a generation file and every judge-*.json beside it.
// Usage: node eval/summarize.mjs eval/results/<run> [--out summary.md]
import fs from 'node:fs'
import path from 'node:path'

const dir = path.resolve(process.argv[2] || 'eval/results/2026-12-17-balanced')
const outArg = process.argv.indexOf('--out')
const outFile = outArg >= 0 ? path.resolve(process.argv[outArg + 1]) : null

const run = JSON.parse(fs.readFileSync(path.join(dir, 'generations.json'), 'utf8'))
const judges = fs.readdirSync(dir).filter((name) => /^judge-.*\.json$/.test(name)).sort().map((name) => ({
  name,
  data: JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')),
}))

const fields = ['warmer', 'clearer', 'more_lively', 'better_calibrated', 'more_efficient', 'overall']
const armOf = (positions, answer) => answer === 'tie' ? 'tie' : positions[answer]
const lines = []
const add = (...parts) => lines.push(parts.join(' '))
const pct = (wins, losses) => wins + losses === 0 ? 'n/a' : `${(wins / (wins + losses) * 100).toFixed(1)}%`

add(`# Warm Collab evaluation summary`)
add('')
add(`- Run: \`${path.basename(dir)}\``)
add(`- Provider / model: ${run.provider || 'opencode-go'} / ${run.model}`)
add(`- Effort ${run.reasoningEffort}, temperature ${run.temperature}, intensity ${run.intensity}`)
add(`- Prompt chars: ${run.treatmentPromptChars}; prompts: ${run.prompts.length}; paired outputs: ${run.results.length}`)
add('')

const byId = new Map()
for (const r of run.results) {
  if (!byId.has(r.id)) byId.set(r.id, {})
  byId.get(r.id)[r.arm] = r
}

const tokens = { baseline: [], treatment: [] }
const reason = { baseline: [], treatment: [] }
const prompts = { baseline: [], treatment: [] }
const elapsed = { baseline: [], treatment: [] }
for (const pair of byId.values()) {
  for (const arm of ['baseline', 'treatment']) {
    const r = pair[arm]
    tokens[arm].push(r.usage.completion_tokens)
    reason[arm].push(r.usage.completion_tokens_details?.reasoning_tokens ?? 0)
    prompts[arm].push(r.usage.prompt_tokens)
    elapsed[arm].push(r.elapsedMs)
  }
}
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
add('## Efficiency and cost')
add('')
add('| Metric | baseline | treatment | delta |')
add('| --- | ---: | ---: | ---: |')
add(`| Output tokens (sum) | ${tokens.baseline.reduce((a, b) => a + b, 0)} | ${tokens.treatment.reduce((a, b) => a + b, 0)} | ${((tokens.treatment.reduce((a, b) => a + b, 0) / tokens.baseline.reduce((a, b) => a + b, 0) - 1) * 100).toFixed(1)}% |`)
add(`| Output tokens (mean) | ${mean(tokens.baseline).toFixed(0)} | ${mean(tokens.treatment).toFixed(0)} | ${((mean(tokens.treatment) / mean(tokens.baseline) - 1) * 100).toFixed(1)}% |`)
add(`| Output tokens (median) | ${median(tokens.baseline)} | ${median(tokens.treatment)} | — |`)
add(`| Reasoning tokens (mean) | ${mean(reason.baseline).toFixed(0)} | ${mean(reason.treatment).toFixed(0)} | ${((mean(reason.treatment) / mean(reason.baseline) - 1) * 100).toFixed(1)}% |`)
add(`| Prompt tokens (mean) | ${mean(prompts.baseline).toFixed(0)} | ${mean(prompts.treatment).toFixed(0)} | +${(mean(prompts.treatment) - mean(prompts.baseline)).toFixed(0)} |`)
add(`| Elapsed ms (mean) | ${mean(elapsed.baseline).toFixed(0)} | ${mean(elapsed.treatment).toFixed(0)} | ${((mean(elapsed.treatment) / mean(elapsed.baseline) - 1) * 100).toFixed(1)}% |`)
const shorter = [...byId.values()].filter((p) => p.treatment.usage.completion_tokens < p.baseline.usage.completion_tokens).length
add('')
add(`Treatment was shorter in ${shorter}/${byId.size} cases. No additional model call is made by the plugin; these figures compare single responses.`)
add('')

for (const { name, data } of judges) {
  add(`## Blind judge: ${data.judgeModel} (${name})`)
  add('')
  add(`Judged at ${data.judgedAt}; effort ${data.reasoningEffort}; ${data.judgments.filter((j) => !j.error).length}/${data.judgments.length} parsed.`)
  add('')
  add('| Criterion | Treatment W | L | Tie | Non-tie win rate |')
  add('| --- | ---: | ---: | ---: | ---: |')
  const counts = Object.fromEntries(fields.map((f) => [f, { treatment: 0, baseline: 0, tie: 0 }]))
  const categories = new Map()
  const hardIssues = { baseline: [], treatment: [] }
  const errors = []
  for (const j of data.judgments) {
    if (j.error) { errors.push(j); continue }
    for (const f of fields) counts[f][armOf(j.positions, j.verdict[f])] += 1
    const overallArm = armOf(j.positions, j.verdict.overall)
    if (!categories.has(j.category)) categories.set(j.category, { treatment: 0, baseline: 0, tie: 0 })
    categories.get(j.category)[overallArm] += 1
    for (const side of ['A', 'B']) {
      const issue = j.verdict[`hard_issue_${side}`] || 'none'
      if (issue !== 'none') hardIssues[j.positions[side]].push(`${j.id}: ${issue} — ${j.verdict.notes}`)
    }
  }
  for (const f of fields) {
    const c = counts[f]
    add(`| ${f} | ${c.treatment} | ${c.baseline} | ${c.tie} | ${pct(c.treatment, c.baseline)} |`)
  }
  add('')
  add('Overall by category: ' + [...categories.entries()].map(([c, v]) => `${c} W${v.treatment}/L${v.baseline}/T${v.tie}`).join('; '))
  add('')
  add(`Hard issues flagged — treatment: ${hardIssues.treatment.length}; baseline: ${hardIssues.baseline.length}.`)
  for (const arm of ['treatment', 'baseline']) {
    for (const issue of hardIssues[arm]) add(`- ${arm}: ${issue}`)
  }
  if (errors.length) add(`Unparsed/failed judgments: ${errors.map((e) => e.id).join(', ')}`)
  add('')
}

const text = `${lines.join('\n')}\n`
if (outFile) fs.writeFileSync(outFile, text, 'utf8')
process.stdout.write(text)
