import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const CLIENT_SOURCE = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8')

function loadClient() {
  let definition
  const sandbox = {
    AbortController, setTimeout, clearTimeout,
    window: { __ModuleLoader__: { load(def) { definition = def } } },
  }
  vm.createContext(sandbox)
  vm.runInContext(CLIENT_SOURCE, sandbox, { filename: 'client.js' })
  assert.ok(definition, 'client did not register a module')
  const React = {
    createElement() { return {} },
    useState(value) { return [value, () => {}] },
    useEffect() {},
    useRef(value) { return { current: value } },
  }
  const module = definition.factory(() => React)
  return { definition, module, React }
}

test('client module registers the expected identity and dependencies', () => {
  const { definition, module } = loadClient()
  assert.equal(definition.id, 'dsh-warm-collab')
  assert.equal(module.name, 'warm-collab')
  assert.equal(Array.from(module.inject).join(','), 'slots,locale')
  assert.equal(typeof module.apply, 'function')
})

test('apply registers zh/en locale strings and one composer-left switch', () => {
  const { module } = loadClient()
  const locales = []
  const injections = []
  const registrations = []
  const ctx = {
    locale: {
      register(ns, dict) { locales.push({ ns, dict }); return () => {} },
      bind(ns) { return (key) => locales.find((x) => x.ns === ns)?.dict.zh?.[key] ?? key },
    },
    slots: {
      inject(slotName, callback) { injections.push(slotName); return callback() },
      register(options, component) { registrations.push({ options, component }); return () => {} },
    },
    effect(fn) { return fn() },
  }
  module.apply(ctx)
  assert.equal(locales.length, 1)
  assert.equal(locales[0].ns, 'warm-collab')
  for (const lang of ['zh', 'en']) {
    const d = locales[0].dict[lang]
    assert.ok(d)
    for (const key of ['label', 'title.on', 'title.off', 'aria.on', 'aria.off', 'intensity.gentle', 'intensity.balanced', 'intensity.expressive']) {
      assert.equal(typeof d[key], 'string', `${lang}.${key}`)
      assert.ok(d[key].length > 0)
    }
  }
  assert.deepEqual(injections, ['conversation.input.left'])
  assert.equal(registrations.length, 1)
  const { options, component } = registrations[0]
  assert.equal(options.name, 'conversation.input.left')
  assert.equal(options.id, 'warm-collab')
  assert.ok(options.order > 0 && options.order < 100)
  assert.equal(typeof component, 'function')
})

test('state API uses same-origin authenticated route and validates the payload', async () => {
  const { module } = loadClient()
  const { readState, writeState } = module.__test
  const calls = []
  const fakeFetch = async (url, init) => {
    calls.push({ url, init })
    return { ok: true, json: async () => ({ ok: true, sessionId: 'session-a', enabled: true, intensity: 'balanced', defaultOn: true }) }
  }
  const state = await readState('session-a', fakeFetch)
  assert.equal(state.enabled, true)
  assert.equal(calls[0].url, '/dsh-warm-collab/state?sessionId=session-a')
  assert.equal(calls[0].init.method, 'GET')
  assert.equal(calls[0].init.credentials, 'same-origin')
  assert.equal(calls[0].init.cache, 'no-store')

  const write = await writeState('session-a', false, fakeFetch)
  assert.equal(write.enabled, true)
  assert.equal(calls[1].init.method, 'POST')
  assert.equal(calls[1].init.credentials, 'same-origin')
  assert.equal(calls[1].init.headers['content-type'], 'application/json')
  assert.deepEqual(JSON.parse(calls[1].init.body), { sessionId: 'session-a', enabled: false })
})

