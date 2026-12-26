// Loopback security utilities: CSRF token, exact-origin guard, rate limiting, strict headers.
import { randomBytes, timingSafeEqual } from 'node:crypto'

export const SECURITY_HEADERS = Object.freeze({
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
})

const RATE_BUCKETS = new Map()
const RATE_WINDOW_MS = 60_000

export function createCsrfSecret() {
  return randomBytes(24).toString('base64url')
}

export function safeTokenEquals(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

export function isAllowedOrigin(req, expectedPort) {
  const origin = req.headers.origin
  if (!origin) return true // Same-origin CLI/curl without Origin header; mutating routes still require CSRF.
  try {
    const u = new URL(origin)
    return (
      (u.hostname === '127.0.0.1' || u.hostname === 'localhost') &&
      (String(u.port) === String(expectedPort) || u.port === '')
    )
  } catch {
    return false
  }
}

export function checkRateLimit(bucket, maxPerMinute) {
  const now = Date.now()
  const entry = RATE_BUCKETS.get(bucket)
  if (!entry || now - entry.windowStart >= RATE_WINDOW_MS) {
    if (RATE_BUCKETS.size > 1000) {
      for (const [k, v] of RATE_BUCKETS) {
        if (now - v.windowStart >= RATE_WINDOW_MS) RATE_BUCKETS.delete(k)
      }
    }
    RATE_BUCKETS.set(bucket, { windowStart: now, count: 1 })
    return true
  }
  if (entry.count >= maxPerMinute) return false
  entry.count += 1
  return true
}

export async function readJsonBody(req, maxBytes = 4096) {
  const contentLen = Number(req.headers['content-length'] || 0)
  if (contentLen > maxBytes) {
    throw Object.assign(new Error('Request body too large'), { status: 413 })
  }
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > maxBytes) {
      throw Object.assign(new Error('Request body too large'), { status: 413 })
    }
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Expected JSON object')
    }
    return parsed
  } catch {
    throw Object.assign(new Error('Invalid JSON body'), { status: 400 })
  }
}

export function parseCookie(headerVal, name) {
  if (!headerVal) return null
  for (const part of headerVal.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim()
  }
  return null
}

export function applySecurityHeaders(res, extra = {}) {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    res.setHeader(k, v)
  }
  for (const [k, v] of Object.entries(extra)) {
    res.setHeader(k, v)
  }
}

export function sendJson(res, status, payload, extraHeaders = {}) {
  applySecurityHeaders(res, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  })
  res.writeHead(status)
  res.end(JSON.stringify(payload))
}
