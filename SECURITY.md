# Security Policy — GazeCadence

## Scope & Non-Medical Boundary
**GazeCadence** is a loopback-only (`127.0.0.1`) reading-ergonomics workspace powered by `@smartspectra/node-sdk@3.5.0`. It is **not** a medical device and must never be used for diagnosis, treatment, or clinical monitoring.

## Security & Privacy Architecture
- **Loopback isolation:** `src/server.mjs` binds strictly to `127.0.0.1`.
- **CSRF & strict CSP:** Every mutating route requires matching `Origin` + `HttpOnly; SameSite=Strict` cookie + timing-safe `X-CSRF-Token`. Frontend enforces `default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'` with zero `innerHTML`.
- **SDK telemetry disabled:** `enableTelemetry: false` is hardcoded in `src/spectra-engine.mjs`.
- **Zero local frame storage:** Video frames and derived waveforms live strictly in volatile memory and are wiped by `POST /api/session/purge`.
- **Server-side keys only:** `PRESAGE_API_KEY` and optional `GATEWAY_TOKEN` never reach the browser.

## Reporting a Vulnerability
Please report security issues privately to **`admin.null0@proton.me`** instead of opening a public issue.
