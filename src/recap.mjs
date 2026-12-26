// Optional post-session anonymized ergonomic recap strictly routed via Null AI Gateway.
// Sends ONLY aggregate numeric stats — never video frames, never raw traces, never PII.

const GATEWAY_URL = 'https://null-ai-gateway.admin-null0.workers.dev/v1/chat/completions'

export async function generateComfortRecap(summary, { token = process.env.GATEWAY_TOKEN } = {}) {
  if (!token) {
    return {
      ok: false,
      status: 503,
      error: 'AI recap unavailable: GATEWAY_TOKEN is not configured.',
    }
  }

  const prompt = [
    'You are GazeCadence, a calm non-medical reading-ergonomics coach.',
    'Write exactly 3 concise plain-text bullets (max 16 words each, no markdown bold, no medical advice or diagnoses).',
    `Session duration: ${summary.durationSec}s`,
    `Average Visual Comfort Index (0-100): ${summary.averageComfortIndex ?? 'insufficient stable samples'}`,
    `Comfort tier transitions: ${summary.tierTransitions}`,
    `Final tier: ${summary.finalTierLabel}`,
    `Detected blinks: ${summary.totalBlinks} (double-blink page turns: ${summary.totalDoubleBlinks})`,
  ].join('\n')

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 14_000)
  try {
    const res = await fetch(GATEWAY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'GazeCadence/1.0',
        'x-null-route': 'triage',
        'x-null-fallback': 'true',
      },
      body: JSON.stringify({
        model: 'cloudflare',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 180,
        temperature: 0.3,
      }),
      signal: controller.signal,
    })

    if (!res.ok) {
      return { ok: false, status: 502, error: `AI gateway returned HTTP ${res.status}.` }
    }

    const data = await res.json()
    const content = data?.choices?.[0]?.message?.content?.trim()
    if (!content) {
      return { ok: false, status: 502, error: 'AI gateway returned empty recap.' }
    }

    const bullets = content
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter(Boolean)
      .slice(0, 3)

    return { ok: true, bullets, model: data.model || 'null-ai-gateway' }
  } catch {
    return { ok: false, status: 502, error: 'AI gateway timeout or network error.' }
  } finally {
    clearTimeout(timer)
  }
}
