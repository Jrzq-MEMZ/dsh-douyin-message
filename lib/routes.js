import { ROUTE_PREFIX } from './service.js'

const BODY_LIMIT_BYTES = 256 * 1024
const LOOPBACK_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * Mounts the plugin's same-origin HTTP API on the Host web server.
 *
 * One exact route per path (the web server keys routes by path, not method), so
 * each handler dispatches GET/POST itself. Routes left behind by an interrupted
 * activation are removed first; that keeps plugin HMR and retries idempotent.
 */
export function mountRoutes(webServer, service) {
  const endpoints = {
    '/state': { GET: async () => service.snapshot() },

    '/login': { GET: async () => service.login.snapshot() },
    '/login/qr': { POST: async () => service.login.startQr() },
    '/login/cancel': { POST: async () => service.login.cancel() },
    '/login/mfa': { POST: async (body) => service.login.submitMfa(body?.value) },
    '/login/cookie': {
      POST: async (body) => {
        const snap = await service.login.loginWithCookie(body?.cookie)
        return { ...snap, account: service.accountSnapshot() }
      },
    },
    '/login/logout': {
      POST: async () => {
        service.login.logout()
        service.current = undefined
        service.accounts = []
        service.wsState = 'off'
        return service.snapshot()
      },
    },

    '/env/check': { POST: async () => service.envCheck() },
    '/models': { GET: async () => service.models() },
    '/models/efforts': {
      GET: async (_body, query) => service.modelEfforts(query.get('provider') ?? '', query.get('model') ?? ''),
    },
    '/models/test': { POST: async () => service.testModel() },

    '/settings': {
      GET: async () => ({ ok: true, settings: service.store.settings }),
      POST: async (body) => {
        const settings = service.updateSettings(body?.settings ?? body ?? {})
        return { ok: true, settings, automation: service.engine.snapshot() }
      },
    },
    '/automation/opener': {
      POST: async () => ({ ok: true, automation: await service.engine.runOpenerNow() }),
    },

    '/contacts': {
      GET: async () => ({
        ok: true,
        contacts: service.contactsView(),
        updatedAt: service.contactsUpdatedAt,
        error: service.contactsError,
      }),
    },
    '/contacts/refresh': {
      POST: async () => {
        const contacts = await service.refreshContacts()
        return { ok: true, contacts, updatedAt: service.contactsUpdatedAt, error: service.contactsError }
      },
    },
    '/contacts/unblock': {
      POST: async (body) => {
        const uid = String(body?.uid ?? '')
        if (uid === '') throw new Error('缺少 uid')
        return { ok: true, ...service.clearBlocked(uid) }
      },
    },
    '/targets': {
      POST: async (body) => {
        const uid = typeof body?.uid === 'string' ? body.uid : ''
        if (uid === '') throw new Error('缺少 uid')
        const patch = { targets: { [uid]: { selected: Boolean(body?.selected) } } }
        if (typeof body?.nickname === 'string' && body.nickname !== '') patch.targets[uid].nickname = body.nickname
        const settings = service.updateSettings(patch)
        return { ok: true, settings, contacts: service.contactsView() }
      },
    },
    '/send': {
      POST: async (body) => ({
        ok: true,
        result: await service.sendManual(String(body?.uid ?? ''), String(body?.text ?? '')),
      }),
    },

    '/chat': {
      GET: async (_body, query) => {
        const uid = query.get('uid') ?? ''
        if (uid === '') throw new Error('缺少 uid')
        return { ok: true, ...(await service.chatView(uid)) }
      },
    },
    '/chat/import': {
      POST: async (body) => {
        const uid = String(body?.uid ?? '')
        if (uid === '') throw new Error('缺少 uid')
        const result = await service.importHistory(uid, Number(body?.count ?? 40))
        return { ok: true, ...result, ...(await service.chatView(uid)) }
      },
    },

    '/memory': { GET: async () => ({ ok: true, memories: service.store.listMemories() }) },
    '/memory/compress': {
      POST: async (body) => ({ ok: true, ...(await service.compressMemory(String(body?.uid ?? ''))) }),
    },

    '/logs': { GET: async (_body, query) => ({ ok: true, logs: service.logger.recent(Number(query.get('limit') ?? 150)) }) },

    '/web/status': { GET: async () => ({ ok: true, web: service.web.snapshot() }) },
    '/web/login': {
      POST: async () => ({ ok: true, web: await service.web.startLogin(service.store.settings.web?.browserPath ?? '') }),
    },
    '/web/cancel': {
      POST: async () => {
        await service.web.stop()
        return { ok: true, web: service.web.snapshot() }
      },
    },
    '/web/logout': { POST: async () => ({ ok: true, web: await service.web.logout() }) },
    '/web/refresh': { POST: async () => ({ ok: true, web: await service.web.refreshQr() }) },
    '/web/open': { POST: async () => ({ ok: true, ...(await service.web.openChat()) }) },
    '/web/frame': { GET: async () => ({ ok: true, ...(await service.web.frame()) }) },
    '/web/click': { POST: async (body) => ({ ok: true, ...(await service.web.click(body?.x, body?.y)) }) },
    '/web/type': { POST: async (body) => ({ ok: true, ...(await service.web.type(body?.text)) }) },
    '/web/key': { POST: async (body) => ({ ok: true, ...(await service.web.key(body?.key)) }) },
  }

  clearOwnRoutes(webServer)
  const disposers = []
  try {
    for (const [suffix, handlers] of Object.entries(endpoints)) {
      const path = `${ROUTE_PREFIX}${suffix}`
      disposers.push(
        webServer.register({
          kind: 'exact',
          path,
          handler: (request, response) => handleRoute(handlers, request, response),
        }),
      )
    }
  } catch (error) {
    for (const dispose of disposers) {
      try {
        dispose()
      } catch {
        // ignore
      }
    }
    throw error
  }
  return () => {
    for (const dispose of disposers) {
      try {
        dispose()
      } catch {
        // ignore
      }
    }
  }
}

