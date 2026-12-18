import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

test('manifest is a private, dependency-free DSH bundle with client half', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.name, 'dsh-warm-collab')
  assert.equal(pkg.private, true)
  assert.equal(pkg.type, 'module')
  assert.match(pkg.version, /^0\.1\.1$/)
  assert.equal(pkg.dependencies, undefined)
  assert.equal(pkg.exports['.'], './index.js')
  assert.equal(pkg.exports['./client'], './client.js')
  assert.equal(pkg.exports['./icon'], './icon.svg')
  assert.equal(pkg.exports['./locale/*.json'], './locale/*.json')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.equal(pkg.dsh.client.immediately, true)
  assert.ok(pkg.engines.dsh.includes('0.3.0'))
  for (const mandatory of ['index.js', 'client.js', 'lib', 'cordis.patch.yml', 'locale', 'icon.svg', 'docs', 'test', 'eval', 'README.md']) {
    assert.ok(pkg.files.includes(mandatory), `files missing ${mandatory}`)
  }
  assert.equal(pkg.scripts.test, 'node --test test/*.test.mjs')
})

test('cordis patch inserts one enabled row with balanced defaults', () => {
  const patch = read('cordis.patch.yml')
  assert.match(patch, /^- insert:/m)
  assert.match(patch, /id:\s*warm-collab/m)
  assert.match(patch, /name:\s*dsh-warm-collab/m)
  assert.match(patch, /defaultOn:\s*true/m)
  assert.match(patch, /intensity:\s*balanced/m)
  assert.doesNotMatch(patch, /disabled:\s*true/)
})

test('locale metadata is complete in English and Chinese', () => {
  for (const [lang, expected] of [['en', 'Warm Collab'], ['zh', '暖流']]) {
    const d = JSON.parse(read(`locale/${lang}.json`))
    assert.ok(d.meta.title.includes(expected))
    assert.ok(d.meta.description.length >= 30)
    assert.ok(d.meta.description.includes('1214') || d.meta.description.includes('DeepSeek'))
    assert.equal(d.meta.detail, undefined)
  }
})

test('icon is an original self-contained SVG sized for the plugin manager', () => {
  const svg = read('icon.svg')
  assert.ok(Buffer.byteLength(svg) < 256 * 1024)
  assert.match(svg, /<svg[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)
  assert.match(svg, /viewBox="0 0 36 36"/)
  assert.match(svg, /width="36"/)
  assert.match(svg, /height="36"/)
  for (const forbidden of [/<script/i, /<text/i, /<image/i, /<foreignObject/i, /\son[a-z]+\s*=/i, /<style/i, /href=/i]) {
    assert.doesNotMatch(svg, forbidden)
  }
  const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1])
  assert.equal(new Set(ids).size, ids.length)
  assert.ok(svg.includes('linearGradient'))
  for (const color of ['#FF6B5E', '#FFA45F', '#FFC857']) assert.ok(svg.includes(color), `icon should use warm 2A colour ${color}`)
  assert.ok(!svg.includes('#B696FF'), 'icon should not keep the old cool violet')
  assert.equal((svg.match(/<rect\b/g) || []).length, 3, 'icon should be the three spectrum bars')
  assert.doesNotMatch(svg, /#C2410C|#D97706|warmCollabStroke/)
})

test('documentation exists and makes only bounded, honest claims', () => {
  const readme = read('README.md')
  assert.ok(readme.length > 1200)
  for (const topic of ['conversation.input.left', 'warm-collab-state.json', 'defaultOn', 'intensity', 'DSH', '1214', '卸载', '回滚']) {
    assert.ok(readme.includes(topic), `README missing ${topic}`)
  }
  assert.ok(read('LICENSE').includes('MIT License'))
  const detail = read('docs/DETAIL.md')
  assert.ok(detail.length > 200)
  assert.ok(detail.includes('暖流') || detail.includes('warm'))
})
