window.__ModuleLoader__.load({
  id: 'dsh-warm-collab',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'warm-collab'
    const ROUTE = '/dsh-warm-collab/state'

    const zh = {
      label: '暖流',
      'title.on': '暖流已开启 · 点击关闭',
      'title.off': '暖流已关闭 · 点击开启',
      'title.loading': '暖流正在读取当前会话状态…',
      'title.error': '暖流状态读取失败 · 点击重试',
      'title.writeError': '切换失败，已重新读取状态 · 可再次点击重试',
      'aria.on': '暖流协作风格：已开启',
      'aria.off': '暖流协作风格：已关闭',
      'aria.loading': '暖流协作风格：正在读取',
      'aria.error': '暖流协作风格：状态读取失败，点击重试',
      'status.writeError': '暖流切换失败，已重新读取状态',
      'intensity.gentle': '轻暖档',
      'intensity.balanced': '平衡档',
      'intensity.expressive': '生动档',
    }

    const en = {
      label: 'Warm Collab',
      'title.on': 'Warm Collab is on · click to turn off',
      'title.off': 'Warm Collab is off · click to turn on',
      'title.loading': 'Warm Collab is reading this session…',
      'title.error': 'Warm Collab could not read its state · click to retry',
      'title.writeError': 'Switch failed; state refreshed · click to retry',
      'aria.on': 'Warm collaboration style: on',
      'aria.off': 'Warm collaboration style: off',
      'aria.loading': 'Warm collaboration style: loading',
      'aria.error': 'Warm collaboration style: could not read state, click to retry',
      'status.writeError': 'Warm Collab switch failed; state refreshed',
      'intensity.gentle': 'gentle',
      'intensity.balanced': 'balanced',
      'intensity.expressive': 'expressive',
    }

    async function readState(sessionId, fetchImpl, signal) {
      if (typeof sessionId !== 'string' || sessionId.length === 0) throw new TypeError('session id is required')
      const request = fetchImpl || fetch
      const response = await request(ROUTE + '?sessionId=' + encodeURIComponent(sessionId), {
        method: 'GET',
        headers: { accept: 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        signal,
      })
      if (!response || !response.ok) {
        throw new Error('state request failed: ' + (response && response.status ? response.status : 'network'))
      }
      const payload = await response.json()
      if (!payload || payload.ok !== true || payload.sessionId !== sessionId || typeof payload.enabled !== 'boolean') {
        throw new Error('invalid state reply')
      }
      return payload
    }

    async function writeState(sessionId, enabled, fetchImpl, signal) {
      if (typeof sessionId !== 'string' || sessionId.length === 0) throw new TypeError('session id is required')
      if (typeof enabled !== 'boolean') throw new TypeError('enabled must be boolean')
      const request = fetchImpl || fetch
      const response = await request(ROUTE, {
        method: 'POST',
        signal,
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({ sessionId, enabled }),
      })
      if (!response || !response.ok) {
        throw new Error('state request failed: ' + (response && response.status ? response.status : 'network'))
      }
      const payload = await response.json()
      if (!payload || payload.ok !== true || payload.sessionId !== sessionId || typeof payload.enabled !== 'boolean') {
        throw new Error('state route rejected the change')
      }
      return payload
    }

    async function withTimeout(operation, timeoutMs) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)
      try {
        return await operation(controller.signal)
      } finally {
        clearTimeout(timer)
      }
    }

    async function writeAndConfirm(sessionId, enabled, fetchImpl, timeoutMs = 5000) {
      try {
        return await withTimeout(signal => writeState(sessionId, enabled, fetchImpl, signal), timeoutMs)
      } catch {
        // The server may have committed before the response was lost.
        const actual = await withTimeout(signal => readState(sessionId, fetchImpl, signal), timeoutMs)
        return { ...actual, writeError: actual.enabled !== enabled }
      }
    }

    const SPECTRUM_BARS = [
      { x: 5.65, y: 11, width: 3.4, height: 7, rx: 1.7, color: '#FF6B5E' },
      { x: 10.3, y: 5.8, width: 3.4, height: 12.6, rx: 1.7, color: '#FFA45F' },
      { x: 14.95, y: 9.3, width: 3.4, height: 9.3, rx: 1.7, color: '#FFC857' },
    ]

    function SpectrumGlyph(props) {
      const active = props.active === true
      return h('svg', {
        viewBox: '0 0 24 24', width: 18, height: 18, fill: 'none',
        'aria-hidden': 'true', focusable: 'false', style: { display: 'block', overflow: 'visible' },
      },
      ...SPECTRUM_BARS.map((bar, index) => h('rect', {
        key: index, x: bar.x, y: bar.y, width: bar.width, height: bar.height, rx: bar.rx,
        fill: active ? bar.color : 'none',
        stroke: active ? 'none' : 'currentColor',
        strokeWidth: active ? 0 : 1.3,
      })))
    }

    function makeSwitch(t, fetchImpl) {
      return function WarmCollabSwitch(props) {
        const sessionId = props.sessionId
        const statePair = React.useState(null)
        const state = statePair[0]
        const setState = statePair[1]
        const busyPair = React.useState(false)
        const busy = busyPair[0]
        const setBusy = busyPair[1]
        const hoverPair = React.useState(false)
        const hover = hoverPair[0]
        const setHover = hoverPair[1]
        const reloadPair = React.useState(0)
        const reloadNonce = reloadPair[0]
        const setReloadNonce = reloadPair[1]
        const alive = React.useRef(true)
        const generation = React.useRef(0)

        React.useEffect(() => {
          alive.current = true
          return () => {
            alive.current = false
            generation.current += 1
          }
        }, [])

        React.useEffect(() => {
          const my = ++generation.current
          setBusy(false)
          if (typeof sessionId !== 'string' || sessionId.length === 0) {
            setState(null)
            return undefined
          }
          setState({ sessionId, loading: true })
          const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined
          const timer = controller ? setTimeout(() => controller.abort(), 5000) : undefined
          readState(sessionId, fetchImpl, controller && controller.signal)
            .then((payload) => { if (alive.current && generation.current === my) setState(payload) })
            .catch(() => { if (alive.current && generation.current === my) setState({ sessionId, error: true }) })
            .finally(() => { if (timer) clearTimeout(timer) })
          return () => {
            if (timer) clearTimeout(timer)
            if (controller) controller.abort()
          }
        }, [sessionId, reloadNonce])

        if (typeof sessionId !== 'string' || sessionId.length === 0) return null

        const mine = state && state.sessionId === sessionId ? state : null
        const loading = !mine || mine.loading === true
        const loaded = !!mine && typeof mine.enabled === 'boolean'
        const failed = !!mine && mine.error === true
        const active = loaded && mine.enabled === true
        const writeError = loaded && mine.writeError === true
        const intensity = loaded && typeof mine.intensity === 'string' ? mine.intensity : 'balanced'
        const title = loading
          ? t('title.loading')
          : failed
            ? t('title.error')
            : writeError
              ? t('title.writeError')
              : t(active ? 'title.on' : 'title.off') + ' · ' + t('intensity.' + intensity)
        const ariaLabel = loading ? t('aria.loading') : failed ? t('aria.error') : t(active ? 'aria.on' : 'aria.off')
        const toggle = () => {
          if (busy) return
          if (!loaded) {
            if (failed) setReloadNonce((value) => value + 1)
            return
          }
          const my = generation.current
          const next = !active
          setBusy(true)
          setState((previous) => previous && previous.sessionId === sessionId
            ? Object.assign({}, previous, { enabled: next, writeError: false })
            : previous)
          writeAndConfirm(sessionId, next, fetchImpl)
            .then((payload) => { if (alive.current && generation.current === my) setState(payload) })
            .catch(() => {
              if (alive.current && generation.current === my) {
                setState({ sessionId, error: true })
              }
            })
            .then(() => { if (alive.current && generation.current === my) setBusy(false) })
        }

        return h('button', {
          type: 'button',
          role: 'switch',
          'aria-checked': loaded ? active : false,
          'aria-label': ariaLabel,
          'aria-busy': loading || busy,
          'aria-disabled': loading || busy ? true : undefined,
          title,
          onClick: toggle,
          onMouseEnter: () => setHover(true),
          onMouseLeave: () => setHover(false),
          style: {
            flex: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '24px',
            height: '24px',
            padding: '0',
            margin: '0',
            marginLeft: '-8px',
            border: '0',
            borderRadius: '6px',
            background: hover && !loading && !busy ? 'color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent)' : 'transparent',
            color: failed ? 'var(--dsw-alias-state-error-primary)' : active ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-label-secondary)',
            cursor: busy || loading ? 'default' : 'pointer',
            opacity: loading ? 0.55 : busy ? 0.65 : 1,
            transition: 'background .15s ease, color .15s ease, opacity .15s ease',
            userSelect: 'none',
            WebkitTapHighlightColor: 'transparent',
            appearance: 'none',
            lineHeight: '0',
          },
        }, h(SpectrumGlyph, { active }),
        h('span', {
          role: 'status',
          'aria-live': 'polite',
          style: { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' },
        }, writeError ? t('status.writeError') : ''))
      }
    }

    return {
      name: 'warm-collab',
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'warm-collab: locale')
        let t
        try {
          t = typeof ctx.locale.bind === 'function' ? ctx.locale.bind(NS) : (key) => zh[key] || key
        } catch {
          t = (key) => zh[key] || key
        }
        const WarmCollabSwitch = makeSwitch(t)
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'warm-collab',
          order: 45,
        }, WarmCollabSwitch))
      },
      __test: { readState, writeState, writeAndConfirm, makeSwitch, zh, en, NS, ROUTE },
    }
  },
})
