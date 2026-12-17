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
      'aria.on': '暖流协作风格：已开启',
      'aria.off': '暖流协作风格：已关闭',
      'intensity.gentle': '轻暖档',
      'intensity.balanced': '平衡档',
      'intensity.expressive': '生动档',
    }

    const en = {
      label: 'Warm Collab',
      'title.on': 'Warm Collab is on · click to turn off',
      'title.off': 'Warm Collab is off · click to turn on',
      'aria.on': 'Warm collaboration style: on',
      'aria.off': 'Warm collaboration style: off',
      'intensity.gentle': 'gentle',
      'intensity.balanced': 'balanced',
      'intensity.expressive': 'expressive',
    }

    async function readState(sessionId, fetchImpl) {
      if (typeof sessionId !== 'string' || sessionId.length === 0) throw new TypeError('session id is required')
      const request = fetchImpl || fetch
      const response = await request(ROUTE + '?sessionId=' + encodeURIComponent(sessionId), {
        method: 'GET',
        headers: { accept: 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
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

    async function writeState(sessionId, enabled, fetchImpl) {
      if (typeof sessionId !== 'string' || sessionId.length === 0) throw new TypeError('session id is required')
      if (typeof enabled !== 'boolean') throw new TypeError('enabled must be boolean')
      const request = fetchImpl || fetch
      const response = await request(ROUTE, {
        method: 'POST',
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

    function SunGlyph(props) {
      const active = props.active === true
      const rays = active ? [
        [12, 3.2, 12, 5.1], [12, 18.9, 12, 20.8], [3.2, 12, 5.1, 12], [18.9, 12, 20.8, 12],
        [5.8, 5.8, 7.1, 7.1], [16.9, 16.9, 18.2, 18.2], [18.2, 5.8, 16.9, 7.1], [7.1, 16.9, 5.8, 18.2],
      ] : []
      return h('svg', {
        viewBox: '0 0 24 24', width: 18, height: 18, fill: 'none', stroke: 'currentColor',
        strokeWidth: active ? 1.9 : 1.6, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true', focusable: 'false', style: { display: 'block', overflow: 'visible' },
      },
      h('circle', active
        ? { cx: 12, cy: 12, r: 3.5, fill: 'currentColor', stroke: 'none' }
        : { cx: 12, cy: 12, r: 4.1, fill: 'none', stroke: 'currentColor' }),
      ...rays.map((r, index) => h('line', { key: index, x1: r[0], y1: r[1], x2: r[2], y2: r[3] })))
    }

    function makeSwitch(t) {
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
        const focusPair = React.useState(false)
        const focused = focusPair[0]
        const setFocused = focusPair[1]
        const alive = React.useRef(true)

        React.useEffect(() => {
          alive.current = true
          return () => { alive.current = false }
        }, [])

        React.useEffect(() => {
          if (typeof sessionId !== 'string' || sessionId.length === 0) {
            setState(null)
            return undefined
          }
          let cancelled = false
          setState(null)
          readState(sessionId)
            .then((payload) => { if (!cancelled && alive.current) setState(payload) })
            .catch(() => { if (!cancelled && alive.current) setState(null) })
          return () => { cancelled = true }
        }, [sessionId])

        if (!state || state.sessionId !== sessionId) return null

        const active = state.enabled === true
        const intensity = typeof state.intensity === 'string' ? state.intensity : 'balanced'
        const title = t(active ? 'title.on' : 'title.off') + ' · ' + t('intensity.' + intensity)
        const toggle = () => {
          if (busy) return
          const next = !active
          setBusy(true)
          setState((previous) => previous ? Object.assign({}, previous, { enabled: next }) : previous)
          writeState(sessionId, next)
            .then((payload) => { if (alive.current) setState(payload) })
            .catch(() => {
              if (alive.current) setState((previous) => previous ? Object.assign({}, previous, { enabled: !next }) : previous)
            })
            .then(() => { if (alive.current) setBusy(false) })
        }

        return h('button', {
          type: 'button',
          role: 'switch',
          'aria-checked': active,
          'aria-label': t(active ? 'aria.on' : 'aria.off'),
          'aria-busy': busy,
          title,
          disabled: busy,
          onClick: toggle,
          onMouseEnter: () => setHover(true),
          onMouseLeave: () => setHover(false),
          onFocus: () => setFocused(true),
          onBlur: () => setFocused(false),
          style: {
            flex: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '24px',
            height: '24px',
            padding: '0',
            margin: '0',
            border: '0',
            borderRadius: '6px',
            background: hover ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
            color: active ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-label-secondary)',
            cursor: busy ? 'default' : 'pointer',
            opacity: busy ? 0.65 : 1,
            transition: 'background .15s ease, color .15s ease, opacity .15s ease',
            outline: focused ? '2px solid var(--dsw-alias-brand-primary)' : 'none',
            outlineOffset: '-2px',
            userSelect: 'none',
            WebkitTapHighlightColor: 'transparent',
            appearance: 'none',
            lineHeight: '0',
          },
        }, h(SunGlyph, { active }))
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
      __test: { readState, writeState, zh, en, NS, ROUTE },
    }
  },
})

