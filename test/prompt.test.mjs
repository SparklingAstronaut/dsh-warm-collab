import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_INTENSITY,
  INTENSITIES,
  SECTION_NAME,
  STYLE_ORDER,
  normalizeIntensity,
  renderPrompt,
} from '../lib/prompt.js'

test('prompt metadata is stable and ordered after the deployment persona', () => {
  assert.equal(SECTION_NAME, 'warm-collab:style')
  assert.ok(STYLE_ORDER > 10200)
  assert.equal(DEFAULT_INTENSITY, 'balanced')
  assert.deepEqual(INTENSITIES, ['gentle', 'balanced', 'expressive'])
})

test('unknown or missing intensity falls back to balanced', () => {
  for (const value of [undefined, null, '', 'loud', 'BALANCED', 2]) {
    assert.equal(normalizeIntensity(value), 'balanced')
  }
  assert.equal(normalizeIntensity('gentle'), 'gentle')
  assert.equal(normalizeIntensity('expressive'), 'expressive')
})

test('balanced prompt carries the complete warm-collaboration contract', () => {
  const text = renderPrompt('balanced')
  assert.match(text, /^【温暖协作风格 · 平衡档】/)
  for (const phrase of [
    '温暖、敏锐、靠得住',
    '先接住我真正关心的事',
    '温暖不等于长篇',
    '不揣测我没说出口的经历',
    '该果断时给倾向和理由',
    '不为了显得聪明而猜',
    '真诚帮不等于顺着说',
    '不为让我舒服而附和',
    '无害但敏感的话题照常给有用信息',
    '确实有害的请求简短拒绝',
    '代码、命令、数据、引用、公式和正式交付物',
    '不把对话口吻写进代码',
  ]) {
    assert.ok(text.includes(phrase), `missing contract phrase: ${phrase}`)
  }
  assert.doesNotMatch(text, /GPT|OpenAI|Gemini|Claude/i)
  assert.doesNotMatch(text, /\{\{|<[^>]+>/)
})

test('all intensities are bounded, deterministic and keep the hard guardrails', () => {
  for (const intensity of INTENSITIES) {
    const first = renderPrompt(intensity)
    const second = renderPrompt(intensity)
    assert.equal(first, second)
    assert.equal(first, first.trim())
    assert.ok(first.length >= 500 && first.length <= 1200, `${intensity}: ${first.length} chars`)
    for (const guard of ['不为了显得聪明而猜', '不为让我舒服而附和', '确实有害的请求简短拒绝', '不虚构自己的经历', '具体技术细节、标准库行为', '代码、命令、数据、引用、公式']) {
      assert.ok(first.includes(guard), `${intensity} missing ${guard}`)
    }
  }
  assert.match(renderPrompt('gentle'), /轻暖档/)
  assert.match(renderPrompt('expressive'), /生动档/)
  assert.notEqual(renderPrompt('gentle'), renderPrompt('balanced'))
  assert.notEqual(renderPrompt('expressive'), renderPrompt('balanced'))
})

test('gentle lowers performance and expressive raises vividness without changing safety', () => {
  const gentle = renderPrompt('gentle')
  const expressive = renderPrompt('expressive')
  assert.match(gentle, /少用修辞和刻意幽默/)
  assert.match(expressive, /比喻、独到角度和一点机智/)
  assert.doesNotMatch(gentle, /可以自然幽默/)
  assert.doesNotMatch(expressive, /少用修辞和刻意幽默/)
})
