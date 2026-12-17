import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { apply, inject, name, ROUTE_STATE } from '../index.js'
import { SECTION_NAME, STYLE_ORDER, renderPrompt } from '../lib/prompt.js'

function makeHost({ stateFile, config = {} } = {}) {
  const sections = []
  const routes = new Map()
  const disposers = []
  const ctx = {
    effect(fn) {
      const dispose = fn()
      if (typeof dispose === 'function') disposers.push(dispose)
      return dispose
    },
    systemPrompt: {
      section(definition) {
        sections.push(definition)
        return () => { definition.__disposed = true }
      },
    },
    inject(deps, callback) {
      assert.deepEqual(deps, ['webServer'])
      const scope = {
        webServer: {
          register(route) {
            routes.set(route.path, route)
            return () => routes.delete(route.path)
          },
        },
        effect: ctx.effect,
      }
      callback(scope)
      return () => {}
    },
  }
  apply(ctx, { stateFile, ...config })
  return { sections, routes, route: routes.get(ROUTE_STATE), disposers }
}

function makeReq({
  method = 'GET', url = '/', headers = {}, body,
  remoteAddress = '127.0.0.1', host = '127.0.0.1:64892', encrypted = false,
} = {}) {
  const chunks = body === undefined ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))]
  const stream = Readable.from(chunks)
  stream.method = method
  stream.url = url
  stream.headers = { ...(host === null ? {} : { host }), ...headers }
  stream.socket = remoteAddress === null ? {} : { remoteAddress, encrypted }
  return stream
}

function makeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(key, value) { this.headers[key.toLowerCase()] = value },
    writeHead(code, headers = {}) { this.statusCode = code; for (const [k, v] of Object.entries(headers)) this.headers[k.toLowerCase()] = v },
    end(chunk = '') { this.body += chunk },
  }
}

async function call(route, options = {}) {
  const res = makeRes()
  await route.handler(makeReq(options), res)
  let json
  try { json = JSON.parse(res.body) } catch { json = undefined }
  return { status: res.statusCode, headers: res.headers, json, raw: res.body }
}

function tempState(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warm-collab-host-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return path.join(dir, 'warm-collab-state.json')
}

test('host exports the expected plugin identity and required service', () => {
  assert.equal(name, 'warm-collab')
  assert.deepEqual(inject, ['systemPrompt'])
  assert.equal(ROUTE_STATE, '/dsh-warm-collab/state')
})

test('invalid configuration is rejected instead of silently changing behavior', (t) => {
  const file = tempState(t)
  assert.throws(() => makeHost({ stateFile: file, config: { defaultOn: 'false' } }), /defaultOn must be boolean/i)
  assert.throws(() => makeHost({ stateFile: file, config: { intensity: 'extreme' } }), /intensity.*invalid/i)
  assert.equal(fs.existsSync(file), false)
})

test('host registers one late, literal, non-complete prompt section with retirement text', (t) => {
  const host = makeHost({ stateFile: tempState(t) })
  assert.equal(host.sections.length, 1)
  const section = host.sections[0]
  assert.equal(section.name, SECTION_NAME)
  assert.equal(section.order, STYLE_ORDER)
  assert.equal(section.interpolate, false)
  assert.notEqual(section.complete, true)
  assert.equal(typeof section.text, 'function')
  assert.ok(typeof section.retirement === 'string' && section.retirement.length > 10)
})

test('prompt is injected per enabled session only and defaults on', (t) => {
  const host = makeHost({ stateFile: tempState(t) })
  const section = host.sections[0]
  assert.equal(section.text({}), '')
  assert.equal(section.text({ session: {} }), '')
  assert.equal(section.text({ session: { id: 'session-a' } }), renderPrompt('balanced'))
  assert.equal(section.text({ session: { id: 'session-b' } }), renderPrompt('balanced'))
  assert.equal(section.text({ agent: { session: { id: 'session-a' } } }), renderPrompt('balanced'))
})

