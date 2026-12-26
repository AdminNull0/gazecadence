// Pure deterministic signal-processing engines for GazeCadence (non-medical ergonomics).
// Strictly zero mocks: operates solely on real protobuf metrics decoded from @smartspectra/node-sdk.

export const COMFORT_TIERS = Object.freeze({
  standard: {
    id: 'standard',
    label: 'Standard Reading',
    lineHeight: 1.65,
    fontScale: 1.0,
    letterSpacingEm: 0.0,
    warmShift: 0.0,
    suggestion: 'Signals look steady. Keep reading at your natural pace.',
  },
  relaxed: {
    id: 'relaxed',
    label: 'Relaxed Spacing',
    lineHeight: 1.85,
    fontScale: 1.08,
    letterSpacingEm: 0.012,
    warmShift: 0.45,
    suggestion: 'Comfort spacing widened slightly to ease visual load.',
  },
  'rest-suggested': {
    id: 'rest-suggested',
    label: '20-20-20 Rest Cue',
    lineHeight: 1.95,
    fontScale: 1.12,
    letterSpacingEm: 0.02,
    warmShift: 0.85,
    suggestion: 'Consider glancing 20 feet away for 20 seconds when ready.',
  },
})

/**
 * Detects deliberate double-blinks strictly when readiness is OK and hands-free mode is active.
 */
export class DoubleBlinkDetector {
  constructor({
    minGapMs = 130,
    maxGapMs = 1500,
    cooldownMs = 1800,
  } = {}) {
    this.minGapMs = minGapMs
    this.maxGapMs = maxGapMs
    this.cooldownMs = cooldownMs
    this.reset()
  }

  reset() {
    this._prevDetected = false
    this._firstBlinkAtMs = null
    this._firstBlinkWallMs = 0
    this._lastTriggerAtMs = -Infinity
    this.lastBlinkAtMs = null
    this.totalBlinks = 0
    this.totalDoubleBlinks = 0
  }

  isAwaitingSecondBlink(nowWallMs = Date.now()) {
    if (this._firstBlinkAtMs === null || this._firstBlinkWallMs <= 0) return false
    return nowWallMs - this._firstBlinkWallMs <= this.maxGapMs
  }

  /**
   * @param {{ detected: boolean, timestampMs: number, readinessOk: boolean, enabled?: boolean }} sample
   * @returns {{ triggered: boolean, blinkEdge: boolean, gapMs: number | null }}
   */
  ingest({ detected, timestampMs, readinessOk, enabled = true }) {
    if (!Number.isFinite(timestampMs)) {
      return { triggered: false, blinkEdge: false, gapMs: null }
    }
    const isDetected = Boolean(detected)
    const blinkEdge = isDetected && !this._prevDetected
    this._prevDetected = isDetected

    if (!readinessOk || !enabled) {
      // Never fire or hold stale blink pairs across unready frames.
      if (!readinessOk) this._firstBlinkAtMs = null
      return { triggered: false, blinkEdge: false, gapMs: null }
    }

    if (!blinkEdge) {
      if (this._firstBlinkAtMs !== null && timestampMs - this._firstBlinkAtMs > this.maxGapMs) {
        this._firstBlinkAtMs = null
      }
      return { triggered: false, blinkEdge: false, gapMs: null }
    }

    this.totalBlinks += 1
    this.lastBlinkAtMs = timestampMs

    if (timestampMs - this._lastTriggerAtMs < this.cooldownMs) {
      this._firstBlinkAtMs = null
      return { triggered: false, blinkEdge: true, gapMs: null }
    }

    if (this._firstBlinkAtMs === null) {
      this._firstBlinkAtMs = timestampMs
      this._firstBlinkWallMs = Date.now()
      return { triggered: false, blinkEdge: true, gapMs: null }
    }

    const gapMs = timestampMs - this._firstBlinkAtMs
    if (gapMs >= this.minGapMs && gapMs <= this.maxGapMs) {
      this._firstBlinkAtMs = null
      this._firstBlinkWallMs = 0
      this._lastTriggerAtMs = timestampMs
      this.totalDoubleBlinks += 1
      return { triggered: true, blinkEdge: true, gapMs }
    }

    // Outside window: treat this blink as the start of a fresh candidate pair.
    this._firstBlinkAtMs = timestampMs
    this._firstBlinkWallMs = Date.now()
    return { triggered: false, blinkEdge: true, gapMs }
  }
}

/**
 * Computes a transparent, non-medical Visual Comfort Index (0..100) from stable SmartSpectra
 * readings and adapts reading typography with EMA smoothing and 2-sample hysteresis.
 */
export class ComfortAdaptationEngine {
  constructor({ hysteresisSamples = 2, maxTracePoints = 180, emaAlpha = 0.35 } = {}) {
    this.hysteresisSamples = hysteresisSamples
    this.maxTracePoints = maxTracePoints
    this.emaAlpha = emaAlpha
    this.purge()
  }

