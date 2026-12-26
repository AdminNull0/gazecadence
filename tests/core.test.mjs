import test from 'node:test'
import assert from 'node:assert/strict'
import { ComfortAdaptationEngine, DoubleBlinkDetector } from '../src/adaptive-engine.mjs'
import { buildSdkOptions, extractSignalSummary, REQUESTED_METRICS } from '../src/spectra-engine.mjs'
import { checkRateLimit, createCsrfSecret, safeTokenEquals, isAllowedOrigin } from '../src/security.mjs'

test('DoubleBlinkDetector fires only on valid double-blink when ready and respects cooldown', () => {
  const d = new DoubleBlinkDetector({ minGapMs: 200, maxGapMs: 1000, cooldownMs: 2000 })

  // Unready frames must never fire
  assert.equal(d.ingest({ detected: true, timestampMs: 100, readinessOk: false }).triggered, false)
  assert.equal(d.ingest({ detected: false, timestampMs: 200, readinessOk: false }).triggered, false)

  // First valid blink
  assert.equal(d.ingest({ detected: true, timestampMs: 1000, readinessOk: true }).triggered, false)
  assert.equal(d.ingest({ detected: false, timestampMs: 1120, readinessOk: true }).triggered, false)
  // Second blink 500 ms later -> triggers page advance
  const hit = d.ingest({ detected: true, timestampMs: 1500, readinessOk: true })
  assert.equal(hit.triggered, true)
  assert.equal(hit.gapMs, 500)
  assert.equal(d.totalDoubleBlinks, 1)

  // Immediately repeating inside cooldown must NOT trigger
  d.ingest({ detected: false, timestampMs: 1650, readinessOk: true })
  d.ingest({ detected: true, timestampMs: 1850, readinessOk: true })
  d.ingest({ detected: false, timestampMs: 1950, readinessOk: true })
  assert.equal(d.ingest({ detected: true, timestampMs: 2250, readinessOk: true }).triggered, false)
})

test('ComfortAdaptationEngine enforces stability gating, hysteresis, and purge()', () => {
  const eng = new ComfortAdaptationEngine({ hysteresisSamples: 3 })

  // Unstable readings must not move comfort index
  eng.ingest({ pulseRate: { value: 120, confidence: 20, stable: false } }, { nowMs: 1000 })
  assert.equal(eng.comfortIndex, null)
  assert.equal(eng.tier, 'standard')

  // Seed stable baseline (pulse 70 bpm, breath 12/min, hrv 60 ms)
  for (let i = 0; i < 6; i++) {
    eng.ingest(
      {
        pulseRate: { value: 70, confidence: 80, stable: true },
        breathingRate: { value: 12, confidence: 80, stable: true },
        hrv: { rmssd: 60, sdnn: 70, confidence: 80, stable: true },
      },
      { nowMs: 2000 + i * 2000 }
    )
  }
  assert.equal(eng.tier, 'standard')

  // Sustained elevated strain readings (EMA smoothed, needs 3 consecutive samples due to hysteresis)
  for (let i = 0; i < 6; i++) {
    eng.ingest(
      {
        pulseRate: { value: 92, confidence: 80, stable: true },
        breathingRate: { value: 20, confidence: 80, stable: true },
        hrv: { rmssd: 32, sdnn: 40, confidence: 80, stable: true },
      },
      { nowMs: 20_000 + i * 2000 }
    )
  }
  assert.notEqual(eng.tier, 'standard')

  // Purge clears all session buffers and resets tier
  eng.pushWaveforms({ breathing: [1, 2, 3], pressure: [4, 5, 6] })
  eng.purge()
  assert.equal(eng.comfortIndex, null)
  assert.equal(eng.tier, 'standard')
  assert.equal(eng.breathingTrace.length, 0)
  assert.equal(eng.pressureTrace.length, 0)
})

test('buildSdkOptions fails closed on missing key, disables telemetry, and avoids unavailable metrics', () => {
  assert.throws(() => buildSdkOptions(''), /fail-closed/i)
  const opts = buildSdkOptions('test-placeholder-api-key-value-12345')
  assert.equal(opts.enableTelemetry, false)
  const unavailable = new Set([3, 4, 5, 6, 7])
  for (const m of REQUESTED_METRICS) {
    assert.equal(unavailable.has(m), false, `Unavailable metric ${m} must not be requested`)
  }
})

