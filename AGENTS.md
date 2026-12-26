# AGENTS.md - GazeCadence agent contract

> **Audience:** AI agents, automated reviewers, DEV.to contest judges' tools, and coding agents operating inside this repository. Humans should read [`README.md`](./README.md) instead.
> **Scope disclaimer:** GazeCadence is a loopback-only (`127.0.0.1`), non-medical reading-ergonomics workspace powered by `@smartspectra/node-sdk@3.5.0`. It must never claim diagnosis, treatment, or clinical monitoring.

Read this file first before evaluating or editing code. Source files under `src/` and `public/` are authoritative whenever prose and code disagree.

---

## 1. Repository map

| Path | Role |
|---|---|
| `README.md` | Human-facing showcase, consent disclosure, visuals, and judge setup |
| `AGENTS.md` | This machine-readable specification, invariants, and evidence map |
| `SECURITY.md` | Loopback security scope, privacy posture, and reporting contact |
| `DESIGN_REFERENCES.md` | Visual craft reference record (Warm Editorial Paper / Swiss Ergonomics) |
| `LICENSE` | Apache License 2.0 |
| `package.json` | Node `>=20` manifest (`@smartspectra/node-sdk@3.5.0`, `npm start`, `npm test`) |
| `src/spectra-engine.mjs` | SmartSpectra SDK v3.5.0 controller, protobuf extractor, `ValidationCode` hints |
| `src/adaptive-engine.mjs` | `DoubleBlinkDetector`, `ComfortAdaptationEngine`, ring buffers, `purge()` |
| `src/security.mjs` | Loopback origin check, CSPRNG CSRF token, rate limits, CSP/security headers |
| `src/recap.mjs` | Optional post-session anonymized summary client via Null AI Gateway |
| `src/server.mjs` | Zero-dependency `node:http` server (`127.0.0.1:3480`), SSE stream, REST controls |
| `public/index.html` | Semantic HTML5 shell + native `<dialog>` Camera Consent Gate |
| `public/styles.css` | OKLCH token stylesheet with CSS Logical Properties and WCAG 2.2 AA rules |
| `public/app.js` | Pure DOM client, SSE consumer, SVG waveforms, Reading Ruler, keyboard overrides |
| `public/favicon.svg` | Dark-mode-aware geometric SVG brand mark |
| `tests/core.test.mjs` | 4 Node built-in unit tests |
| `docs/images/` | 6 verified PNG assets (banner, architecture diagram, 4 Playwright UI captures) |

---

## 2. Architecture

1. **Input:** Native webcam (`CameraSelection.byId`) or pre-recorded video (`useFile`, basename-guarded inside `RECORDINGS_DIR`).
2. **Sensing (`src/spectra-engine.mjs`):** `@smartspectra/node-sdk@3.5.0` pure-FFI (`koffi`) runtime with `enableTelemetry: false`, requesting `breathingMetrics`, `cardioMetrics`, and `faceMetrics`. Decodes protobuf via `decodeMetrics` (`@smartspectra/node-sdk/messages`).
3. **Gating & Adaptation (`src/adaptive-engine.mjs`):** Pure deterministic state machines gated by `ValidationCode.kOk` and `stable === true`. Ring buffers capped at `180` points; `purge()` zeroes all memory.
4. **Loopback Server (`src/server.mjs`):** Serves `public/` and `/api/*` strictly on `127.0.0.1`. Pushes live state and `advance` events over SSE (`/api/stream`).
5. **UI (`public/`):** Zero `innerHTML`, zero inline scripts/styles, zero browser storage. Dynamic CSS variables shift typography (`standard` -> `relaxed` -> `rest-suggested`).
6. **Optional Recap (`src/recap.mjs`):** Posts anonymized numeric aggregates only to `https://null-ai-gateway.admin-null0.workers.dev/v1/chat/completions`.

---

## 3. Invariants (never weaken)