  purge() {
    this.baselinePulse = null
    this.baselineBreath = null
    this.baselineHrvRmssd = null
    this._baselineSamples = { pulse: [], breath: [], hrv: [] }
    this._blinkTimestampsMs = []
    this._indexHistory = []
    this._smoothedScore = null
    this.tier = 'standard'
    this._candidateTier = 'standard'
    this._candidateCount = 0
    this.tierTransitions = 0
    this.comfortIndex = null
    this.breathingTrace = []
    this.pressureTrace = []
    this.latest = {
      pulseRate: null,
      breathingRate: null,
      hrvRmssd: null,
      hrvSdnn: null,
      talking: null,
      blinking: null,
      topExpression: null,
      blinkRatePerMin: null,
    }
    this.sampleCount = 0
    this.startedAtMs = null
  }

  pushWaveforms({ breathing = [], pressure = [] }) {
    for (const v of breathing) {
      if (Number.isFinite(v)) {
        this.breathingTrace.push(Number(v.toFixed(4)))
        if (this.breathingTrace.length > this.maxTracePoints) this.breathingTrace.shift()
      }
    }
    for (const v of pressure) {
      if (Number.isFinite(v)) {
        this.pressureTrace.push(Number(v.toFixed(4)))
        if (this.pressureTrace.length > this.maxTracePoints) this.pressureTrace.shift()
      }
    }
  }

  /**
   * @param {object} reading - Real extracted SDK fields with explicit `stable` booleans.
   */
  ingest(reading, { nowMs = Date.now(), blinkEdge = false } = {}) {
    if (this.startedAtMs === null) this.startedAtMs = nowMs

    if (blinkEdge) {
      this._blinkTimestampsMs.push(nowMs)
    }
    const windowCutoff = nowMs - 60_000
    while (this._blinkTimestampsMs.length && this._blinkTimestampsMs[0] < windowCutoff) {
      this._blinkTimestampsMs.shift()
    }

    const elapsedMin = Math.max(0.25, (nowMs - this.startedAtMs) / 60_000)
    const blinkRatePerMin =
      this._blinkTimestampsMs.length > 0
        ? Math.round((this._blinkTimestampsMs.length / Math.min(1, elapsedMin)) * 10) / 10
        : null
    this.latest.blinkRatePerMin = blinkRatePerMin

    // Update latest observed readings cleanly (never substitute defaults for missing metrics).
    if (reading.pulseRate) {
      this.latest.pulseRate = reading.pulseRate
      if (reading.pulseRate.stable && Number.isFinite(reading.pulseRate.value)) {
        this._recordBaseline('pulse', reading.pulseRate.value, 6)
      }
    }
    if (reading.breathingRate) {
      this.latest.breathingRate = reading.breathingRate
      if (reading.breathingRate.stable && Number.isFinite(reading.breathingRate.value)) {
        this._recordBaseline('breath', reading.breathingRate.value, 6)
      }
    }
    if (reading.hrv) {
      this.latest.hrvRmssd = {
        value: reading.hrv.rmssd,
        confidence: reading.hrv.confidence,
        stable: reading.hrv.stable,
      }
      this.latest.hrvSdnn = reading.hrv.sdnn
      if (reading.hrv.stable && Number.isFinite(reading.hrv.rmssd)) {
        this._recordBaseline('hrv', reading.hrv.rmssd, 4)
      }
    }
    if (reading.talking !== undefined && reading.talking !== null) {
      this.latest.talking = reading.talking
    }
    if (reading.blinking !== undefined && reading.blinking !== null) {
      this.latest.blinking = reading.blinking
    }
    if (reading.topExpression) {
      this.latest.topExpression = reading.topExpression
    }

    // Only adjust comfort index when at least one core signal is flagged stable by the SDK.
    const hasStableSignal = Boolean(
      (reading.pulseRate?.stable && Number.isFinite(reading.pulseRate.value)) ||
        (reading.breathingRate?.stable && Number.isFinite(reading.breathingRate.value)) ||
        (reading.hrv?.stable && Number.isFinite(reading.hrv.rmssd)) ||
        (reading.topExpression?.stable && reading.topExpression.label)
    )

    if (!hasStableSignal) {
      return this.snapshot()
    }

    let score = 84 // neutral calm reading anchor prior to relative deviations
    let contributors = 0

    if (reading.pulseRate?.stable && this.baselinePulse !== null && this.baselinePulse > 0) {
      const deltaPct = ((reading.pulseRate.value - this.baselinePulse) / this.baselinePulse) * 100
      if (deltaPct > 3) score -= Math.min(28, (deltaPct - 3) * 1.9)
      else if (deltaPct < -2) score += Math.min(8, Math.abs(deltaPct))
      contributors += 1
    }

    if (reading.breathingRate?.stable && this.baselineBreath !== null && this.baselineBreath > 0) {
      const deltaPct = ((reading.breathingRate.value - this.baselineBreath) / this.baselineBreath) * 100
      if (deltaPct > 8) score -= Math.min(24, (deltaPct - 8) * 1.1)
      else if (reading.breathingRate.value <= 12 && reading.breathingRate.value >= 5) score += 8
      contributors += 1
    } else if (
      reading.breathingRate &&
      Number.isFinite(reading.breathingRate.value) &&
      reading.breathingRate.value > 19 &&
      (reading.breathingRate.stable || (reading.breathingRate.confidence ?? 0) >= 20)
    ) {
      const confWeight = reading.breathingRate.stable
        ? 1
        : Math.max(0.4, Math.min(1, (reading.breathingRate.confidence ?? 35) / 80))
      score -= Math.min(22, (10 + (reading.breathingRate.value - 19) * 2.2) * confWeight)
      contributors += 1
    }

    if (reading.hrv?.stable && this.baselineHrvRmssd !== null && this.baselineHrvRmssd > 0) {
      const dropPct = ((this.baselineHrvRmssd - reading.hrv.rmssd) / this.baselineHrvRmssd) * 100
      if (dropPct > 8) score -= Math.min(22, (dropPct - 8) * 0.95)
      else if (dropPct < -5) score += Math.min(8, Math.abs(dropPct) * 0.5)
      contributors += 1
    }

    if (blinkRatePerMin !== null && elapsedMin >= 0.5) {
      // Sustained very low blink rate (< 9/min) commonly accompanies intense screen staring.
      if (blinkRatePerMin < 9) score -= (9 - blinkRatePerMin) * 2.5
      else if (blinkRatePerMin >= 12 && blinkRatePerMin <= 22) score += 4
      contributors += 1
    }

    if (contributors > 0) {
      const rawClamped = Math.max(0, Math.min(100, score))
      this._smoothedScore =
        this._smoothedScore === null
          ? rawClamped
          : this._smoothedScore * (1 - this.emaAlpha) + rawClamped * this.emaAlpha
      const clamped = Math.max(0, Math.min(100, Math.round(this._smoothedScore)))
      this.comfortIndex = clamped
      this._indexHistory.push(clamped)
      if (this._indexHistory.length > 300) this._indexHistory.shift()
      this.sampleCount += 1

      const desiredTier =
        clamped < 54 ? 'rest-suggested' : clamped < 72 ? 'relaxed' : 'standard'

      const tierRank = { standard: 0, relaxed: 1, 'rest-suggested': 2 }
      const curRank = tierRank[this.tier] ?? 0
      const desiredRank = tierRank[desiredTier] ?? 0
      const candRank = tierRank[this._candidateTier] ?? 0

      if (desiredTier === this.tier) {
        this._candidateTier = desiredTier
        this._candidateCount = 0
      } else if (desiredTier === this._candidateTier) {
        this._candidateCount += 1
        if (this._candidateCount >= this.hysteresisSamples) {
          this.tier = desiredTier
          this._candidateCount = 0
          this.tierTransitions += 1
        }
      } else if (
        this._candidateCount > 0 &&
        ((desiredRank > curRank && candRank > curRank) ||
          (desiredRank < curRank && candRank < curRank))
      ) {
        this._candidateTier = desiredTier
        this._candidateCount += 1
        if (this._candidateCount >= this.hysteresisSamples) {
          this.tier = desiredTier
          this._candidateCount = 0
          this.tierTransitions += 1
        }
      } else {
        this._candidateTier = desiredTier
        this._candidateCount = 1
      }
    }

    return this.snapshot()
  }