test('security helpers enforce timing-safe CSRF, loopback origin, and rate limit', () => {
  const tok = createCsrfSecret()
  assert.equal(safeTokenEquals(tok, tok), true)
  assert.equal(safeTokenEquals(tok, 'wrong-token'), false)

  assert.equal(isAllowedOrigin({ headers: { origin: 'http://127.0.0.1:3480' } }, 3480), true)
  assert.equal(isAllowedOrigin({ headers: { origin: 'https://evil.example' } }, 3480), false)

  assert.equal(checkRateLimit('unit-test-rl', 2), true)
  assert.equal(checkRateLimit('unit-test-rl', 2), true)
  assert.equal(checkRateLimit('unit-test-rl', 2), false)
})

test('extractSignalSummary decodes every blink frame and maps ExpressionType enum accurately', () => {
  const summary = extractSignalSummary({
    face: {
      blinking: [
        { detected: false, stable: true, timestamp: 1_700_000_000_000_000 },
        { detected: true, stable: true, timestamp: 1_700_000_000_100_000 },
        { detected: false, stable: true, timestamp: 1_700_000_000_250_000 },
        { detected: true, stable: true, timestamp: 1_700_000_000_550_000 },
        { detected: false, stable: true, timestamp: 1_700_000_000_700_000 },
      ],
      expression: [
        { stable: true, scores: [{ type: 7, confidence: 62 }, { type: 6, confidence: 38 }] },
      ],
    },
    breathing: { upperTrace: [{ value: 1 }, { value: 2 }, { value: 3 }] },
    cardio: { arterialPressureTrace: [{ value: 10 }, { value: 12 }] },
  })
  assert.equal(summary.blinkSamples.length, 5)
  assert.equal(summary.topExpression.label, 'Sad')
  assert.equal(summary.waveforms.breathing.length, 3)

  // Replay all 5 frames through DoubleBlinkDetector -> must fire even though last frame is false!
  const det = new DoubleBlinkDetector()
  let fired = 0
  for (const s of summary.blinkSamples) {
    const r = det.ingest({ detected: s.detected, timestampMs: s.timestampMs, readinessOk: true })
    if (r.triggered) fired += 1
  }
  assert.equal(fired, 1)
  assert.equal(det.totalBlinks, 2)
})

test('ComfortAdaptationEngine detects inhaling/exhaling breathing phase and arms blink badge', () => {
  const eng = new ComfortAdaptationEngine()
  eng.pushWaveforms({ breathing: [0, 0.1, 0.25, 0.45, 0.7, 1.0] })
  assert.equal(eng.getBreathingPhase(), 'Inhaling')
  eng.pushWaveforms({ breathing: [0.9, 0.7, 0.45, 0.2, 0.05, 0.0] })
  assert.equal(eng.getBreathingPhase(), 'Exhaling')

  const det = new DoubleBlinkDetector()
  det.ingest({ detected: true, timestampMs: 1000, readinessOk: true })
  assert.equal(det.isAwaitingSecondBlink(), true)
})

test('ComfortAdaptationEngine applies EMA smoothing so single-packet dips do not cause erratic jumps', () => {
  const eng = new ComfortAdaptationEngine({ hysteresisSamples: 2, emaAlpha: 0.35 })

  // Seed calm baseline (70 bpm, 12/min, 60 ms -> 84 anchor + 8 calm breathing bonus = 92)
  for (let i = 0; i < 6; i++) {
    eng.ingest(
      {
        pulseRate: { value: 70, confidence: 90, stable: true },
        breathingRate: { value: 12, confidence: 90, stable: true },
        hrv: { rmssd: 60, sdnn: 70, confidence: 90, stable: true },
      },
      { nowMs: 1000 + i * 2000 }
    )
  }
  assert.equal(eng.comfortIndex, 92)
  assert.equal(eng.tier, 'standard')

  // Single noisy packet: slightly elevated stable pulse + unstable low-conf rapid breathing
  eng.ingest(
    {
      pulseRate: { value: 76, confidence: 85, stable: true },
      breathingRate: { value: 24, confidence: 25, stable: false },
    },
    { nowMs: 14_000 }
  )
  const dipped = eng.comfortIndex
  assert.ok(dipped >= 72, `Expected EMA-smoothed comfortIndex >= 72, got ${dipped}`)
  assert.equal(eng.tier, 'standard')

  // Return to calm baseline -> index recovers smoothly upward
  eng.ingest(
    {
      pulseRate: { value: 70, confidence: 90, stable: true },
      breathingRate: { value: 12, confidence: 90, stable: true },
      hrv: { rmssd: 60, sdnn: 70, confidence: 90, stable: true },
    },
    { nowMs: 16_000 }
  )
  assert.ok(eng.comfortIndex > dipped, `Expected recovery > ${dipped}, got ${eng.comfortIndex}`)
  assert.equal(eng.tier, 'standard')
})
