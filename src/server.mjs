// GazeCadence loopback HTTP server (127.0.0.1 only, strict CSP, CSRF, SSE live stream).
import http from 'node:http'
import path from 'node:path'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { SpectraController } from './spectra-engine.mjs'
import { generateComfortRecap } from './recap.mjs'
import {
  applySecurityHeaders,
  checkRateLimit,
  createCsrfSecret,
  isAllowedOrigin,
  parseCookie,
  readJsonBody,
  safeTokenEquals,
  sendJson,
} from './security.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public')
const HOST = '127.0.0.1'
const PORT = Number(process.env.PORT || 3480)
const CSRF_COOKIE = 'gc_csrf'

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
})

const csrfToken = createCsrfSecret()
const controller = new SpectraController({
  apiKey: process.env.PRESAGE_API_KEY || '',
  recordingsDir: process.env.RECORDINGS_DIR || null,
})

const sseClients = new Set()

function broadcast(event, data) {
  const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
  for (const res of sseClients) {
    try {
      res.write(frame)
    } catch {
      sseClients.delete(res)
    }
  }
}

controller.on('state', (state) => broadcast('state', state))
controller.on('action', (action) => broadcast('action', action))

function verifyCsrf(req) {
  const headerToken = String(req.headers['x-csrf-token'] || '')
  const cookieToken = parseCookie(req.headers.cookie, CSRF_COOKIE) || ''
  return safeTokenEquals(headerToken, csrfToken) && safeTokenEquals(cookieToken, csrfToken)
}

async function serveStatic(res, pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '')
  const full = path.resolve(PUBLIC_DIR, rel)
  if (!full.startsWith(PUBLIC_DIR + path.sep) || !existsSync(full)) {
    sendJson(res, 404, { error: 'Not found', code: 'NOT_FOUND' })
    return
  }
  const ext = path.extname(full).toLowerCase()
  const mime = MIME_TYPES[ext] || 'application/octet-stream'
  const buf = await readFile(full)
  applySecurityHeaders(res, {
    'Content-Type': mime,
    'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=300',
  })
  res.writeHead(200)
  res.end(buf)
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`)
    const { pathname } = reqUrl

    if (!pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' })
        return
      }
      await serveStatic(res, pathname)
      return
    }

    if (pathname === '/api/health' && req.method === 'GET') {
      const state = controller.getState()
      sendJson(res, 200, {
        ok: true,
        app: 'GazeCadence',
        sdkVersion: state.sdkVersion,
        telemetryEnabled: false,
        hasApiKey: state.hasApiKey,
        camerasCount: SpectraController.listCameras().length,
        status: state.status,
      })
      return
    }

    if (pathname === '/api/csrf' && req.method === 'GET') {
      if (!checkRateLimit('csrf', 60)) {
        sendJson(res, 429, { error: 'Rate limit exceeded', code: 'RATE_LIMITED' })
        return
      }
      sendJson(
        res,
        200,
        { ok: true, csrfToken },
        { 'Set-Cookie': `${CSRF_COOKIE}=${csrfToken}; Path=/; HttpOnly; SameSite=Strict` }
      )
      return
    }

    if (pathname === '/api/cameras' && req.method === 'GET') {
      sendJson(res, 200, { ok: true, cameras: SpectraController.listCameras() })
      return
    }

    if (pathname === '/api/state' && req.method === 'GET') {
      sendJson(res, 200, { ok: true, state: controller.getState() })
      return
    }

    if (pathname === '/api/stream' && req.method === 'GET') {
      applySecurityHeaders(res, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      })
      res.writeHead(200)
      res.write(`event: state\ndata: ${JSON.stringify(controller.getState())}\n\n`)
      sseClients.add(res)
      req.on('close', () => sseClients.delete(res))
      return
    }

    // Mutating routes require same-origin + CSRF token
    if (req.method === 'POST') {
      if (!isAllowedOrigin(req, PORT)) {
        sendJson(res, 403, { error: 'Forbidden origin', code: 'FORBIDDEN_ORIGIN' })
        return
      }
      if (!verifyCsrf(req)) {
        sendJson(res, 403, { error: 'CSRF validation failed', code: 'CSRF_FAILED' })
        return
      }
    }

    if (pathname === '/api/consent' && req.method === 'POST') {
      const body = await readJsonBody(req)
      controller.setConsent(Boolean(body.granted))
      sendJson(res, 200, { ok: true, state: controller.getState() })
      return
    }

    if (pathname === '/api/handsfree' && req.method === 'POST') {
      const body = await readJsonBody(req)
      controller.setHandsFree(Boolean(body.enabled))
      sendJson(res, 200, { ok: true, state: controller.getState() })
      return
    }

    if (pathname === '/api/session/start' && req.method === 'POST') {
      if (!checkRateLimit('start', 15)) {
        sendJson(res, 429, { error: 'Too many start attempts', code: 'RATE_LIMITED' })
        return
      }
      const body = await readJsonBody(req)
      try {
        const state = await controller.start({
          cameraId: typeof body.cameraId === 'string' && body.cameraId ? body.cameraId : null,
          videoFile: typeof body.videoFile === 'string' && body.videoFile ? body.videoFile : null,
        })
        sendJson(res, 200, { ok: true, state })
      } catch (err) {
        sendJson(res, err?.status || 503, {
          error: err?.message || 'Unable to start SmartSpectra session.',
          code: 'START_FAILED',
        })
      }
      return
    }

    if (pathname === '/api/session/stop' && req.method === 'POST') {
      const state = await controller.stop()
      sendJson(res, 200, { ok: true, state })
      return
    }

    if (pathname === '/api/session/purge' && req.method === 'POST') {
      const state = await controller.purge()
      sendJson(res, 200, { ok: true, state })
      return
    }

    if (pathname === '/api/recap' && req.method === 'POST') {
      if (!checkRateLimit('recap', 10)) {
        sendJson(res, 429, { error: 'Recap rate limit exceeded', code: 'RATE_LIMITED' })
        return
      }
      const st = controller.getState()
      const recap = await generateComfortRecap({
        durationSec: st.durationSec,
        averageComfortIndex: st.averageComfortIndex,
        tierTransitions: st.tierTransitions,
        finalTierLabel: st.tier.label,
        totalBlinks: st.totalBlinks,
        totalDoubleBlinks: st.totalDoubleBlinks,
      })
      if (!recap.ok) {
        sendJson(res, recap.status, { error: recap.error, code: 'RECAP_UNAVAILABLE' })
        return
      }
      sendJson(res, 200, { ok: true, bullets: recap.bullets, model: recap.model })
      return
    }

    sendJson(res, 404, { error: 'API route not found', code: 'NOT_FOUND' })
  } catch (err) {
    const status = err?.status && Number.isInteger(err.status) ? err.status : 500
    sendJson(res, status, {
      error: status >= 500 ? 'Internal server error' : err.message,
      code: status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST',
    })
  }
})

async function shutdown() {
  await controller.purge().catch(() => {})
  server.close(() => process.exit(0))
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

server.listen(PORT, HOST, () => {
  console.log(`GazeCadence listening on http://${HOST}:${PORT} (telemetry=OFF, apiKey=${controller.hasApiKey() ? 'set' : 'missing'})`)
})