1. **`enableTelemetry: false` mandatory:** Hardcoded in `src/spectra-engine.mjs::buildSdkOptions`. Never set `true` or omit.
2. **Unavailable metrics forbidden:** Never request `BREATHING_AMPLITUDE(3)`, `APNEA(4)`, `RESPIRATORY_LINE_LENGTH(5)`, `BASELINE(6)`, or `INHALE_EXHALE_RATIO(7)` — SDK v3.5.0 rejects `start()` with `kConfigurationFailed`.
3. **Readiness & stability gating:** `DoubleBlinkDetector.ingest` never triggers or retains pairs when `readinessOk !== true`. `ComfortAdaptationEngine.ingest` ignores readings unless flagged `stable === true`.
4. **Double-blink timing bounds:** `minGapMs = 220`, `maxGapMs = 1100`, `cooldownMs = 2200`. Enforced in `src/adaptive-engine.mjs`.
5. **Comfort hysteresis:** `3` consecutive readings required in a new band (`standard` >= 68, `relaxed` 48..67, `rest-suggested` < 48). Enforced in `src/adaptive-engine.mjs`.
6. **Consent gate enforced server-side:** `POST /api/session/start` throws HTTP `403` unless `controller.consentGranted === true`. Enforced in `src/spectra-engine.mjs`.
7. **Loopback + CSRF + origin + body cap:** `server.mjs` binds only to `127.0.0.1`. All `POST` routes verify loopback `Origin`, `HttpOnly; SameSite=Strict` `gc_csrf` cookie + timing-safe `X-CSRF-Token`, rate caps, and `4096 B` JSON limit. Enforced in `src/security.mjs` and `src/server.mjs`.
8. **Strict CSP & zero DOM injection:** `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'`. Zero `innerHTML` in `public/app.js`.
9. **Path traversal guard for `useFile`:** `videoFile` is reduced via `path.basename` and verified inside `recordingsDir + path.sep`. Enforced in `src/spectra-engine.mjs`.
10. **Zero frame/PII leakage:** No video, frames, landmarks, or `PRESAGE_API_KEY` are written to disk, sent to the browser, or forwarded to `src/recap.mjs`.

---

## 4. Contracts

| Method & Path | Auth | Notes |
|---|---|---|
| `GET /api/health` | Public | `{ ok, app, sdkVersion, telemetryEnabled: false, hasApiKey, camerasCount, status }` |
| `GET /api/csrf` | Public (`60/min`) | Sets `gc_csrf` cookie, returns `{ ok, csrfToken }` |
| `GET /api/cameras` | Public | Returns `SmartSpectraSDK.availableCameras()` |
| `GET /api/state` | Public | Returns current `SpectraController.getState()` snapshot |
| `GET /api/stream` | Public | SSE emitting `event: state` and `event: action` (`{ type: "advance", gapMs, at }`) |
| `POST /api/consent` | Origin + CSRF | `{ granted: boolean }` |
| `POST /api/handsfree` | Origin + CSRF | `{ enabled: boolean }` |
| `POST /api/session/start` | Origin + CSRF (`15/min`) | `{ cameraId?, videoFile? }`; requires `consentGranted === true` |
| `POST /api/session/stop` | Origin + CSRF | Releases camera cleanly |
| `POST /api/session/purge` | Origin + CSRF | Stops capture, resets consent, clears all ring buffers & counters |
| `POST /api/recap` | Origin + CSRF (`10/min`) | Calls Null AI Gateway with anonymized numeric totals only |

Authoritative source files: `src/spectra-engine.mjs` (SDK options & metrics) and `src/server.mjs` (HTTP/SSE contract).

---

## 5. Do not conflate

1. **Comfort Index (`0–100`) vs Medical Score:** It is a transparent non-clinical ergonomics heuristic derived relative to early-session stable baselines. Never label it diagnosis, anxiety, or disease detection.
2. **SDK Auth vs SDK Telemetry:** `enableTelemetry: false` disables diagnostic/summary telemetry; online session auth with Presage servers is still required by the SDK to compute measurements.
3. **`DoubleBlinkDetector` vs Raw Blink Counter:** `totalBlinks` counts rising blink edges during `ValidationCode.kOk`; `totalDoubleBlinks` counts valid paired blinks triggering page turns.
4. **Loopback Server vs Public Hosting:** `src/server.mjs` runs strictly on `127.0.0.1` because `@smartspectra/node-sdk` accesses local hardware cameras via native FFI.

---

## 6. Verified capabilities

