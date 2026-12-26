// Real @smartspectra/node-sdk@3.5.0 engine wrapper (enableTelemetry: false, zero mocks).
import { EventEmitter } from 'node:events'
import path from 'node:path'
import { existsSync } from 'node:fs'
import {
  CameraSelection,
  ProcessingStatus,
  SmartSpectraLogLevel,
  SmartSpectraSDK,
  ValidationCode,
  breathingMetrics,
  cardioMetrics,
  faceMetrics,
} from '@smartspectra/node-sdk'
import { decodeMetrics } from '@smartspectra/node-sdk/messages'
import { ComfortAdaptationEngine, DoubleBlinkDetector } from './adaptive-engine.mjs'

export const REQUESTED_METRICS = Object.freeze([
  ...breathingMetrics, // CHEST_BREATHING(0), ABDOMEN_BREATHING(1), BREATHING_RATE(2)
  ...cardioMetrics,    // PULSE_RATE(15), ARTERIAL_PRESSURE_TRACE(16), HRV(17)
  ...faceMetrics,      // FACE_LANDMARKS(11), BLINKING(12), TALKING(13), EXPRESSIONS(14)
])

export const VALIDATION_HINTS = Object.freeze({
  [ValidationCode.kOk]: 'Signal clear — face centered and lighting steady.',
  [ValidationCode.kNoFaceFound]: 'Move into frame so your face is visible.',
  [ValidationCode.kMultipleFacesFound]: 'Ensure only one face is in the camera view.',
  [ValidationCode.kFaceNotCentered]: 'Center your face gently within the camera frame.',
  [ValidationCode.kFaceSizeOutOfRange]: 'Adjust distance slightly from the screen.',
  [ValidationCode.kTooDark]: 'Add soft front lighting for reliable signal quality.',
  [ValidationCode.kTooBright]: 'Reduce harsh backlight or direct glare.',
  [ValidationCode.kChestNotVisible]: 'Tilt screen slightly so upper chest is visible for breathing.',
  [ValidationCode.kCameraTuning]: 'Camera adjusting exposure and focus…',
  [ValidationCode.kFrameRateTooLow]: 'Frame rate low — close heavy background video apps.',
  [ValidationCode.kExcessiveMotion]: 'Pause head motion briefly to stabilize readings.',
  [ValidationCode.kFaceTooClose]: 'Step back slightly from the camera.',
  [ValidationCode.kFaceTooFar]: 'Move slightly closer to the camera.',
  [ValidationCode.kFaceTooHigh]: 'Lower your chin or tilt the camera up slightly.',
  [ValidationCode.kFaceTooLow]: 'Raise your posture or tilt the camera down slightly.',
  [ValidationCode.kFaceNotForward]: 'Face the screen directly for reliable sensing.',
})

export const STATUS_LABELS = Object.freeze({
  [ProcessingStatus.kUninitialized]: 'uninitialized',
  [ProcessingStatus.kIdle]: 'idle',
  [ProcessingStatus.kStarting]: 'starting',
  [ProcessingStatus.kRunning]: 'running',
  [ProcessingStatus.kStopping]: 'stopping',
  [ProcessingStatus.kError]: 'error',
})

const EXPRESSION_LABELS = Object.freeze({
  0: 'Unspecified',
  1: 'Angry',
  2: 'Contempt',
  3: 'Disgust',
  4: 'Fear',
  5: 'Happy',
  6: 'Neutral',
  7: 'Sad',
  8: 'Surprise',
})

function toMs(ts, fallbackMs = null) {
  if (ts === null || ts === undefined) return fallbackMs
  const n = typeof ts === 'object' && typeof ts.toNumber === 'function' ? ts.toNumber() : Number(ts)
  if (!Number.isFinite(n) || n <= 0) return fallbackMs
  if (n > 1e12) return Math.round(n / 1000)
  if (n > 1e9) return Math.round(n)
  return fallbackMs
}

