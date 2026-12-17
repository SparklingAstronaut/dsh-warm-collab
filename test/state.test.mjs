import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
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
  assert.deepEqual(Object.keys(doc.sessions).sort(), ['session-b'])
  assert.equal(typeof doc.sessions['session-b'].updatedAt, 'number')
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

test('default-equivalent entries are omitted and non-default preferences are never evicted', (t) => {
  const { dir, file } = tempFile()
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  let now = 100
  const store = createStore({ filePath: file, defaultOn: true, now: () => now++ })
  for (const id of ['session-a', 'session-b', 'session-c', 'session-d']) store.setEnabled(id, false)
  store.setEnabled('session-b', true) // back to default: no need to persist
  assert.equal(store.getEnabled('session-b'), true)
  const doc = readStateFile(file)
  assert.deepEqual(Object.keys(doc.sessions).sort(), ['session-a', 'session-c', 'session-d'])
  assert.equal(doc.sessions['session-b'], undefined)
  // A later default change must not be able to flip an explicit saved preference.
  const asDefaultOff = createStore({ filePath: file, defaultOn: false })
  assert.equal(asDefaultOff.getEnabled('session-a'), false)
  assert.equal(asDefaultOff.getEnabled('session-b'), false)
})

test('state with an unknown schema version is backed up before writing', (t) => {
  const { dir, file } = tempFile()
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  fs.writeFileSync(file, JSON.stringify({ version: 999, sessions: { 'session-a': { enabled: false, updatedAt: 1 } } }))
  const store = createStore({ filePath: file, defaultOn: true })
  assert.equal(store.getEnabled('session-a'), true)
  store.setEnabled('session-b', false)
  const backups = fs.readdirSync(dir).filter((name) => name.includes('.corrupt-'))
  assert.equal(backups.length, 1)
  assert.match(fs.readFileSync(path.join(dir, backups[0]), 'utf8'), /"version":999/)
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(file, 'utf8')).sessions), ['session-b'])
})

test('an unreadable state file is never silently overwritten', (t) => {
  const { dir, file } = tempFile()
  t.after(() => {
    try { fs.chmodSync(file, 0o600) } catch {}
    fs.rmSync(dir, { recursive: true, force: true })
  })
  const original = JSON.stringify({ version: 1, sessions: { 'session-a': { enabled: false, updatedAt: 1 } } })
  fs.writeFileSync(file, original)
  fs.chmodSync(file, 0o000)
  const store = createStore({ filePath: file, defaultOn: true })
  assert.throws(() => store.setEnabled('session-b', false), /not readable/i)
  fs.chmodSync(file, 0o600)
  assert.equal(fs.readFileSync(file, 'utf8'), original)
  assert.equal(fs.readdirSync(dir).filter((name) => name.includes('.corrupt-')).length, 0)
})

test('two processes sharing the state file do not lose each other\'s updates', async (t) => {
  const { dir, file } = tempFile()
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const stateUrl = new URL('../lib/state.js', import.meta.url).href
  const script = `
    import fs from 'node:fs';
    import { createStore } from ${JSON.stringify(stateUrl)};
    const { STATE_FILE, SESSION_ID, GO_FILE, READY_FILE } = process.env;
    fs.writeFileSync(READY_FILE, 'ready');
    while (!fs.existsSync(GO_FILE)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
    createStore({ filePath: STATE_FILE, defaultOn: true }).setEnabled(SESSION_ID, false);
  `
  const children = ['session-a', 'session-b'].map((id) => {
    const ready = path.join(dir, `${id}.ready`)
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], {
      env: { ...process.env, STATE_FILE: file, SESSION_ID: id, GO_FILE: path.join(dir, 'go'), READY_FILE: ready },
      stdio: ['ignore', 'ignore', 'pipe'],
    })
    t.after(() => { try { child.kill('SIGKILL') } catch {} })
    return { child, ready }
  })
  const deadline = Date.now() + 5000
  while (!children.every(({ ready }) => fs.existsSync(ready))) {
    if (Date.now() > deadline) throw new Error('children did not reach the barrier')
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  fs.writeFileSync(path.join(dir, 'go'), 'go')
  const codes = await Promise.all(children.map(({ child }) => new Promise((resolve, reject) => {
    child.on('error', reject)
    child.on('exit', (code) => resolve(code))
  })))
  assert.deepEqual(codes, [0, 0])
  const doc = readStateFile(file)
  assert.equal(doc.sessions['session-a']?.enabled, false)
  assert.equal(doc.sessions['session-b']?.enabled, false)
})

test('resolveStatePath is stable under DSH_HOME across profile-launched environments', () => {
  const home = path.join(os.tmpdir(), 'warm-home')
  assert.equal(
    resolveStatePath({ DSH_HOME: home, DSH_PROFILE: 'desktop', DSH_PROFILE_DIR: path.join(home, 'profiles', 'desktop') }),
    path.join(home, 'warm-collab-state.json'),
  )
  assert.equal(
    resolveStatePath({ DSH_HOME: home, DSH_PROFILE: 'desktop', DSH_PROFILE_DIR: '/tmp/outside' }),
    path.join(home, 'warm-collab-state.json'),
  )
  assert.equal(
    resolveStatePath({ DSH_HOME: home }),
    path.join(home, 'warm-collab-state.json'),
  )
})