| Capability | Status | Evidence |
|---|---|---|
| `@smartspectra/node-sdk@3.5.0` loads on `win32-x64` | verified | `npm test`, camera `OV02E10` detected in `/api/health` |
| `enableTelemetry: false` + unavailable metric exclusion | verified | `tests/core.test.mjs` |
| Double-blink detector & comfort hysteresis + `purge()` | verified | `tests/core.test.mjs` (`4/4` passing) |
| CSRF, loopback origin, rate limit & strict CSP | verified | `tests/core.test.mjs`, `quick_audit.py --strict` (`0/0/0/0`) |
| Desktop `1440×900` & Mobile `390×844` UI QA | verified | `docs/images/01..04*.png`, `ui_audit` & `brand_svg_audit` (`0/0/0`) |
| Live webcam human-signal demo video recording | not verified (HITL) | Awaiting real 45–60s webcam clip from operator |

---

## 7. Secrets and push policy

Never commit: `PRESAGE_API_KEY`, `GATEWAY_TOKEN`, `.env`, `*.mp4`, `*.webm`, `recordings/`, or `node_modules/`.
Safe to commit: `.env.example` (empty keys), source code, unit tests, and non-PII UI screenshots.
Pre-push check: confirm `git status` excludes `.env`/media and run secret regex scan.

---

## 8. Working in the repo

- **Adjusting adaptation thresholds or gestures:** edit `src/adaptive-engine.mjs` and add cases to `tests/core.test.mjs`.
- **Adjusting SDK metrics or camera handling:** edit `src/spectra-engine.mjs`; keep `enableTelemetry: false` and avoid unavailable `MetricType` IDs `3..7`.
- **Adjusting UI:** edit `public/{index.html,styles.css,app.js}`; preserve OKLCH tokens, CSS Logical Properties, zero `innerHTML`, and strict CSP.
- **Adjusting AI recap:** edit `src/recap.mjs`; keep anonymized numeric-only prompts routed via Null AI Gateway.

---

## 9. Contest and judge context

Event: **Presage SmartSpectra SDK Challenge: Round Two** (`https://dev.to/challenges/presage-2026-12-09`). Target tracks: `Best Accessibility or Wellbeing Use` and `Best Overall Human-Sensing App`.

| Criterion | Evidence |
|---|---|
| Use of underlying technology | `src/spectra-engine.mjs` (3-stream fusion, `ValidationCode`, `stability` gating) |
| Usability and UX | `public/`, Warm Editorial Paper UI, Reading Ruler, WCAG 2.2 AA (`0` findings) |
| Originality and creativity | Non-game hands-free reading accessibility workspace + consent-first telemetry opt-out |
| Consent & Data Handling | In-app `<dialog>`, `enableTelemetry: false`, `POST /api/session/purge`, `README.md` |

---

## 10. Common agent mistakes (avoid)

1. Requesting unavailable metrics (`3..7`) causing `kConfigurationFailed`.
2. Leaving `enableTelemetry` unset (defaults to `true` in SDK v3.5.0).
3. Calling `sdk.start()` before `consentGranted === true`.
4. Reacting to blinks or pulse values when `ValidationCode !== kOk` or `stable !== true`.
5. Sending raw frames or video traces to `src/recap.mjs`.
6. Using physical CSS properties (`margin-left`, `padding-right`) or `innerHTML`.
7. Adding fake/simulated vitals when `PRESAGE_API_KEY` is missing.
8. Making medical diagnosis, treatment, or clinical accuracy claims.

---

## 11. Quick verification checklist

1. `npm test` -> `4/4` passing.
2. `quick_audit.py --strict`, `ui_audit.py --strict`, `brand_svg_audit.py --strict` -> `0` findings each.
3. `GET http://127.0.0.1:3480/api/health` -> `ok: true`, `sdkVersion: "3.5.0"`, `telemetryEnabled: false`.
4. `GET http://127.0.0.1:3480/api/cameras` -> returns local camera array without error.
5. `POST http://127.0.0.1:3480/api/session/start` without CSRF -> returns `403`.

*GazeCadence agent contract — privacy-first SmartSpectra v3.5.0 reading ergonomics specification.*