export function buildSdkOptions(apiKey) {
  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length < 16) {
    throw new Error('PRESAGE_API_KEY is missing or invalid (fail-closed).')
  }
  return {
    apiKey: apiKey.trim(),
    requestedMetrics: [...REQUESTED_METRICS],
    enableAccumulatedOutput: false,
    logLevel: SmartSpectraLogLevel.kWarning,
    enableTelemetry: false, // Mandatory privacy opt-out — disclosed in UI and docs.
  }
}

export function extractSignalSummary(decoded) {
  const pulseArr = decoded?.cardio?.pulseRate || []
  const lastPulse = pulseArr.length ? pulseArr[pulseArr.length - 1] : null
  const pressureArr = decoded?.cardio?.arterialPressureTrace || []
  const hrvArr = decoded?.cardio?.hrv || []
  const lastHrv = hrvArr.length ? hrvArr[hrvArr.length - 1] : null

  const breathArr = decoded?.breathing?.rate || []
  const lastBreath = breathArr.length ? breathArr[breathArr.length - 1] : null
  const upperTrace = decoded?.breathing?.upperTrace || []

  const blinkArr = decoded?.face?.blinking || []
  const lastBlink = blinkArr.length ? blinkArr[blinkArr.length - 1] : null
  const talkArr = decoded?.face?.talking || []
  const lastTalk = talkArr.length ? talkArr[talkArr.length - 1] : null
  const exprArr = decoded?.face?.expression || []
  const lastExpr = exprArr.length ? exprArr[exprArr.length - 1] : null

  let topExpression = null
  if (lastExpr?.scores?.length) {
    let best = lastExpr.scores[0]
    for (const s of lastExpr.scores) {
      if ((s.confidence ?? 0) > (best.confidence ?? 0)) best = s
    }
    topExpression = {
      label: EXPRESSION_LABELS[best.type] || `Type ${best.type ?? 'unknown'}`,
      confidence: Number.isFinite(best.confidence) ? Math.round(best.confidence) : null,
      stable: Boolean(lastExpr.stable),
    }
  }

  return {
    pulseRate: lastPulse
      ? {
          value: Number.isFinite(lastPulse.value) ? Math.round(lastPulse.value * 10) / 10 : null,
          confidence: Number.isFinite(lastPulse.confidence) ? Math.round(lastPulse.confidence) : null,
          stable: Boolean(lastPulse.stable),
        }
      : null,
    hrv: lastHrv
      ? {
          rmssd: Number.isFinite(lastHrv.rmssd) ? Math.round(lastHrv.rmssd * 10) / 10 : null,
          sdnn: Number.isFinite(lastHrv.sdnn) ? Math.round(lastHrv.sdnn * 10) / 10 : null,
          confidence: Number.isFinite(lastHrv.confidence) ? Math.round(lastHrv.confidence) : null,
          stable: Boolean(lastHrv.stable),
        }
      : null,
    breathingRate: lastBreath
      ? {
          value: Number.isFinite(lastBreath.value) ? Math.round(lastBreath.value * 10) / 10 : null,
          confidence: Number.isFinite(lastBreath.confidence) ? Math.round(lastBreath.confidence) : null,
          stable: Boolean(lastBreath.stable),
        }
      : null,
    blinking: lastBlink
      ? { detected: Boolean(lastBlink.detected), stable: Boolean(lastBlink.stable) }
      : null,
    blinkSamples: blinkArr.map((b) => ({
      detected: Boolean(b.detected),
      stable: Boolean(b.stable),
      timestampMs: toMs(b.timestamp, null),
    })),
    talking: lastTalk
      ? { detected: Boolean(lastTalk.detected), stable: Boolean(lastTalk.stable) }
      : null,
    topExpression,
    waveforms: {
      breathing: upperTrace.slice(-48).map((p) => p.value).filter(Number.isFinite),
      pressure: pressureArr.slice(-48).map((p) => p.value).filter(Number.isFinite),
    },
  }
}