test('state API rejects HTTP errors, malformed replies and failed writes', async () => {
  const { module } = loadClient()
  const { readState, writeState } = module.__test
  await assert.rejects(readState('session-a', async () => ({ ok: false, status: 401, json: async () => ({}) })), /state/i)
  await assert.rejects(readState('session-a', async () => ({ ok: true, json: async () => ({ ok: true, enabled: 'yes' }) })), /state/i)
  await assert.rejects(writeState('session-a', true, async () => ({ ok: true, json: async () => ({ ok: false }) })), /reject/i)
  await assert.rejects(writeState('session-a', 'true', async () => ({ ok: true, json: async () => ({ ok: true }) })), /boolean/i)
  await assert.rejects(readState('', async () => ({ ok: true, json: async () => ({ ok: true, enabled: true }) })), /session/i)
})

test('client source stays self-contained and theme-token based', () => {
  assert.doesNotMatch(CLIENT_SOURCE, /^\s*(?:import|export)\s/m)
  assert.doesNotMatch(CLIENT_SOURCE, /require\(['"](?!react['"])/)
  assert.doesNotMatch(CLIENT_SOURCE, /document\.body|window\.fetch\s*=|eval\s*\(|new Function/)
  assert.match(CLIENT_SOURCE, /--dsw-alias-/)
  assert.match(CLIENT_SOURCE, /role:\s*'switch'/)
  assert.match(CLIENT_SOURCE, /aria-checked/)
  assert.match(CLIENT_SOURCE, /navigator\.language|locale\.bind/)
})

test('switch uses the chosen 2A spectrum-bars glyph instead of a sun', () => {
  assert.match(CLIENT_SOURCE, /SpectrumGlyph/)
  for (const color of ['#FF6B5E', '#FFA45F', '#FFC857']) {
    assert.ok(CLIENT_SOURCE.includes(color), `missing 2A spectrum colour ${color}`)
  }
  assert.ok(!CLIENT_SOURCE.includes('#B696FF'), 'the cool violet should have been warmed away')
  assert.doesNotMatch(CLIENT_SOURCE, /rotate\(/, 'switch bars should be upright')
  const barSizes = [...CLIENT_SOURCE.matchAll(/width: ([\d.]+), height: [\d.]+, rx: ([\d.]+), color:/g)]
    .map((match) => [Number(match[1]), Number(match[2])])
  assert.deepEqual(barSizes, [[3.4, 1.7], [3.4, 1.7], [3.4, 1.7]], 'all three bars should be thicker')
  assert.match(CLIENT_SOURCE, /marginLeft:\s*'-8px'/, 'switch should sit closer to the full-access control')
  assert.doesNotMatch(CLIENT_SOURCE, /SunGlyph|太阳/)
  for (const file of ['../README.md', '../locale/zh.json', '../locale/en.json']) {
    const text = fs.readFileSync(new URL(file, import.meta.url), 'utf8')
    assert.doesNotMatch(text, /太阳|sun icon/i, `${file} still describes a sun icon`)
    assert.match(text, /色谱短条|spectrum/i, `${file} should describe the spectrum-bars icon`)
  }
})

test('timed out POST is aborted and confirmed by GET even if the reply was lost', async () => {
  const { writeAndConfirm } = loadClient().module.__test
  const methods = []
  const result = await writeAndConfirm('a', false, async (_, init) => {
    methods.push(init.method)
    if (init.method === 'POST') return new Promise((_, reject) => {
      init.signal.addEventListener('abort', () => reject(init.signal.reason))
    })
    return { ok: true, json: async () => ({ ok: true, sessionId: 'a', enabled: false }) }
  }, 10)
  assert.deepEqual(methods, ['POST', 'GET'])
  assert.equal(result.enabled, false)
  assert.ok(!result.writeError)
})

test('failed write reflects server state and a failed confirmation allows retry', async () => {
  const { writeAndConfirm } = loadClient().module.__test
  const result = await writeAndConfirm('a', false, async (_, init) => {
    if (init.method === 'POST') throw new Error('offline')
    return { ok: true, json: async () => ({ ok: true, sessionId: 'a', enabled: true }) }
  })
  assert.equal(result.enabled, true)
  assert.equal(result.writeError, true)
  await assert.rejects(writeAndConfirm('a', true, async () => { throw new Error('offline') }), /offline/)
})
