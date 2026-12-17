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

export function createStore({
  filePath,
  defaultOn = true,
  maxSessions = 2000,
  now = Date.now,
  fsImpl = fs,
} = {}) {
  if (typeof filePath !== 'string' || filePath.length === 0) throw new TypeError('filePath is required')
  const fallback = defaultOn !== false
  const limit = Number.isFinite(maxSessions) ? Math.max(1, Math.floor(maxSessions)) : 2000

  return Object.freeze({
    getEnabled(sessionId) {
      if (!validSessionId(sessionId)) return fallback
      const { state } = load(filePath, fsImpl)
      const entry = state.sessions[sessionId]
      return entry ? entry.enabled : fallback
    },

    setEnabled(sessionId, enabled) {
      if (!validSessionId(sessionId)) throw new TypeError('invalid session id')
      if (typeof enabled !== 'boolean') throw new TypeError('enabled must be a boolean')
      const loaded = load(filePath, fsImpl)
      if (loaded.corrupt) {
        try { fsImpl.renameSync(filePath, `${filePath}.corrupt-${Date.now()}`) } catch { /* keep going: the new write must not fail because backup failed */ }
      }
      const state = loaded.state
      state.sessions[sessionId] = { enabled, updatedAt: Number(now()) || Date.now() }
      const ids = Object.keys(state.sessions)
      if (ids.length > limit) {
        ids.sort((a, b) => (state.sessions[a].updatedAt - state.sessions[b].updatedAt) || a.localeCompare(b))
        for (const id of ids.slice(0, ids.length - limit)) delete state.sessions[id]
      }
      writeState(filePath, state, fsImpl)
      return enabled
    },
  })
}

export function resolveStatePath(env = process.env) {
  const home = path.resolve(env.DSH_HOME || path.join(env.HOME || os.homedir(), '.dsh'))
  const injected = env.DSH_PROFILE_DIR ? path.resolve(env.DSH_PROFILE_DIR) : null
  if (injected && (injected === home || injected.startsWith(`${home}${path.sep}`))) {
    return path.join(injected, STATE_FILE_NAME)
  }
  if (env.DSH_PROFILE) return path.join(home, 'profiles', env.DSH_PROFILE, STATE_FILE_NAME)
  return path.join(home, STATE_FILE_NAME)
}