  _recordBaseline(key, val, targetCount) {
    const arr = this._baselineSamples[key]
    if (arr.length < targetCount) {
      arr.push(val)
      const avg = arr.reduce((a, b) => a + b, 0) / arr.length
      if (key === 'pulse') this.baselinePulse = avg
      if (key === 'breath') this.baselineBreath = avg
      if (key === 'hrv') this.baselineHrvRmssd = avg
    }
  }

  averageComfortIndex() {
    if (!this._indexHistory.length) return null
    return Math.round(this._indexHistory.reduce((a, b) => a + b, 0) / this._indexHistory.length)
  }

  getBreathingPhase() {
    if (this.breathingTrace.length < 6) return null
    const recent = this.breathingTrace.slice(-6)
    const min = Math.min(...this.breathingTrace.slice(-30))
    const max = Math.max(...this.breathingTrace.slice(-30))
    const span = Math.max(0.001, max - min)
    const delta = recent[recent.length - 1] - recent[0]
    if (delta > 0.015 * span) return 'Inhaling'
    if (delta < -0.015 * span) return 'Exhaling'
    return 'Steady'
  }

  snapshot() {
    return {
      comfortIndex: this.comfortIndex,
      averageComfortIndex: this.averageComfortIndex(),
      tier: COMFORT_TIERS[this.tier] || COMFORT_TIERS.standard,
      tierTransitions: this.tierTransitions,
      sampleCount: this.sampleCount,
      breathingPhase: this.getBreathingPhase(),
      latest: this.latest,
      waveforms: {
        breathing: this.breathingTrace.slice(-90),
        pressure: this.pressureTrace.slice(-90),
      },
      durationSec: this.startedAtMs ? Math.max(0, Math.round((Date.now() - this.startedAtMs) / 1000)) : 0,
    }
  }
}
