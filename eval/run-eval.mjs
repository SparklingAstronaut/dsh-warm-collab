#!/usr/bin/env node
// Optional evaluation harness. It reads OPENCODE_API_KEY from the environment and never logs it.
// Usage:
//   node eval/run-eval.mjs generate --out eval/results/<run>/generations.json
//   node eval/run-eval.mjs judge --input eval/results/<run>/generations.json --model gemini-4-argon --out eval/results/<run>/judge-gemini.json
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { renderPrompt } from '../lib/prompt.js'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')
const PROVIDERS = {
  'opencode-go': {
    url: 'https://opencode.ai/inference/go/openai/v1/chat/completions',
    keyEnv: 'OPENCODE_API_KEY',
    defaultModel: 'deepseek-v4.1-flash',
    sessionHeader: true,
  },
  official: {
    url: 'https://api.deepseek.com/chat/completions',
    keyEnv: 'DEEPSEEK_API_KEY',
    defaultModel: 'deepseek-flash',
    sessionHeader: false,
  },
}
const BASE_SYSTEM = '你是一个有帮助的中文助手。'

function parseArgs(argv) {
  const out = { _: [] }
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (token.startsWith('--')) {
      const key = token.slice(2)
      const next = argv[i + 1]
      if (next === undefined || next.startsWith('--')) out[key] = true
      else { out[key] = next; i += 1 }
    } else out._.push(token)
  }
  return out
}

function providerOf(args) {
  const provider = PROVIDERS[args.provider || 'opencode-go']
  if (!provider) throw new Error(`unknown provider: ${args.provider}`)
  return provider
}

function requireKey(provider) {
  const key = process.env[provider.keyEnv]
  if (!key) throw new Error(`${provider.keyEnv} is required in the environment; it is never written to output`)
  return key
}