test('GET and POST drive one session without leaking into another', async (t) => {
  const file = tempState(t)
  const host = makeHost({ stateFile: file })
  assert.equal(host.route.kind, 'exact')
  assert.equal(host.route.path, ROUTE_STATE)
  assert.equal(host.route.auth, undefined, 'omitting auth keeps the server default: required')

  let r = await call(host.route, { url: `${ROUTE_STATE}?sessionId=session-a` })
  assert.equal(r.status, 200)
  assert.deepEqual(r.json, { ok: true, sessionId: 'session-a', enabled: true, intensity: 'balanced', defaultOn: true })

  r = await call(host.route, {
    method: 'POST',
    headers: { origin: 'http://127.0.0.1:64892', 'content-type': 'application/json; charset=utf-8' },
    body: { sessionId: 'session-a', enabled: false },
  })
  assert.equal(r.status, 200)
  assert.equal(r.json.enabled, false)
  assert.equal(host.sections[0].text({ session: { id: 'session-a' } }), '')
  assert.equal(host.sections[0].text({ session: { id: 'session-b' } }), renderPrompt('balanced'))

  const reloaded = makeHost({ stateFile: file })
  assert.equal(reloaded.sections[0].text({ session: { id: 'session-a' } }), '')
  assert.equal(reloaded.sections[0].text({ session: { id: 'session-b' } }), renderPrompt('balanced'))

  r = await call(reloaded.route, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { sessionId: 'session-a', enabled: true },
  })
  assert.equal(r.json.enabled, true)
  assert.equal(reloaded.sections[0].text({ session: { id: 'session-a' } }), renderPrompt('balanced'))
})

test('defaultOff and intensity overrides apply only to unspecified defaults', async (t) => {
  const file = tempState(t)
  const host = makeHost({ stateFile: file, config: { defaultOn: false, intensity: 'gentle' } })
  let r = await call(host.route, { url: `${ROUTE_STATE}?sessionId=session-c` })
  assert.equal(r.json.enabled, false)
  assert.equal(r.json.defaultOn, false)
  assert.equal(r.json.intensity, 'gentle')
  assert.equal(host.sections[0].text({ session: { id: 'session-c' } }), '')
  await call(host.route, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { sessionId: 'session-c', enabled: true },
  })
  assert.equal(host.sections[0].text({ session: { id: 'session-c' } }), renderPrompt('gentle'))
})

test('route rejects cross-origin, non-loopback, malformed and oversized requests', async (t) => {
  const file = tempState(t)
  const host = makeHost({ stateFile: file })
  let r = await call(host.route, {
    method: 'POST', url: ROUTE_STATE, headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
    body: { sessionId: 'session-a', enabled: false },
  })
  assert.equal(r.status, 403)
  assert.equal(host.sections[0].text({ session: { id: 'session-a' } }), renderPrompt('balanced'))

  r = await call(host.route, { url: `${ROUTE_STATE}?sessionId=session-a`, headers: { 'sec-fetch-site': 'cross-site' } })
  assert.equal(r.status, 403)
  r = await call(host.route, { url: `${ROUTE_STATE}?sessionId=session-a`, headers: { 'sec-fetch-site': 'same-site' } })
  assert.equal(r.status, 403)
  r = await call(host.route, { url: `${ROUTE_STATE}?sessionId=session-a`, remoteAddress: '10.0.0.7' })
  assert.equal(r.status, 403)
  r = await call(host.route, { url: `${ROUTE_STATE}?sessionId=session-a`, remoteAddress: '7f00:1::1' })
  assert.equal(r.status, 403)
  r = await call(host.route, { url: `${ROUTE_STATE}?sessionId=session-a`, remoteAddress: null })
  assert.equal(r.status, 403)
  r = await call(host.route, { url: `${ROUTE_STATE}?sessionId=session-a`, host: null })
  assert.equal(r.status, 403)
  r = await call(host.route, { url: `${ROUTE_STATE}?sessionId=session-a`, headers: { origin: 'https://127.0.0.1:64892' } })
  assert.equal(r.status, 403)
  r = await call(host.route, { url: `${ROUTE_STATE}?sessionId=session-a`, encrypted: true, headers: { origin: 'https://127.0.0.1:64892' } })
  assert.equal(r.status, 200)

  r = await call(host.route, { url: `${ROUTE_STATE}?sessionId=${'x'.repeat(201)}` })
  assert.equal(r.status, 400)
  r = await call(host.route, { url: ROUTE_STATE })
  assert.equal(r.status, 400)

  r = await call(host.route, { method: 'POST', url: ROUTE_STATE, headers: { 'content-type': 'text/plain' }, body: '{}' })
  assert.equal(r.status, 415)
  r = await call(host.route, { method: 'POST', url: ROUTE_STATE, headers: { 'content-type': 'application/json' }, body: '{bad' })
  assert.equal(r.status, 400)
  r = await call(host.route, {
    method: 'POST', url: ROUTE_STATE, headers: { 'content-type': 'application/json' },
    body: { sessionId: 'session-a', enabled: 'false' },
  })
  assert.equal(r.status, 400)
  r = await call(host.route, {
    method: 'POST', url: ROUTE_STATE, headers: { 'content-type': 'application/json' },
    body: { sessionId: '__proto__', enabled: false },
  })
  assert.equal(r.status, 400)
  r = await call(host.route, {
    method: 'POST', url: ROUTE_STATE, headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: 'session-a', enabled: false, pad: 'x'.repeat(9000) }),
  })
  assert.equal(r.status, 413)
  assert.equal(fs.existsSync(file), false)
})

