import test from 'node:test'
import assert from 'node:assert/strict'

test('median averages the middle pair and preserves odd medians', async () => {
  const { median } = await import('../eval/stats.mjs')
  assert.equal(median([6, 2, 3, 8]), 4.5)
  assert.equal(median([8, 1, 5]), 5)
})