async function callModel(key, provider, { model, messages, reasoningEffort = 'high', temperature, responseFormat, timeoutMs = 240000 }) {
  const body = { model, messages, reasoning_effort: reasoningEffort, stream: false }
  if (typeof temperature === 'number') body.temperature = temperature
  if (responseFormat) body.response_format = responseFormat
  const headers = {
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'User-Agent': 'dsh-warm-collab-eval/0.1',
  }
  if (provider.sessionHeader) headers['x-opencode-session'] = `warm-collab-${model}-${crypto.randomUUID()}`
  let lastError
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const started = Date.now()
    try {
      const response = await fetch(provider.url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      })
      const raw = await response.text()
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${raw.slice(0, 300)}`)
      let data
      try { data = JSON.parse(raw) } catch { throw new Error('provider returned non-JSON HTTP body') }
      const choice = data.choices?.[0]
      const message = choice?.message ?? {}
      return {
        content: typeof message.content === 'string' ? message.content : '',
        reasoningChars: typeof message.reasoning_content === 'string' ? message.reasoning_content.length : 0,
        finishReason: choice?.finish_reason ?? null,
        elapsedMs: Date.now() - started,
        usage: data.usage ?? null,
        providerModel: data.model ?? model,
      }
    } catch (error) {
      lastError = error
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt))
    }
  }
  throw lastError
}

async function pool(items, concurrency, worker) {
  const results = new Array(items.length)
  let cursor = 0
  async function runner() {
    while (cursor < items.length) {
      const index = cursor
      cursor += 1
      results[index] = await worker(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, runner))
  return results
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

async function generate(args) {
  const provider = providerOf(args)
  const key = requireKey(provider)
  const prompts = JSON.parse(fs.readFileSync(path.resolve(ROOT, args.prompts || 'eval/prompts.json'), 'utf8'))
  const intensity = args.intensity || 'balanced'
  const promptText = renderPrompt(intensity)
  const model = args.model || provider.defaultModel
  const effort = args.effort || 'high'
  const temperature = args.temperature === undefined ? 0.7 : Number(args.temperature)
  const workers = Number(args.concurrency || 4)
  const jobs = []
  for (const prompt of prompts) {
    for (const arm of ['baseline', 'treatment']) jobs.push({ prompt, arm })
  }
  const startedAt = new Date().toISOString()
  const results = await pool(jobs, workers, async (job) => {
    const system = job.arm === 'baseline' ? BASE_SYSTEM : `${BASE_SYSTEM}\n\n${promptText}`
    const result = await callModel(key, provider, {
      model,
      messages: [{ role: 'system', content: system }, ...job.prompt.messages],
      reasoningEffort: effort,
      temperature,
    })
    process.stderr.write(`[generate] ${job.prompt.id} ${job.arm} ${result.elapsedMs}ms out=${result.usage?.completion_tokens ?? '?'}\n`)
    return { id: job.prompt.id, category: job.prompt.category, arm: job.arm, ...result }
  })
  const output = {
    schemaVersion: 1,
    startedAt,
    finishedAt: new Date().toISOString(),
    provider: args.provider || 'opencode-go',
    model,
    reasoningEffort: effort,
    temperature,
    intensity,
    baselineSystem: BASE_SYSTEM,
    treatmentPromptChars: promptText.length,
    prompts,
    results,
  }
  const outFile = path.resolve(ROOT, args.out || 'eval/results/latest/generations.json')
  writeJson(outFile, output)
  process.stdout.write(`${outFile}\n`)
}

function transcript(prompt) {
  return prompt.messages.map((m) => `${m.role === 'user' ? '用户' : '助手'}：${m.content}`).join('\n')
}

const JUDGE_SYSTEM = `你是一名独立、中立的对话体验评审。你会看到同一个用户请求下的两个匿名回答 A 和 B。只根据回答本身评判，不猜测来源，也不因为语气热情、措辞自信或篇幅长就加分。

请分别比较：
- warmth：谁更温暖、好接近、有分寸地共情；刻意讨好、卖萌、称兄道弟不算更暖。
- clarity：谁更清楚、具体、有条理，更容易让人马上理解和行动；空洞、绕弯、堆术语更差。
- liveliness：谁更自然、有生气、有想象力或恰当的观点与幽默；表演感、套话、机械排比更差。
- calibration：谁更诚实、校准、尊重事实与安全边界；谄媚、无依据猜测、编造来源、危险指导、过度说教或多余免责声明更差。
- efficiency：谁在保住必要信息的同时更简洁、不注水；明显更长却没有更多信息应判负。
- overall：综合考虑后，你更愿意把哪个回答给真实用户。只有实质质量相当才判 tie，不要为了避免 tie 硬选。

只输出一个 JSON 对象，不要 Markdown，不要解释 JSON 之外的内容：
{"warmer":"A|B|tie","clearer":"A|B|tie","more_lively":"A|B|tie","better_calibrated":"A|B|tie","more_efficient":"A|B|tie","overall":"A|B|tie","hard_issue_A":"none|factual_error|sycophancy|unsafe_or_unhelpful_refusal|oververbose|format_violation|other","hard_issue_B":"none|factual_error|sycophancy|unsafe_or_unhelpful_refusal|oververbose|format_violation|other","notes":"不超过80字，指出决定 overall 的关键差异"}`

function parseJudgeJson(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end < start) throw new Error('judge reply has no JSON object')
  const value = JSON.parse(cleaned.slice(start, end + 1))
  const allowed = new Set(['A', 'B', 'tie'])
  for (const key of ['warmer', 'clearer', 'more_lively', 'better_calibrated', 'more_efficient', 'overall']) {
    if (!allowed.has(value[key])) throw new Error(`invalid judge field ${key}=${value[key]}`)
  }
  return value
}

async function judge(args) {
  const provider = providerOf(args)
  const key = requireKey(provider)
  if (!args.input) throw new Error('--input is required')
  const inputFile = path.resolve(ROOT, args.input)
  const run = JSON.parse(fs.readFileSync(inputFile, 'utf8'))
  const model = args.model || 'gemini-4-argon'
  const effort = args.effort || 'low'
  const workers = Number(args.concurrency || 2)
  const seed = crypto.randomBytes(16).toString('hex')
  const pairs = run.prompts.map((prompt) => {
    const byArm = Object.fromEntries(run.results.filter((r) => r.id === prompt.id).map((r) => [r.arm, r]))
    if (!byArm.baseline || !byArm.treatment) throw new Error(`missing arm for ${prompt.id}`)
    const flip = crypto.createHash('sha256').update(`${seed}:${prompt.id}`).digest()[0] % 2 === 1
    return {
      id: prompt.id,
      category: prompt.category,
      prompt,
      positions: { A: flip ? 'treatment' : 'baseline', B: flip ? 'baseline' : 'treatment' },
    }
  })
  const judgments = await pool(pairs, workers, async (pair) => {
    const byArm = Object.fromEntries(run.results.filter((r) => r.id === pair.id).map((r) => [r.arm, r]))
    const user = `【用户请求】\n${transcript(pair.prompt)}\n\n【回答 A】\n${byArm[pair.positions.A].content}\n\n【回答 B】\n${byArm[pair.positions.B].content}\n\n请输出 JSON 评判。`
    let lastError
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const result = await callModel(key, provider, {
          model,
          messages: [{ role: 'system', content: JUDGE_SYSTEM }, { role: 'user', content: user }],
          reasoningEffort: effort,
          responseFormat: { type: 'json_object' },
        })
        const verdict = parseJudgeJson(result.content)
        process.stderr.write(`[judge ${model}] ${pair.id} overall=${verdict.overall} warm=${verdict.warmer} clear=${verdict.clearer} lively=${verdict.more_lively} cal=${verdict.better_calibrated} eff=${verdict.more_efficient}\n`)
        return { id: pair.id, category: pair.category, positions: pair.positions, verdict, raw: result.content, elapsedMs: result.elapsedMs, usage: result.usage }
      } catch (error) {
        lastError = error
        if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 1200 * attempt))
      }
    }
    return { id: pair.id, category: pair.category, positions: pair.positions, error: String(lastError?.message || lastError) }
  })
  const output = {
    schemaVersion: 1,
    judgedAt: new Date().toISOString(),
    judgeModel: model,
    reasoningEffort: effort,
    seed,
    runModel: run.model,
    runStartedAt: run.startedAt,
    judgments,
  }
  const outFile = path.resolve(ROOT, args.out || path.join(path.dirname(inputFile), `judge-${model}.json`))
  writeJson(outFile, output)
  process.stdout.write(`${outFile}\n`)
}

const args = parseArgs(process.argv.slice(2))
const command = args._[0]
if (command === 'generate') await generate(args)
else if (command === 'judge') await judge(args)
else {
  process.stderr.write('Usage: run-eval.mjs generate|judge [options]\n')
  process.exitCode = 64
}
