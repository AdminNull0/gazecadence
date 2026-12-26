// GazeCadence browser client — pure DOM, zero innerHTML, zero browser token storage.

const CHAPTERS = [
  {
    num: '01',
    kicker: '01 · ACCESSIBLE ERGONOMICS',
    title: 'Reading Without Friction',
    subtitle: 'How optical human sensing removes constant keyboard and mouse strain.',
    paragraphs: [
      'Sustained screen reading asks small hand muscles and eye focusing systems to hold tension for hours without feedback. When fatigue builds quietly, most people only notice after neck stiffness or blurred lines set in.',
      'GazeCadence pairs the Presage SmartSpectra SDK with calm editorial typography. Instead of interrupting your work with loud dashboards, the page subtly adapts line spacing and warmth when verified signals suggest rising visual load.',
      'Hands-free navigation uses a deliberate double-blink gesture gated by strict readiness checks. If lighting shifts or you turn away, automation pauses cleanly so false triggers never hijack your place.',
    ],
  },
  {
    num: '02',
    kicker: '02 · SIGNAL READINESS',
    title: 'Why Gating Matters Before Adaptation',
    subtitle: 'Raw camera streams are noisy — trustworthy assistive tech waits for clear frames.',
    paragraphs: [
      'A common mistake in camera-based interfaces is reacting to every incoming packet regardless of tracking quality. Shadows, head turns, or sudden glare can mimic blinks or distort breathing cadence.',
      'Every event entering GazeCadence passes two gates before touching the page: SmartSpectra ValidationCode must report clear framing (kOk), and each pulse, breathing, or HRV readout must carry its SDK stability flag.',
      'When readiness dips, the Signal Readiness panel explains exactly what to adjust — softer front lighting, centered posture, or pausing briefly — instead of guessing behind the scenes.',
    ],
  },
  {
    num: '03',
    kicker: '03 · PRIVACY BY DEFAULT',
    title: 'Consent, Zero Storage & Telemetry Opt-Out',
    subtitle: 'Assistive technology only earns trust when the person in front of the lens stays in control.',
    paragraphs: [
      'GazeCadence keeps SDK telemetry explicitly turned off (enableTelemetry: false) and refuses to start capture until you confirm the in-app camera consent dialog.',
      'No video clips, face landmarks, or physiological histories are written to disk or browser storage. Everything lives strictly in volatile process memory during an active session.',
      'Clicking Stop Camera & Purge Session releases the camera device immediately, resets consent, and clears every waveform buffer and summary counter in one step.',
    ],
  },
  {
    num: '04',
    kicker: '04 · VISUAL COMFORT',
    title: 'Typography That Breathes With You',
    subtitle: 'Subtle adjustments beat disruptive pop-ups during deep focus.',
    paragraphs: [
      'Reading comfort is not a medical metric — it is an ergonomic choice. GazeCadence computes a transparent 0–100 Visual Comfort Index relative to your own early-session baseline across stable breathing, pulse, HRV, and blink cadence.',
      'EMA smoothing and two-sample hysteresis prevent flickering: two consecutive readings in a new band are required before spacing shifts from Standard (1.65×) to Relaxed (1.85×) or surfaces a gentle 20-20-20 Rest Cue (1.95×).',
      'At any moment, keyboard controls (ArrowDown, ArrowUp, Space) override hands-free navigation immediately. You remain the final authority over pace and comfort.',
    ],
  },
  {
    num: '05',
    kicker: '05 · POST-SESSION REFLECTION',
    title: 'Closing the Loop Responsibly',
    subtitle: 'Aggregate ergonomic totals summarized without exposing personal frames.',
    paragraphs: [
      'When you finish a reading block, an optional Session Recap button forwards only anonymized numeric totals — duration, average comfort index, tier transitions, and blink counts — to the Null AI Gateway.',
      'Raw waveforms, camera streams, and personally identifiable data never leave the local loopback engine during recap generation.',
      'Thank you for exploring GazeCadence — calm, consent-first reading ergonomics built on Presage SmartSpectra SDK v3.5.0.',
    ],
  },
]

const state = {
  csrfToken: null,
  chapterIdx: 0,
  focusedParagraph: 0,
  focusRuler: false,
  customChapter: null,
  live: null,
}

const el = (id) => document.getElementById(id)

