import type { EvaluateRequest, EvaluateResponse, PublishGalleryRequest } from './types'
import { GROUP_VISION_TIMEOUT_MS, SERVER_AWAY_LINES, VISION_TIMEOUT_MS } from './constants'

export type EvaluateOutcome =
  | { ok: true; data: EvaluateResponse }
  | { ok: false; message: string; reason?: 'rate_limit' | 'timeout' | 'network' | 'server' }

function pickServerAwayLine(): string {
  return SERVER_AWAY_LINES[Math.floor(Math.random() * SERVER_AWAY_LINES.length)]!
}

export function emptyDrawingResult(prompt: string): EvaluateResponse {
  return {
    score: 0,
    ai_guess: 'Boş bir tuval... veya görünmez mürekkep',
    roast: `"${prompt}" çizilecekti ama fırça tatildeymiş. Sıfır puan, sonsuz potansiyel.`,
    is_safe: true,
    evaluation_token: '',
  }
}

export async function evaluateDrawing(payload: EvaluateRequest): Promise<EvaluateOutcome> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), VISION_TIMEOUT_MS + 1500)

  try {
    const res = await fetch('/api/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })

    if (res.status === 429) {
      return {
        ok: false,
        message: 'Jüri çok yoğun — biraz yavaşla, sonra tekrar dene.',
        reason: 'rate_limit',
      }
    }

    if (res.status === 404) {
      return {
        ok: false,
        message:
          'API bulunamadı. Muhtemelen :5173 açık — http://localhost:8888 kullan (npm run dev:netlify).',
        reason: 'server',
      }
    }

    if (!res.ok) {
      return { ok: false, message: pickServerAwayLine(), reason: 'server' }
    }

    const data = (await res.json()) as EvaluateResponse
    if (typeof data.score !== 'number' || !data.ai_guess) {
      return { ok: false, message: pickServerAwayLine(), reason: 'server' }
    }

    return { ok: true, data }
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === 'AbortError'
    return {
      ok: false,
      message: pickServerAwayLine(),
      reason: timedOut ? 'timeout' : 'network',
    }
  } finally {
    window.clearTimeout(timer)
  }
}

export type GroupJudgeEntry = {
  id: string
  nickname: string
  imageBase64: string
}

export type GroupJudgeResult = EvaluateResponse & { id: string }

export async function evaluateGroupDrawings(payload: {
  prompt: string
  entries: GroupJudgeEntry[]
  durationSec?: number
}): Promise<{ ok: true; results: GroupJudgeResult[] } | { ok: false; message: string }> {
  const controller = new AbortController()
  // Netlify evaluate-group ~26s; client abort biraz önce → tek tek fallback
  const timer = window.setTimeout(() => controller.abort(), GROUP_VISION_TIMEOUT_MS)

  try {
    const res = await fetch('/api/evaluate-group', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })

    if (res.status === 429) {
      return { ok: false, message: 'Jüri çok yoğun — biraz sonra tekrar deneriz.' }
    }
    if (!res.ok) {
      return { ok: false, message: pickServerAwayLine() }
    }

    const data = (await res.json()) as { results?: GroupJudgeResult[] }
    if (!Array.isArray(data.results) || data.results.length === 0) {
      return { ok: false, message: pickServerAwayLine() }
    }
    return { ok: true, results: data.results }
  } catch {
    return { ok: false, message: pickServerAwayLine() }
  } finally {
    window.clearTimeout(timer)
  }
}

export async function publishToGallery(
  payload: PublishGalleryRequest,
): Promise<{ id: string } | { error: string }> {
  try {
    const res = await fetch('/api/publish-gallery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    const data = (await res.json()) as { id?: string; error?: string }
    if (!res.ok) {
      return { error: data.error ?? pickServerAwayLine() }
    }
    return { id: data.id! }
  } catch {
    return { error: pickServerAwayLine() }
  }
}
