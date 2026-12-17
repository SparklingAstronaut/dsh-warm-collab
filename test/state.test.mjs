import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  STATE_VERSION,
  createStore,
  readStateFile,
  resolveStatePath,
  validSessionId,
} from '../lib/state.js'

function tempFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warm-collab-state-'))
  return { dir, file: path.join(dir, 'warm-collab-state.json') }
}

test('missing state follows defaultOn for every valid session', (t) => {
  const { dir, file } = tempFile()
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const on = createStore({ filePath: file, defaultOn: true })
  const off = createStore({ filePath: file, defaultOn: false })
  assert.equal(on.getEnabled('session-a'), true)
  assert.equal(off.getEnabled('session-a'), false)
  assert.equal(fs.existsSync(file), false)
})

test('toggle is isolated per session, persistent and reloads from disk', (t) => {
  const { dir, file } = tempFile()
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  let now = 1000
  const store = createStore({ filePath: file, defaultOn: true, now: () => now++ })
  assert.equal(store.setEnabled('session-a', false), false)
  assert.equal(store.getEnabled('session-a'), false)
  assert.equal(store.getEnabled('session-b'), true)
  assert.equal(store.getEnabled('session-c'), true)
  assert.equal(store.setEnabled('session-b', false), false)
  assert.equal(store.setEnabled('session-a', true), true)
  assert.equal(store.getEnabled('session-a'), true)
  assert.equal(store.getEnabled('session-b'), false)
  const reloaded = createStore({ filePath: file, defaultOn: true })
  assert.equal(reloaded.getEnabled('session-a'), true)
  assert.equal(reloaded.getEnabled('session-b'), false)
  assert.equal(reloaded.getEnabled('session-new'), true)
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'))
  assert.equal(doc.version, STATE_VERSION)
  assert.deepEqual(Object.keys(doc.sessions).sort(), ['session-a', 'session-b'])
  assert.equal(typeof doc.sessions['session-a'].updatedAt, 'number')
})

test('defaultOff stores an explicit opt-in for one session only', (t) => {
  const { dir, file } = tempFile()
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const store = createStore({ filePath: file, defaultOn: false })
  assert.equal(store.getEnabled('session-a'), false)
  store.setEnabled('session-a', true)
  assert.equal(store.getEnabled('session-a'), true)
  assert.equal(store.getEnabled('session-b'), false)
})

test('session identifiers reject unsafe or malformed keys', () => {
  for (const ok of ['session-123', 'abc', 'A.b_c:d-9', 'x'.repeat(200)]) assert.equal(validSessionId(ok), true, ok)
  for (const bad of ['', ' ', '__proto__', 'constructor', 'prototype', '../x', 'a/b', 'a b', 'x'.repeat(201), '号', null, 7]) {
    assert.equal(validSessionId(bad), false, String(bad))
  }
})

test('store rejects invalid session ids without creating a file', (t) => {
  const { dir, file } = tempFile()
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const store = createStore({ filePath: file })
  for (const bad of ['', '__proto__', 'constructor', '../escape']) {
    assert.equal(store.getEnabled(bad), true)
    assert.throws(() => store.setEnabled(bad, false), /invalid session/i)
  }
  assert.equal(fs.existsSync(file), false)
})

test('corrupt state falls back to default and is preserved before the next write', (t) => {
  const { dir, file } = tempFile()
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  fs.writeFileSync(file, '{not-json', 'utf8')
  let now = 1700000000000
  const store = createStore({ filePath: file, defaultOn: true, now: () => now })
  assert.equal(store.getEnabled('session-a'), true)
  store.setEnabled('session-a', false)
  assert.equal(store.getEnabled('session-a'), false)
  const backups = fs.readdirSync(dir).filter((name) => name.startsWith('warm-collab-state.json.corrupt-'))
  assert.equal(backups.length, 1)
  assert.equal(fs.readFileSync(path.join(dir, backups[0]), 'utf8'), '{not-json')
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).sessions['session-a'].enabled, false)
})

test('malformed entries and legacy boolean values are normalized on read', (t) => {
  const { dir, file } = tempFile()
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  fs.writeFileSync(file, JSON.stringify({
    version: 1,
    sessions: {
      'session-bool-false': false,
      'session-bool-true': true,
      'session-object': { enabled: false, updatedAt: 123 },
      'session-bad-value': { enabled: 'yes' },
      'bad id': { enabled: false },
    },
  }))
  const store = createStore({ filePath: file, defaultOn: true })
  assert.equal(store.getEnabled('session-bool-false'), false)
  assert.equal(store.getEnabled('session-bool-true'), true)
  assert.equal(store.getEnabled('session-object'), false)
  assert.equal(store.getEnabled('session-bad-value'), true)
  assert.equal(store.getEnabled('bad id'), true)
})

test('state stays bounded by pruning the oldest sessions', (t) => {
  const { dir, file } = tempFile()
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  let now = 100
  const store = createStore({ filePath: file, defaultOn: true, maxSessions: 2, now: () => now++ })
  store.setEnabled('session-a', false)
  store.setEnabled('session-b', false)
  store.setEnabled('session-c', false)
  const doc = readStateFile(file)
  assert.deepEqual(Object.keys(doc.sessions).sort(), ['session-b', 'session-c'])
  assert.equal(store.getEnabled('session-a'), true)
})

test('resolveStatePath is profile-local and stays inside DSH_HOME', () => {
  const home = path.join(os.tmpdir(), 'warm-home')
  const profile = path.join(home, 'profiles', 'desktop')
  assert.equal(
    resolveStatePath({ DSH_HOME: home, DSH_PROFILE: 'desktop', DSH_PROFILE_DIR: profile }),
    path.join(profile, 'warm-collab-state.json'),
  )
  assert.equal(
    resolveStatePath({ DSH_HOME: home, DSH_PROFILE: 'desktop', DSH_PROFILE_DIR: '/tmp/outside' }),
    path.join(home, 'profiles', 'desktop', 'warm-collab-state.json'),
  )
  assert.equal(
    resolveStatePath({ DSH_HOME: home }),
    path.join(home, 'warm-collab-state.json'),
  )
})