export class SpectraController extends EventEmitter {
  constructor({ apiKey = process.env.PRESAGE_API_KEY || '', recordingsDir = null } = {}) {
    super()
    this.apiKey = apiKey
    this.recordingsDir = recordingsDir ? path.resolve(recordingsDir) : null
    this.sdk = null
    this.status = 'idle'
    this.validation = {
      code: null,
      ok: false,
      hint: 'Grant camera consent and start a session to begin live sensing.',
    }
    this.handsFreeEnabled = true
    this.consentGranted = false
    this.activeSource = null
    this.lastError = null
    this._lastOkAtMs = 0
    this._lastBlinkSampleMs = 0
    this._transitionLock = Promise.resolve()
    this.blinkDetector = new DoubleBlinkDetector()
    this.comfortEngine = new ComfortAdaptationEngine()
  }

  static listCameras() {
    try {
      return SmartSpectraSDK.availableCameras()
    } catch {
      return []
    }
  }

  hasApiKey() {
    return typeof this.apiKey === 'string' && this.apiKey.trim().length >= 16
  }

  setConsent(granted) {
    this.consentGranted = Boolean(granted)
    this.emit('state', this.getState())
  }

  setHandsFree(enabled) {
    this.handsFreeEnabled = Boolean(enabled)
    this.emit('state', this.getState())
  }

  getState() {
    const snap = this.comfortEngine.snapshot()
    return {
      sdkVersion: SmartSpectraSDK.version,
      telemetryEnabled: false,
      hasApiKey: this.hasApiKey(),
      consentGranted: this.consentGranted,
      handsFreeEnabled: this.handsFreeEnabled,
      status: this.status,
      activeSource: this.activeSource,
      validation: this.validation,
      lastError: this.lastError,
      totalBlinks: this.blinkDetector.totalBlinks,
      totalDoubleBlinks: this.blinkDetector.totalDoubleBlinks,
      lastBlinkAtMs: this.blinkDetector.lastBlinkAtMs,
      awaitingSecondBlink: this.blinkDetector.isAwaitingSecondBlink(Date.now()),
      ...snap,
    }
  }