/**
 * Removes routes under this plugin's prefix that a previous, interrupted
 * activation left in the web server's exact table. `register` throws on a
 * duplicate path and exposes no lookup, so a failed mount would otherwise
 * poison every retry until the host restarts.
 */
function clearOwnRoutes(webServer) {
  const table = webServer?.exact
  if (table === undefined || table === null || typeof table.keys !== 'function' || typeof table.delete !== 'function') {
    return
  }
  try {
    for (const key of [...table.keys()]) {
      if (typeof key === 'string' && key.startsWith(`${ROUTE_PREFIX}/`)) table.delete(key)
    }
  } catch {
    // A different web server shape: rely on register's duplicate diagnostics.
  }
}

async function handleRoute(handlers, request, response) {
  try {
    if (!isSameOrigin(request)) {
      sendJson(response, 403, { ok: false, error: 'untrusted origin' })
      return
    }
    const method = String(request.method ?? 'GET').toUpperCase()
    const handler = handlers[method]
    if (handler === undefined) {
      response.writeHead(405, { allow: Object.keys(handlers).join(', ') })
      response.end()
      return
    }
    const url = new URL(String(request.url ?? '/'), 'http://127.0.0.1')
    let body
    if (method === 'POST') {
      try {
        body = await readJsonBody(request)
      } catch (error) {
        sendJson(response, 400, { ok: false, error: error instanceof Error ? error.message : String(error) })
        return
      }
    }
    const value = await handler(body, url.searchParams)
    sendJson(response, 200, value ?? { ok: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    sendJson(response, 400, { ok: false, error: message })
  }
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
  })
  response.end(JSON.stringify(value))
}

async function readJsonBody(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > BODY_LIMIT_BYTES) throw new Error('请求体过大')
    chunks.push(buffer)
  }
  if (chunks.length === 0) return undefined
  const text = Buffer.concat(chunks).toString('utf8').trim()
  if (text === '') return undefined
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('请求体不是合法 JSON')
  }
}

const DEFAULT_PORTS = { 'http:': '80', 'https:': '443' }

/** Normalizes `host[:port]` or an absolute origin to `hostname:port`. */
function authorityKey(value) {
  try {
    const text = String(value)
    const parsed = new URL(text.includes('://') ? text : `http://${text}`)
    const port = parsed.port !== '' ? parsed.port : DEFAULT_PORTS[parsed.protocol] ?? ''
    return `${parsed.hostname.toLowerCase()}:${port}`
  } catch {
    return null
  }
}

function isLoopbackHost(value) {
  const key = authorityKey(value)
  if (key === null) return false
  const host = key.slice(0, key.lastIndexOf(':'))
  return LOOPBACK_HOSTNAMES.has(host)
}

/**
 * Same-origin check that also works when DSH is opened through a server IP or
 * domain (for example `http://118.31.17.53:3080`), not only loopback.
 *
 * - A present Origin must match the request Host (or be the desktop `dsh-app:`).
 * - An absent Origin means a native/local client. Same-host GET/HEAD reads are
 *   allowed (browsers omit Origin on same-origin GET; non-loopback deployments
 *   need `/state` etc. to load), while writes stay loopback-only.
 *
 * Cross-site writes still fail because a browser always sends Origin on
 * cross-origin POST and it cannot be forged from a web page.
 */
function isSameOrigin(request) {
  const host = request.headers?.host
  const hostKey = host === undefined ? null : authorityKey(host)
  if (hostKey === null) return false
  const origin = request.headers?.origin
  const method = String(request.method ?? 'GET').toUpperCase()
  if (origin === undefined || origin === '') {
    if (method === 'GET' || method === 'HEAD') return true
    return isLoopbackHost(host)
  }
  try {
    const url = new URL(origin)
    if (url.protocol === 'dsh-app:') return true
    return authorityKey(url.host) === hostKey
  } catch {
    return false
  }
}
