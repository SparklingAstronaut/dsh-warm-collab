import {
  INTENSITIES,
  SECTION_NAME,
  STYLE_ORDER,
  renderPrompt,
} from './lib/prompt.js'
import { createStore, resolveStatePath, validSessionId } from './lib/state.js'

export const name = 'warm-collab'
export const inject = ['systemPrompt']
export const ROUTE_STATE = '/dsh-warm-collab/state'

const MAX_BODY_BYTES = 8192
const RETIREMENT_TEXT = 'The warm-collaboration style is no longer active. Return to your normal voice and priorities.'

function sessionIdOf(context) {
  if (!context || typeof context !== 'object') return null
  const candidates = [
    context.session,
    context.agent?.session,
    typeof context.id === 'string' ? context : null,
  ]
  for (const session of candidates) {
    if (!session || typeof session !== 'object') continue
    if (typeof session.id === 'string' && session.id.length > 0) return session.id
    if (typeof session.sessionId === 'string' && session.sessionId.length > 0) return session.sessionId
  }
  return null
}

function sendJson(res, status, payload) {
  if (!res || res.headersSent || res.writableEnded) return
  const body = JSON.stringify(payload)
  if (typeof res.writeHead === 'function') {
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'content-length': Buffer.byteLength(body),
    })
  } else if (typeof res.setHeader === 'function') {
    res.statusCode = status
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.setHeader('cache-control', 'no-store')
    res.setHeader('content-length', Buffer.byteLength(body))
  }
  res.end(body)
}

function isLoopbackAddress(value) {
  const raw = String(value || '').trim().toLowerCase()
  if (!raw) return false
  if (raw === '::1' || raw === 'localhost') return true
  if (raw.startsWith('::ffff:')) {
    const mapped = raw.slice(7)
    return mapped.startsWith('127.') || /^7f00:[0-9a-f]{1,4}$/.test(mapped)
  }
  return raw.startsWith('127.')
}

function allowedHost(host) {
  if (typeof host !== 'string' || host.length === 0) return false
  try {
    const hostname = new URL(`http://${host}`).hostname.toLowerCase()
    return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]' || hostname === '::1'
  } catch {
    return false
  }
}

function isAllowedRequest(req) {
  const remote = req?.socket?.remoteAddress
  if (!isLoopbackAddress(remote)) return false
  const headers = req?.headers ?? {}
  const host = headers.host
  if (!allowedHost(host)) return false
  const origin = headers.origin
  if (typeof origin === 'string' && origin.length > 0) {
    try {
      const scheme = req?.socket?.encrypted ? 'https:' : 'http:'
      if (new URL(origin).origin !== new URL(`${scheme}//${host}`).origin) return false
    } catch {
      return false
    }
  }
  const site = headers['sec-fetch-site']
  if (typeof site === 'string' && site.length > 0 && !['same-origin', 'none'].includes(site.toLowerCase())) return false
  return true
}

async function readBody(req, limit = MAX_BODY_BYTES) {
  const chunks = []
  let total = 0
  if (!req || typeof req[Symbol.asyncIterator] !== 'function') return ''
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))
    total += buffer.length
    if (total > limit) {
      const error = new Error('request body too large')
      error.code = 'BODY_TOO_LARGE'
      throw error
    }
    chunks.push(buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

export function apply(ctx, config = {}) {
  if (config === null || typeof config !== 'object' || Array.isArray(config)) throw new TypeError('warm-collab config must be an object')
  if (config.defaultOn !== undefined && typeof config.defaultOn !== 'boolean') throw new TypeError('defaultOn must be boolean')
  if (config.intensity !== undefined && !INTENSITIES.includes(config.intensity)) throw new TypeError('intensity is invalid')
  if (config.stateFile !== undefined && (typeof config.stateFile !== 'string' || config.stateFile.length === 0)) throw new TypeError('stateFile must be a non-empty string')
  const defaultOn = config.defaultOn !== false
  const intensity = config.intensity || 'balanced'
  const stateFile = typeof config?.stateFile === 'string' && config.stateFile.length > 0
    ? config.stateFile
    : resolveStatePath(process.env)
  const store = createStore({ filePath: stateFile, defaultOn })
  const styleText = renderPrompt(intensity)
  const publicState = (sessionId, enabled = store.getEnabled(sessionId, { strict: true })) => ({
    ok: true,
    sessionId,
    enabled,
    intensity,
    defaultOn,
  })

  ctx.effect(() => ctx.systemPrompt.section({
    name: SECTION_NAME,
    order: STYLE_ORDER,
    interpolate: false,
    retirement: RETIREMENT_TEXT,
    text(context) {
      const sessionId = sessionIdOf(context)
      if (!sessionId) return ''
      if (!validSessionId(sessionId)) return defaultOn ? styleText : ''
      try {
        return store.getEnabled(sessionId) ? styleText : ''
      } catch {
        return defaultOn ? styleText : ''
      }
    },
  }), 'warm-collab: system prompt section')

  ctx.inject(['webServer'], (scope) => {
    const server = scope.webServer
    if (!server || typeof server.register !== 'function') return
    scope.effect(() => server.register({
      kind: 'exact',
      path: ROUTE_STATE,
      handler: async (req, res) => {
        if (!isAllowedRequest(req)) {
          sendJson(res, 403, { ok: false, error: 'forbidden' })
          return
        }
        const method = String(req.method || 'GET').toUpperCase()
        if (method === 'GET') {
          let sessionId
          try { sessionId = new URL(req.url || '/', 'http://127.0.0.1').searchParams.get('sessionId') } catch { sessionId = null }
          if (!validSessionId(sessionId)) {
            sendJson(res, 400, { ok: false, error: 'invalid_session_id' })
            return
          }
          try {
            sendJson(res, 200, publicState(sessionId))
          } catch {
            sendJson(res, 503, { ok: false, error: 'state_read_failed' })
          }
          return
        }
        if (method === 'POST') {
          const contentType = String(req.headers?.['content-type'] || '').toLowerCase()
          if (!contentType.startsWith('application/json')) {
            sendJson(res, 415, { ok: false, error: 'expected_json' })
            return
          }
          let raw
          try {
            raw = await readBody(req)
          } catch (error) {
            if (error?.code === 'BODY_TOO_LARGE') {
              sendJson(res, 413, { ok: false, error: 'body_too_large' })
              return
            }
            sendJson(res, 400, { ok: false, error: 'invalid_body' })
            return
          }
          let payload
          try { payload = JSON.parse(raw) } catch {
            sendJson(res, 400, { ok: false, error: 'invalid_json' })
            return
          }
          if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !validSessionId(payload.sessionId)) {
            sendJson(res, 400, { ok: false, error: 'invalid_session_id' })
            return
          }
          if (typeof payload.enabled !== 'boolean') {
            sendJson(res, 400, { ok: false, error: 'enabled_must_be_boolean' })
            return
          }
          try {
            await store.setEnabled(payload.sessionId, payload.enabled)
            sendJson(res, 200, publicState(payload.sessionId, payload.enabled))
          } catch {
            sendJson(res, 500, { ok: false, error: 'state_write_failed' })
          }
          return
        }
        if (typeof res.setHeader === 'function') res.setHeader('allow', 'GET, POST')
        sendJson(res, 405, { ok: false, error: 'method_not_allowed' })
      },
    }), 'warm-collab: state route')
  })
}
