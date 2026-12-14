import type { EvaluateRequest, EvaluateResponse, PublishGalleryRequest } from './types'
import { SERVER_AWAY_LINES, VISION_TIMEOUT_MS } from './constants'

export type EvaluateOutcome =
  | { ok: true; data: EvaluateResponse }
  | { ok: false; message: string }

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
      }
    }

    if (res.status === 404) {
      return {
        ok: false,
        message:
          'API bulunamadı. Muhtemelen :5173 açık — http://localhost:8888 kullan (npm run dev:netlify).',
      }
    }

    if (!res.ok) {
      return { ok: false, message: pickServerAwayLine() }
    }

    const data = (await res.json()) as EvaluateResponse
    if (typeof data.score !== 'number' || !data.ai_guess) {
      return { ok: false, message: pickServerAwayLine() }
    }

    return { ok: true, data }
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