  async start({ cameraId = null, videoFile = null } = {}) {
    const run = async () => {
      if (!this.consentGranted) {
        throw Object.assign(new Error('Explicit camera consent is required before starting.'), { status: 403 })
      }
      const options = buildSdkOptions(this.apiKey)

      if (this.sdk) {
        await this._stopUnlocked()
      }

      this.lastError = null
      this._lastBlinkSampleMs = 0
      this._lastOkAtMs = 0
      this.status = 'starting'
      this.emit('state', this.getState())

      const sdk = new SmartSpectraSDK(options)
      this.sdk = sdk

      sdk.on('processingStatus', (code) => {
        if (this.sdk !== sdk) return
        this.status = STATUS_LABELS[code] || 'unknown'
        this.emit('state', this.getState())
      })

      sdk.on('validationStatus', (code, _ts, sdkHint) => {
        if (this.sdk !== sdk) return
        const ok = code === ValidationCode.kOk
        if (ok) this._lastOkAtMs = Date.now()
        this.validation = {
          code,
          ok,
          hint: sdkHint || VALIDATION_HINTS[code] || 'Adjust framing for clear signal quality.',
        }
        this.emit('state', this.getState())
      })

      sdk.on('metrics', (buf, timestampUs) => {
        if (this.sdk !== sdk) return
        let decoded
        try {
          decoded = decodeMetrics(buf)
        } catch {
          return
        }
        const summary = extractSignalSummary(decoded)
        this.comfortEngine.pushWaveforms(summary.waveforms)

        const nowMs = toMs(timestampUs, Date.now())
        const samples = summary.blinkSamples || []
        let anyBlinkEdge = false
        for (let i = 0; i < samples.length; i++) {
          const sample = samples[i]
          const sampleTs =
            sample.timestampMs !== null
              ? sample.timestampMs
              : nowMs - (samples.length - 1 - i) * 33
          if (sampleTs <= this._lastBlinkSampleMs) continue
          this._lastBlinkSampleMs = sampleTs

          const recentlyReady =
            this.validation.ok || (Date.now() - this._lastOkAtMs <= 2000 && sample.stable)
          const blinkResult = this.blinkDetector.ingest({
            detected: sample.detected,
            timestampMs: sampleTs,
            readinessOk: recentlyReady,
            enabled: this.handsFreeEnabled,
          })
          if (blinkResult.blinkEdge) anyBlinkEdge = true
          if (blinkResult.triggered) {
            this.emit('action', { type: 'advance', gapMs: blinkResult.gapMs, at: Date.now() })
          }
        }

        this.comfortEngine.ingest(summary, { nowMs, blinkEdge: anyBlinkEdge })
        this.emit('state', this.getState())
      })

      sdk.on('error', (code, message, retryable) => {
        if (this.sdk !== sdk) return
        // Ignore late state-transition noise while stopping
        if (this.status === 'stopping' || this.status === 'idle') return
        this.lastError = { code, message: String(message || 'SDK error'), retryable: Boolean(retryable) }
        this.status = 'error'
        this.emit('state', this.getState())
      })

      if (videoFile) {
        if (!this.recordingsDir) {
          throw Object.assign(new Error('Recorded-file input is not enabled on this server.'), { status: 400 })
        }
        const resolved = path.resolve(this.recordingsDir, path.basename(String(videoFile)))
        if (!resolved.startsWith(this.recordingsDir + path.sep) || !existsSync(resolved)) {
          throw Object.assign(new Error('Recording file not found inside recordings directory.'), { status: 404 })
        }
        sdk.useFile(resolved)
        this.activeSource = { kind: 'file', label: path.basename(resolved) }
      } else if (cameraId) {
        const cameras = SpectraController.listCameras()
        const match = cameras.find((c) => c.id === cameraId)
        if (!match) {
          throw Object.assign(new Error('Selected camera not found.'), { status: 400 })
        }
        sdk.useCamera(CameraSelection.byId(match.id), { width: 1280, height: 720, fps: 30 })
        this.activeSource = { kind: 'camera', label: match.name || 'Selected Camera' }
      } else {
        sdk.useCamera(CameraSelection.default, { width: 1280, height: 720, fps: 30 })
        this.activeSource = { kind: 'camera', label: 'Default Camera' }
      }

      try {
        sdk.start()
      } catch (err) {
        this.lastError = { code: err?.code ?? -1, message: err?.message || 'Failed to start SmartSpectra SDK.', retryable: Boolean(err?.retryable) }
        this.status = 'error'
        sdk.removeAllListeners()
        await sdk.destroy().catch(() => {})
        this.sdk = null
        this.emit('state', this.getState())
        throw err
      }

      this.emit('state', this.getState())
      return this.getState()
    }
    const next = this._transitionLock.then(run, run)
    this._transitionLock = next.catch(() => {})
    return next
  }

  async _stopUnlocked() {
    this.status = 'stopping'
    if (this.sdk) {
      const current = this.sdk
      this.sdk = null
      current.removeAllListeners()
      await current.stopAsync().catch(() => {})
      await current.destroy().catch(() => {})
    }
    this.status = 'idle'
    this.activeSource = null
    this.lastError = null
    this._lastBlinkSampleMs = 0
    this.validation = {
      code: null,
      ok: false,
      hint: 'Session stopped. Camera released.',
    }
    this.emit('state', this.getState())
    return this.getState()
  }

  async stop() {
    const next = this._transitionLock.then(() => this._stopUnlocked(), () => this._stopUnlocked())
    this._transitionLock = next.catch(() => {})
    return next
  }

  async purge() {
    await this.stop()
    this.blinkDetector.reset()
    this.comfortEngine.purge()
    this.consentGranted = false
    this.lastError = null
    this.validation = {
      code: null,
      ok: false,
      hint: 'Session memory cleared and camera consent reset.',
    }
    this.emit('state', this.getState())
    return this.getState()
  }
}
