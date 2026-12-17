import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const STATE_VERSION = 1
export const STATE_FILE_NAME = 'warm-collab-state.json'

const SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9._:=+-]{0,199}$/
const FORBIDDEN_IDS = new Set(['__proto__', 'prototype', 'constructor'])

export function validSessionId(value) {
  return typeof value === 'string' && SESSION_ID.test(value) && !FORBIDDEN_IDS.has(value)
}

function emptyState() {
  return { version: STATE_VERSION, sessions: Object.create(null) }
}

function normalizeEntry(raw) {
  if (typeof raw === 'boolean') return { enabled: raw, updatedAt: 0 }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || typeof raw.enabled !== 'boolean') return null
  const updatedAt = Number.isFinite(raw.updatedAt) && raw.updatedAt >= 0 ? raw.updatedAt : 0
  return { enabled: raw.enabled, updatedAt }
}

function normalizeState(raw) {
  const state = emptyState()
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return state
  const sessions = raw.sessions
  if (!sessions || typeof sessions !== 'object' || Array.isArray(sessions)) return state
  for (const [id, value] of Object.entries(sessions)) {
    if (!validSessionId(id)) continue
    const entry = normalizeEntry(value)
    if (entry) state.sessions[id] = entry
  }
  return state
}

function load(filePath, fsImpl) {
  let raw
  try {
    raw = fsImpl.readFileSync(filePath, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return { state: emptyState(), corrupt: false, readable: true }
    return { state: emptyState(), corrupt: false, readable: false }
  }
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new TypeError('state must be an object')
    if (parsed.version !== STATE_VERSION) throw new TypeError('unsupported state version')
    if (!parsed.sessions || typeof parsed.sessions !== 'object' || Array.isArray(parsed.sessions)) throw new TypeError('sessions must be an object')
    return { state: normalizeState(parsed), corrupt: false, readable: true }
  } catch {
    return { state: emptyState(), corrupt: true, readable: true }
  }
}

export function readStateFile(filePath, { fsImpl = fs } = {}) {
  return load(filePath, fsImpl).state
}

function writeState(filePath, state, fsImpl) {
  fsImpl.mkdirSync(path.dirname(filePath), { recursive: true })
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`
  try {
    fsImpl.writeFileSync(tmp, `${JSON.stringify({ version: STATE_VERSION, sessions: state.sessions }, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
    fsImpl.renameSync(tmp, filePath)
  } catch (error) {
    try { fsImpl.rmSync(tmp, { force: true }) } catch { /* best effort */ }
    throw error
  }
}

function tryReclaimAbandonedLock(lockPath, fsImpl) {
  let before
  try {
    before = fsImpl.statSync(lockPath)
    if (Date.now() - before.mtimeMs <= 5000) return false
    const pid = Number(fsImpl.readFileSync(lockPath, 'utf8'))
    if (Number.isSafeInteger(pid) && pid > 0) {
      try { process.kill(pid, 0); return false }
      catch (error) { if (error.code !== 'ESRCH') return false }
    }
  } catch { return false }
  // Checking abandoned above cannot be combined with unlinking atomically.
  // A single reclaim claim serializes that check-then-unlink window: without
  // it two contenders can both see the same stale lock, and the slower one
  // can delete the fresh lock the faster one has just created.
  const claimPath = `${lockPath}.claim`
  let claim
  try { claim = fsImpl.openSync(claimPath, 'wx', 0o600) }
  catch { return false }
  try {
    let current
    try { current = fsImpl.statSync(lockPath) } catch { return false }
    if (current.dev !== before.dev || current.ino !== before.ino || current.ctimeMs !== before.ctimeMs) return false
    fsImpl.unlinkSync(lockPath)
    return true
  } finally {
    try { fsImpl.closeSync(claim) } catch { /* best effort */ }
    try { fsImpl.unlinkSync(claimPath) } catch { /* best effort */ }
  }
}

async function acquireLock(filePath, fsImpl, timeoutMs = 2000) {
  const lockPath = `${filePath}.lock`
  const started = Date.now()
  for (;;) {
    try {
      const fd = fsImpl.openSync(lockPath, 'wx', 0o600)
      try {
        fsImpl.writeFileSync(fd, String(process.pid))
      } catch (error) {
        fsImpl.closeSync(fd)
        fsImpl.unlinkSync(lockPath)
        throw error
      }
      return () => {
        try {
          const owner = fsImpl.fstatSync(fd)
          const current = fsImpl.statSync(lockPath)
          if (current.dev === owner.dev && current.ino === owner.ino) fsImpl.unlinkSync(lockPath)
        } catch { /* lock already removed or replaced */ }
        finally { fsImpl.closeSync(fd) }
      }
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error
      try {
        if (tryReclaimAbandonedLock(lockPath, fsImpl)) continue
      } catch { /* lock disappeared between attempts */ }
      if (Date.now() - started > timeoutMs) {
        const timeout = new Error('state lock timeout')
        timeout.code = 'STATE_LOCK_TIMEOUT'
        throw timeout
      }
      await new Promise(resolve => setTimeout(resolve, 15))
    }
  }
}

export function createStore({
  filePath,
  defaultOn = true,
  now = Date.now,
  fsImpl = fs,
} = {}) {
  if (typeof filePath !== 'string' || filePath.length === 0) throw new TypeError('filePath is required')
  const fallback = defaultOn !== false

  let cached
  let stamp

  function snapshot() {
    let stat
    try {
      stat = fsImpl.statSync(filePath, { bigint: true })
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      cached = undefined
      stamp = undefined
      return emptyState()
    }
    const key = [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(':')
    if (cached && key === stamp) return cached
    const loaded = load(filePath, fsImpl)
    if (!loaded.readable || loaded.corrupt) throw new Error('state unavailable')
    cached = loaded.state
    stamp = key
    return cached
  }

  return Object.freeze({
    getEnabled(sessionId, { strict = false } = {}) {
      if (!validSessionId(sessionId)) return fallback
      try {
        return snapshot().sessions[sessionId]?.enabled ?? fallback
      } catch (error) {
        if (strict) throw error
        return cached?.sessions[sessionId]?.enabled ?? false
      }
    },

    async setEnabled(sessionId, enabled) {
      if (!validSessionId(sessionId)) throw new TypeError('invalid session id')
      if (typeof enabled !== 'boolean') throw new TypeError('enabled must be a boolean')
      fsImpl.mkdirSync(path.dirname(filePath), { recursive: true })
      const release = await acquireLock(filePath, fsImpl)
      try {
        const loaded = load(filePath, fsImpl)
        if (!loaded.readable) {
          const error = new Error('state file is not readable')
          error.code = 'STATE_READ_FAILED'
          throw error
        }
        if (loaded.corrupt) {
          fsImpl.copyFileSync(filePath, `${filePath}.corrupt-${Date.now()}`, fs.constants.COPYFILE_EXCL)
        }
        const state = loaded.corrupt && cached ? structuredClone(cached) : loaded.state
        state.sessions[sessionId] = { enabled, updatedAt: Number(now()) || Date.now() }
        writeState(filePath, state, fsImpl)
        cached = state
        stamp = undefined
        return enabled
      } finally {
        release()
      }
    },
  })
}

export function resolveStatePath(env = process.env) {
  const home = path.resolve(env.DSH_HOME || path.join(env.HOME || os.homedir(), '.dsh'))
  return path.join(home, STATE_FILE_NAME)
}
