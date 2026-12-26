# GazeCadence — Hands-Free Adaptive Reading Workspace

<p align="center">
  <img src="./docs/images/banner-brand.png" alt="GazeCadence — Hands-Free Adaptive Reading and Strain-Aware Accessibility Workspace powered by Presage SmartSpectra SDK v3.5.0" width="880">
</p>

[![Demo Video](https://img.shields.io/badge/Live_Demo-Watch_on_YouTube-1f6b53?style=flat-square&logo=youtube)](https://youtu.be/BUWJrX1pE84)
[![SmartSpectra SDK](https://img.shields.io/badge/SmartSpectra_SDK-v3.5.0-1f6b53?style=flat-square)](https://presagetech.com/docs/smartspectra-sdk)
[![Telemetry](https://img.shields.io/badge/SDK_Telemetry-OFF_(opt--out)-1f6b53?style=flat-square)](#consent-and-data-handling)
[![Unit Tests](https://img.shields.io/badge/Unit_Tests-7%2F7_Passing-1f6b53?style=flat-square)](#6-verification--quality-baseline)
[![Strict Audits](https://img.shields.io/badge/Strict_Audits-0%2F0%2F0_Findings-b86f24?style=flat-square)](#6-verification--quality-baseline)
[![License](https://img.shields.io/badge/License-Apache--2.0-6b6258?style=flat-square)](./LICENSE)

**Humans:** this README explains the accessibility concept, signal pipeline, consent posture, and live UI proof. **AI agents & reviewers:** read [`AGENTS.md`](./AGENTS.md) for invariants, exact SDK contracts, and verification checks.

**GazeCadence** is a consent-first, hands-free adaptive reading workspace built with **Presage SmartSpectra SDK v3.5.0** (`@smartspectra/node-sdk`) for the **Presage SmartSpectra SDK Challenge: Round Two** (`Best Accessibility or Wellbeing Use` & `Best Overall Human-Sensing App`). By combining **face, breathing, and cardio** signals behind strict **`ValidationCode` readiness gating**, it turns deliberate double-blinks into page turns and gently eases typography when sustained visual load appears.

> [!NOTE]
> **Non-medical ergonomics tool.** GazeCadence does **not** diagnose, treat, prevent, or monitor any medical condition. All comfort metrics are relative, non-clinical reading-ergonomics indicators designed strictly for screen comfort and hands-free accessibility.

---

## 🔗 Fast Links

- **LIVE DEMO VIDEO (70s, 1080p, real webcam signals):** [Watch on YouTube — `youtu.be/BUWJrX1pE84`](https://youtu.be/BUWJrX1pE84)
- **PRIZE CATEGORIES:** Best Accessibility or Wellbeing Use · Best Overall Human-Sensing App
- **FOR AI AGENTS & CODE REVIEWERS:** [`AGENTS.md`](./AGENTS.md)
- **SECURITY & PRIVACY SCOPE:** [`SECURITY.md`](./SECURITY.md)
- **CONSENT & DATA HANDLING:** [Jump to Section 4 ↓](#consent-and-data-handling)
- **LIVE LOCAL SETUP (REQUIRED FOR SDK):** [Jump to Section 5 ↓](#5-running-locally-judge-setup)
- **VERIFICATION RESULTS (`7/7` tests, `0/0/0` audits):** [Jump to Section 6 ↓](#6-verification--quality-baseline)

---

## 1. In 30 Seconds

Long reading sessions strain both small hand muscles (repeated scrolling and hotkeys) and eyes (suppressed blinking and static spacing). **GazeCadence** replaces reactive, noisy camera gimmicks with a **calm editorial paper workspace** that listens to three live **SmartSpectra SDK v3.5.0** streams (`faceMetrics`, `breathingMetrics`, `cardioMetrics`) only when framing quality passes strict readiness checks.

```text
Webcam / Video File  -->  SmartSpectra v3.5.0 (telemetry: OFF)  -->  ValidationCode + stability gates
                                                                                |
                                    +-------------------------------------------+------------------------------------+
                                    v                                                                                v
                      DoubleBlinkDetector (130–1500 ms)                                      ComfortAdaptationEngine (0–100)
                      All-frame blinkSamples -> next chapter                                 EMA smoothing + 2-sample hysteresis
```

**One-minute test:** After reading this page, a judge should say *"GazeCadence fuses live SmartSpectra face, breathing, and cardio streams behind strict quality gating and `enableTelemetry: false` to adapt typography and turn pages hands-free."* A judge should **not** say *"It is a diagnostic stress monitor or a raw-frame cloud recorder."*

---

## 2. Interface Walkthrough — Real Product Captures

> **Watch the 70-second live webcam demo:** [GazeCadence on YouTube (`youtu.be/BUWJrX1pE84`)](https://youtu.be/BUWJrX1pE84) — real SmartSpectra SDK v3.5.0 pulse, HRV, breathing phase (`Inhaling ↑ / Exhaling ↓`), live `1.65× → 1.85×` spacing adaptation, and two hands-free double-blink chapter turns.

Every screenshot below is a live Playwright capture from the production loopback server (`127.0.0.1:3480`) running with `@smartspectra/node-sdk@3.5.0` connected on Windows x64 — detecting the laptop's real **`OV02E10`** camera natively with zero mock vitals injected.

### Warm Editorial Paper Workspace (`1440×900`)

The three-pane layout pairs numbered reading chapters and camera/privacy controls on the left, a fluid warm-paper serif reader in the center, and a crisp Signal Readiness and Visual Comfort rail on the right. Every panel and action button fits comfortably inside a standard desktop viewport with zero clutter or drop shadows.

<p align="center">
  <img src="./docs/images/01-desktop-reader.png" alt="GazeCadence desktop workspace showing warm editorial paper reader, detected OV02E10 camera, SDK Telemetry OFF badge, and Signal Readiness rail" width="880">
</p>

Notice the right rail reports `awaiting` cleanly before any live session begins rather than displaying fabricated heart rates or animated sine waves. All numeric indicators use `tabular-nums` so live updates never shift layout width.

### Explicit Pre-Capture Camera Consent Gate

Pressing **Start Live Session** or **Review Camera Consent** opens a native accessible `<dialog>` detailing exactly which SmartSpectra signals are read, confirming **`enableTelemetry: false`**, clarifying zero local frame storage, and disclosing SmartSpectra's required online session authentication.

<p align="center">
  <img src="./docs/images/02-consent-gate.png" alt="GazeCadence explicit camera consent dialog disclosing enableTelemetry false, zero frame storage, online SDK auth, and non-medical scope" width="880">
</p>

The backend route `POST /api/session/start` enforces `consentGranted === true` in server state — bypassing the dialog in DevTools still returns HTTP `403` until explicit consent is registered.

### Reading Ruler & Responsive Mobile Ergonomics

Readers can toggle the **Reading Ruler** to softly highlight the active paragraph (navigable via click, `ArrowDown`/`ArrowUp`, or hands-free double-blink chapter advance). Below, the desktop Reading Ruler view sits beside the `390×844` mobile layout verified with zero horizontal overflow (`overflow: false`).

<table>
  <tr>
    <td width="68%" valign="top">
      <img src="./docs/images/03-reading-ruler.png" alt="GazeCadence Chapter 2 with Reading Ruler highlighting the focused paragraph in warm parchment" width="100%">
    </td>
    <td width="32%" valign="top">
      <img src="./docs/images/04-mobile-reader.png" alt="GazeCadence mobile 390x844 layout with zero horizontal overflow and touch-sized 44px controls" width="100%">
    </td>
  </tr>
</table>

A collapsible **Load Your Own Plain-Text Reading Passage** disclosure lets readers paste any notes or article straight into volatile browser memory (`textContent` only — never `innerHTML`) for immediate ergonomic reading.

---

## 3. System Architecture & How It Responds to Human Signals

GazeCadence keeps native camera sensing and API credentials strictly inside the Node.js host process, exposing only structured readiness flags, numeric comfort indices, and downsampled SVG traces to the loopback browser UI over Server-Sent Events (SSE).

<p align="center">
  <img src="./docs/images/05-architecture-diagram.png" alt="GazeCadence four-layer architecture diagram connecting local camera input, SmartSpectra SDK v3.5.0 with telemetry disabled, adaptive gating engines, warm paper reader UI, and optional Null AI Gateway" width="880">
</p>

Each layer has explicit ownership boundaries so raw frames, API keys, and unverified low-confidence readings never trigger unwanted UI shifts.

| Component | Owns | Never Does |
|---|---|---|
| **SmartSpectra Engine** (`src/spectra-engine.mjs`) | `@smartspectra/node-sdk@3.5.0`, `enableTelemetry: false`, protobuf decoding, `ValidationCode` hints | Expose `PRESAGE_API_KEY`, request unavailable metrics, fake packets |
| **Adaptive Engine** (`src/adaptive-engine.mjs`) | `DoubleBlinkDetector`, `ComfortAdaptationEngine`, EMA smoothing (`alpha = 0.35`), 2-sample hysteresis, `purge()` | Fire when `readinessOk` is false, react to `stable: false` values |
| **Loopback Server** (`src/server.mjs`, `src/security.mjs`) | `127.0.0.1` HTTP + SSE, CSRF cookie/header, origin check, CSP headers | Bind to `0.0.0.0`, write video or traces to disk |
| **Reader UI** (`public/`) | Dynamic OKLCH typography (`1.65→1.95×`), Reading Ruler, consent `<dialog>` | Call `innerHTML`, store keys in browser storage, block manual overrides |
| **Optional AI Recap** (`src/recap.mjs`) | 3-bullet ergonomic summary via Null AI Gateway | Receive camera frames, waveforms, or PII |

### Multi-Signal Adaptation Logic

All three SmartSpectra signal families work together strictly after passing `ValidationCode.kOk` and `stable === true`:

1. **`faceMetrics` (`BLINKING`, `TALKING`, `EXPRESSIONS`):** Decodes **every** frame in `decoded.face.blinking` (`blinkSamples`) chronologically; rising-edge blinks inside `130–1500 ms` (with an `1800 ms` cooldown) trigger a hands-free **next-chapter advance** and visual confirmation pulse. Blink cadence over a rolling 60-second window flags sustained staring (`< 9 blinks/min`).
2. **`breathingMetrics` (`BREATHING_RATE`, `CHEST_BREATHING`):** Stable breathing rates deviating upward from the reader's own early-session baseline contribute to the Visual Comfort Index (with confidence-weighted non-stable breathing protection), while `upperTrace` drives the live emerald chest-breathing waveform and slope-derived **`Inhaling ↑ / Exhaling ↓`** phase readout.
3. **`cardioMetrics` (`PULSE_RATE`, `HRV`, `ARTERIAL_PRESSURE_TRACE`):** Stable pulse elevation and `rmssd` HRV dips relative to baseline pass through **EMA smoothing (`alpha = 0.35`)** and **2-sample hysteresis** to gently shift typography from **Standard Reading** (`1.65×` line-height) to **Relaxed Spacing** (`1.85×`, warm paper tint) or surface a non-blocking **20-20-20 Rest Cue** (`1.95×`).

---

## Consent and Data Handling

Transparency and data minimization are core product requirements of GazeCadence:

- **Explicit pre-capture consent:** Live camera access cannot start until the user clicks **I Consent — Enable Camera** in the native `<dialog>`. The server enforces `consentGranted === true` on `POST /api/session/start`.
- **SDK telemetry disabled:** `enableTelemetry: false` is hardcoded in `buildSdkOptions()` (`src/spectra-engine.mjs`) so session readiness summaries and diagnostic telemetry are opted out.
- **No recording or disk persistence:** Camera frames, facial landmarks, and physiological waveforms stay strictly in volatile memory (ring buffers capped at `180` points) and are **never** written to disk, cookies, `localStorage`, or databases.
- **One-click purge:** Clicking **Stop Camera & Purge Session** stops capture, releases the camera handle, resets consent to `false`, and zeroes every buffer and counter immediately.
- **Online SDK authentication disclosure:** Presage SmartSpectra SDK v3.5.0 requires online authentication with Presage servers using the operator's `PRESAGE_API_KEY`. The key stays strictly inside the local Node process environment and is never sent to the browser.
- **Optional AI recap disclosure:** If the user clicks **Summarize**, `src/recap.mjs` transmits **only** anonymized aggregate session counts (duration in seconds, average comfort index, tier transition count, final tier label, total blinks, and page turns) to the Null AI Gateway — never frames, waveforms, or PII.
- **Non-medical boundary:** GazeCadence makes zero medical diagnosis, clinical monitoring, or treatment claims and prohibits covert or non-consensual use.

---

## 5. Running Locally (Judge Setup)

Because `@smartspectra/node-sdk@3.5.0` is a native desktop FFI library requiring a local camera (or recorded video file) and a personal Presage API key, GazeCadence runs locally on `127.0.0.1` (`Node >= 20`, zero `node-gyp` build required):

```bash
npm install
PRESAGE_API_KEY="your_presage_key" npm start
# Optional anonymized post-session recap: add GATEWAY_TOKEN="your_gateway_token"
```

Open **`http://127.0.0.1:3480`**, choose your detected camera (or configure `RECORDINGS_DIR` for pre-recorded videos via `sdk.useFile`), accept the Camera Consent Gate, and press **Start Live Session**.

---

## 6. Verification & Quality Baseline

Every automated check below passed locally with zero errors or static warnings before publication:

| Verification Gate | Command / Tool | Result |
|---|---|---|
| **Unit Tests** | `npm test` (`tests/core.test.mjs`) | **7 / 7 passing** |
| **Security Static Audit** | `quick_audit.py --strict` | **0 / 0 / 0 / 0** |
| **UI & WCAG 2.2 AA Audit** | `ui_audit.py --strict` | **0 / 0 / 0 / 0 / 0** |
| **Brand & SVG Audit** | `brand_svg_audit.py --strict` | **0 / 0 / 0 / 0 / 0** |
| **Playwright Live QA** | `1440×900` & `390×844` | **0 errors · overflow: false** |

All UI styles use semantic **OKLCH** custom properties, **CSS Logical Properties**, `≥ 44×44 px` touch targets, visible `:focus-visible` outlines, GPU-composited (`transform`/`opacity`) motion, and `@media (prefers-reduced-motion: reduce)`.

---

## 7. Working Now & Roadmap

Currently working and verified in this repository: native **`@smartspectra/node-sdk@3.5.0`** integration with **`enableTelemetry: false`**, camera discovery (`OV02E10` verified on Windows x64), `useFile()` recorded-video support, strict `ValidationCode` + stability gating, all-frame `blinkSamples` decoding, `DoubleBlinkDetector` (`130–1500 ms` window, `1800 ms` cooldown), `ComfortAdaptationEngine` with EMA smoothing (`alpha = 0.35`), confidence-weighted breathing load, and 2-sample hysteresis, live `Inhaling ↑ / Exhaling ↓` breathing phase readout, Warm Editorial Paper UI, Reading Ruler, custom plain-text reader, one-click memory purge, and optional anonymized AI recap.

Planned next steps:
- **Calibration Wizard:** 20-second guided baseline check for personalized blink-gap and comfort thresholds.
- **EPUB & PDF Local Import:** Client-side document parsing into the adaptive reader without leaving browser memory.
- **Accessibility Preset Profiles:** One-click high-contrast, dyslexia-friendly spacing, and dark parchment modes.

---

### References

1. **Presage SmartSpectra SDK Documentation:** [presagetech.com/docs/smartspectra-sdk](https://presagetech.com/docs/smartspectra-sdk)
2. **SmartSpectra Node.js SDK Repository:** [github.com/Presage-Security/SmartSpectra](https://github.com/Presage-Security/SmartSpectra)
3. **Presage SmartSpectra Challenge: Round Two:** [dev.to/challenges/presage-2026-12-09](https://dev.to/challenges/presage-2026-12-09)
4. **W3C WCAG 2.2 Accessibility Guidelines:** [w3.org/TR/WCAG22](https://www.w3.org/TR/WCAG22/)

---

**License:** Apache License 2.0 — see [`LICENSE`](./LICENSE). Built by **Null** (`AdminNull0`) for Presage SmartSpectra SDK Challenge: Round Two.