test('unsupported methods get 405 and state write failure returns a contained 500', async (t) => {
  const file = tempState(t)
  const host = makeHost({ stateFile: file })
  let r = await call(host.route, { method: 'DELETE', url: ROUTE_STATE })
  assert.equal(r.status, 405)
  assert.match(r.headers.allow, /GET/)

  const blockedParent = path.join(path.dirname(file), 'not-a-directory')
  fs.writeFileSync(blockedParent, 'x')
  const broken = makeHost({ stateFile: path.join(blockedParent, 'state.json') })
  r = await call(broken.route, {
    method: 'POST', url: ROUTE_STATE, headers: { 'content-type': 'application/json' },
    body: { sessionId: 'session-a', enabled: false },
  })
  assert.equal(r.status, 500)
  assert.equal(r.json.ok, false)
  assert.equal(r.json.error, 'state_write_failed')
  assert.doesNotMatch(r.raw, /ENOTDIR|not-a-directory/)
})

test('runtime host code has no network, credential, shell or shared-file side effects', () => {
  const source = fs.readFileSync(new URL('../index.js', import.meta.url), 'utf8')
  const state = fs.readFileSync(new URL('../lib/state.js', import.meta.url), 'utf8')
  for (const [label, text] of [['index.js', source], ['lib/state.js', state]]) {
    assert.doesNotMatch(text, /\bfetch\s*\(|node:https?|node:net\b|node:child_process|credentials|process\.env\.OPENCODE/i, label)
  }
  assert.doesNotMatch(source, /process\.env\[/)
  assert.match(state, /renameSync/) // atomic persistence
})

test('read failures preserve disabled sessions, report 503 and recover', async t => {
  const file = tempState(t)
  const host = makeHost({ stateFile: file })
  const prompt = () => host.sections[0].text({ session: { id: 'a' } })
  const get = () => call(host.route, { url: ROUTE_STATE + '?sessionId=a' })
  fs.writeFileSync(file, JSON.stringify({ version: 1, sessions: { a: false } }))
  assert.equal(prompt(), '')
  fs.unlinkSync(file)
  fs.mkdirSync(file)
  assert.equal(prompt(), '')
  assert.equal((await get()).status, 503)
  assert.equal(makeHost({ stateFile: file }).sections[0].text({ session: { id: 'a' } }), '')
  fs.rmdirSync(file)
  fs.writeFileSync(file, JSON.stringify({ version: 1, sessions: { a: true } }))
  assert.equal((await get()).json.enabled, true)
  assert.equal(prompt(), renderPrompt('balanced'))
})