async function apiPost(pathname, body = {}) {
  if (!state.csrfToken) await refreshCsrf()
  const res = await fetch(pathname, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': state.csrfToken || '',
    },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`)
  }
  return data
}

async function refreshCsrf() {
  const res = await fetch('/api/csrf')
  const data = await res.json()
  if (data?.csrfToken) state.csrfToken = data.csrfToken
}

function getActiveList() {
  return state.customChapter ? [...CHAPTERS, state.customChapter] : CHAPTERS
}

function renderChapterList() {
  const list = el('chapter-list')
  list.replaceChildren()
  const items = getActiveList()
  items.forEach((ch, idx) => {
    const li = document.createElement('li')
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'chapter-btn'
    if (idx === state.chapterIdx) btn.setAttribute('aria-current', 'page')

    const num = document.createElement('span')
    num.className = 'chapter-num'
    num.textContent = ch.num

    const title = document.createElement('span')
    title.textContent = ch.title

    btn.append(num, title)
    btn.addEventListener('click', () => {
      state.chapterIdx = idx
      state.focusedParagraph = 0
      renderReader()
    })
    li.appendChild(btn)
    list.appendChild(li)
  })
}

function renderReader() {
  const items = getActiveList()
  if (state.chapterIdx >= items.length) state.chapterIdx = 0
  if (state.chapterIdx < 0) state.chapterIdx = items.length - 1
  const ch = items[state.chapterIdx]

  el('article-kicker').textContent = ch.kicker
  el('article-title').textContent = ch.title
  el('article-subtitle').textContent = ch.subtitle
  el('chapter-progress').textContent = `Chapter ${state.chapterIdx + 1} of ${items.length}`

  const body = el('article-body')
  body.replaceChildren()
  ch.paragraphs.forEach((text, i) => {
    const p = document.createElement('p')
    p.textContent = text
    if (i === state.focusedParagraph) p.classList.add('is-focused')
    p.addEventListener('click', () => {
      state.focusedParagraph = i
      renderReader()
    })
    body.appendChild(p)
  })

  el('reader-article').classList.toggle('ruler-active', state.focusRuler)
  renderChapterList()
}

function advanceChapter(delta = 1) {
  const items = getActiveList()
  state.chapterIdx = (state.chapterIdx + delta + items.length) % items.length
  state.focusedParagraph = 0
  renderReader()
}

function flashBlinkBadge() {
  const badge = el('blink-ring')
  badge.textContent = 'Double-Blink: Turned Page'
  badge.classList.add('blink-flash')
  setTimeout(() => {
    badge.classList.remove('blink-flash')
    badge.textContent = state.live?.handsFreeEnabled ? 'Double-Blink: Ready' : 'Double-Blink: Paused'
  }, 1500)
}

function updateSparkline(polyId, values) {
  const poly = el(polyId)
  if (!poly) return
  if (!Array.isArray(values) || values.length < 2) {
    poly.setAttribute('points', '')
    return
  }
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = Math.max(0.0001, max - min)
  const width = 260
  const height = 56
  const pad = 6
  const pts = values.map((v, i) => {
    const x = ((i / (values.length - 1)) * (width - pad * 2) + pad).toFixed(1)
    const y = (height - pad - ((v - min) / span) * (height - pad * 2)).toFixed(1)
    return `${x},${y}`
  })
  poly.setAttribute('points', pts.join(' '))
}

function applyLiveState(s) {
  state.live = s
  const tierId = s.tier?.id || 'standard'
  document.body.dataset.tier = tierId

  const tierPill = el('tier-pill')
  const lineHeightStr = s.tier?.lineHeight ? ` · ${s.tier.lineHeight.toFixed(2)}×` : ''
  tierPill.textContent = `${s.tier?.label || 'Standard Reading'}${lineHeightStr}`
  tierPill.className = 'tier-pill ' + (
    tierId === 'rest-suggested' ? 'tier-rest' : tierId === 'relaxed' ? 'tier-relaxed' : 'tier-standard'
  )

  el('rest-banner').hidden = tierId !== 'rest-suggested'
  el('session-status-badge').textContent = (s.status || 'idle').toUpperCase()
  el('readiness-hint').textContent = s.validation?.hint || 'Awaiting camera session.'

  const errEl = el('sdk-error-banner')
  if (s.lastError?.message) {
    errEl.hidden = false
    errEl.textContent = s.lastError.message
  } else {
    errEl.hidden = true
    errEl.textContent = ''
  }

  const startStop = el('btn-start-stop')
  const running = s.status === 'running' || s.status === 'starting'
  startStop.textContent = running ? 'Stop Session' : 'Start Live Session'

  const hfBtn = el('btn-handsfree')
  hfBtn.setAttribute('aria-pressed', String(Boolean(s.handsFreeEnabled)))
  hfBtn.textContent = s.handsFreeEnabled ? 'Hands-Free: ON' : 'Hands-Free: OFF'

  const blinkRing = el('blink-ring')
  if (!blinkRing.classList.contains('blink-flash')) {
    if (s.awaitingSecondBlink && s.handsFreeEnabled) {
      blinkRing.textContent = 'Blink 1/2 — blink again'
      blinkRing.classList.add('blink-arming')
    } else {
      blinkRing.classList.remove('blink-arming')
      blinkRing.textContent = s.handsFreeEnabled ? 'Double-Blink: Ready' : 'Double-Blink: Paused'
    }
  }

  // Comfort index
  const idx = s.comfortIndex
  el('comfort-value').textContent = idx !== null && idx !== undefined ? `${idx}` : '—'
  el('comfort-meter').style.transform = `scaleX(${idx !== null && idx !== undefined ? Math.max(0.02, idx / 100) : 0})`
  el('comfort-suggestion').textContent = s.tier?.suggestion || 'Updates strictly from stable SmartSpectra readings.'

  // KPIs
  const lat = s.latest || {}
  const pulse = lat.pulseRate
  el('kpi-pulse').textContent = pulse?.value != null ? `${pulse.value} bpm` : '—'
  el('stab-pulse').textContent = pulse ? (pulse.stable ? `stable (${pulse.confidence ?? 0}%)` : `low conf (${pulse.confidence ?? 0}%)`) : 'awaiting'
  el('stab-pulse').classList.toggle('is-stable', Boolean(pulse?.stable))

  const breath = lat.breathingRate
  el('kpi-breath').textContent = breath?.value != null ? `${breath.value}/min` : '—'
  el('stab-breath').textContent = breath ? (breath.stable ? `stable (${breath.confidence ?? 0}%)` : `low conf (${breath.confidence ?? 0}%)`) : 'awaiting'
  el('stab-breath').classList.toggle('is-stable', Boolean(breath?.stable))

  const hrv = lat.hrvRmssd
  el('kpi-hrv').textContent = hrv?.value != null ? `${hrv.value} ms` : '—'
  el('stab-hrv').textContent = hrv ? (hrv.stable ? `stable (${hrv.confidence ?? 0}%)` : `low conf (${hrv.confidence ?? 0}%)`) : 'awaiting'
  el('stab-hrv').classList.toggle('is-stable', Boolean(hrv?.stable))

  el('kpi-blink').textContent = lat.blinkRatePerMin != null ? `${lat.blinkRatePerMin}/min` : `${s.totalBlinks || 0}`
  el('stab-blink').textContent = `${s.totalDoubleBlinks || 0} page turns`

  const phaseArrow = s.breathingPhase === 'Inhaling' ? 'Inhaling ↑' : s.breathingPhase === 'Exhaling' ? 'Exhaling ↓' : s.breathingPhase || ''
  const exprText = lat.topExpression?.label || ''
  el('expr-label').textContent = phaseArrow && exprText ? `${phaseArrow} · ${exprText}` : (phaseArrow || exprText || '—')
  el('talk-label').textContent = lat.talking?.detected ? 'talking' : 'silent'

  updateSparkline('wave-breath', s.waveforms?.breathing || [])
  updateSparkline('wave-pulse', s.waveforms?.pressure || [])
}

async function loadCameras() {
  const select = el('camera-select')
  select.replaceChildren()
  try {
    const res = await fetch('/api/cameras')
    const data = await res.json()
    const cams = data.cameras || []
    if (!cams.length) {
      const opt = document.createElement('option')
      opt.value = ''
      opt.textContent = 'No camera detected'
      select.appendChild(opt)
      return
    }
    cams.forEach((cam, i) => {
      const opt = document.createElement('option')
      opt.value = cam.id
      opt.textContent = cam.name || `Camera ${i + 1}`
      select.appendChild(opt)
    })
  } catch {
    const opt = document.createElement('option')
    opt.value = ''
    opt.textContent = 'Camera list unavailable'
    select.appendChild(opt)
  }
}

function connectStream() {
  const es = new EventSource('/api/stream')
  es.addEventListener('state', (ev) => {
    try {
      applyLiveState(JSON.parse(ev.data))
    } catch {
      // Ignore malformed SSE packet
    }
  })
  es.addEventListener('action', (ev) => {
    try {
      const action = JSON.parse(ev.data)
      if (action?.type === 'advance') {
        advanceChapter(1)
        flashBlinkBadge()
      }
    } catch {
      // Ignore malformed action packet
    }
  })
}

async function startOrStopSession() {
  const running = state.live?.status === 'running' || state.live?.status === 'starting'
  if (running) {
    await apiPost('/api/session/stop').catch((e) => showError(e.message))
    return
  }
  if (!state.live?.consentGranted) {
    el('consent-dialog').showModal()
    return
  }
  const cameraId = el('camera-select').value || null
  try {
    const res = await apiPost('/api/session/start', { cameraId })
    if (res.state) applyLiveState(res.state)
  } catch (err) {
    showError(err.message)
  }
}

function showError(msg) {
  const box = el('sdk-error-banner')
  box.hidden = false
  box.textContent = msg
}

function bindEvents() {
  el('btn-prev').addEventListener('click', () => advanceChapter(-1))
  el('btn-next').addEventListener('click', () => advanceChapter(1))

  el('btn-focus-line').addEventListener('click', (ev) => {
    state.focusRuler = !state.focusRuler
    ev.currentTarget.setAttribute('aria-pressed', String(state.focusRuler))
    renderReader()
  })

  el('btn-handsfree').addEventListener('click', async () => {
    const next = !(state.live?.handsFreeEnabled ?? true)
    await apiPost('/api/handsfree', { enabled: next }).catch((e) => showError(e.message))
  })

  el('btn-start-stop').addEventListener('click', startOrStopSession)
  el('btn-consent-open').addEventListener('click', () => el('consent-dialog').showModal())

  el('consent-dialog').addEventListener('close', async () => {
    const dlg = el('consent-dialog')
    if (dlg.returnValue === 'accept') {
      try {
        const res = await apiPost('/api/consent', { granted: true })
        if (res.state) applyLiveState(res.state)
      } catch (err) {
        showError(err.message)
      }
    }
  })

  el('btn-purge').addEventListener('click', async () => {
    try {
      const res = await apiPost('/api/session/purge')
      if (res.state) applyLiveState(res.state)
      el('recap-list').replaceChildren()
      const li = document.createElement('li')
      li.textContent = 'Session purged. Anonymized recap resets with your next session.'
      el('recap-list').appendChild(li)
    } catch (err) {
      showError(err.message)
    }
  })

  el('btn-recap').addEventListener('click', async () => {
    const list = el('recap-list')
    list.replaceChildren()
    const loading = document.createElement('li')
    loading.textContent = 'Generating anonymized recap…'
    list.appendChild(loading)
    try {
      const res = await apiPost('/api/recap')
      list.replaceChildren()
      for (const b of res.bullets || []) {
        const li = document.createElement('li')
        li.textContent = b
        list.appendChild(li)
      }
    } catch (err) {
      list.replaceChildren()
      const li = document.createElement('li')
      li.textContent = err.message
      list.appendChild(li)
    }
  })

  el('btn-load-custom').addEventListener('click', () => {
    const raw = (el('custom-text').value || '').trim().slice(0, 12000)
    if (!raw) return
    const paragraphs = raw.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
    if (!paragraphs.length) return
    state.customChapter = {
      num: '06',
      kicker: '06 · YOUR PASSAGE (LOCAL MEMORY)',
      title: 'Custom Reading Passage',
      subtitle: 'Stays strictly in browser memory and clears on reload.',
      paragraphs,
    }
    state.chapterIdx = CHAPTERS.length
    state.focusedParagraph = 0
    renderReader()
  })

  window.addEventListener('keydown', (ev) => {
    const tag = ev.target?.tagName?.toLowerCase()
    if (tag === 'textarea' || tag === 'input' || tag === 'select') return
    if (ev.key === 'ArrowDown') {
      ev.preventDefault()
      const ch = getActiveList()[state.chapterIdx]
      state.focusedParagraph = Math.min(ch.paragraphs.length - 1, state.focusedParagraph + 1)
      renderReader()
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault()
      state.focusedParagraph = Math.max(0, state.focusedParagraph - 1)
      renderReader()
    } else if (ev.key === 'ArrowRight') {
      advanceChapter(1)
    } else if (ev.key === 'ArrowLeft') {
      advanceChapter(-1)
    } else if (ev.key === ' ') {
      ev.preventDefault()
      advanceChapter(1)
    }
  })
}

async function init() {
  renderReader()
  bindEvents()
  await refreshCsrf()
  await loadCameras()
  connectStream()
}

init()
