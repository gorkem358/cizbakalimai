import { evaluateDrawing, type EvaluateOutcome } from './api'
import type { EvaluateRequest } from './types'

export const JUDGE_CHASE_LINES = [
  'Jüri kahve almaya gitmiş, peşinden gidiyorum…',
  'Yorumu kapıda yakalıyorum, az bekle…',
  'Jüri asansörde kaldı, peşine düştüm…',
  'Jüri “bir saniye” dedi, yine peşinden…',
] as const

function sleep(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms))
}

/**
 * Evaluate zaten async (await fetch). Ek olarak:
 * - hafif rastgele gecikme (grupta aynı anda çakışmayı azaltır)
 * - hata olursa backoff ile yeniden dener
 */
export async function evaluateDrawingWithRetry(
  payload: EvaluateRequest,
  onRetry?: (message: string) => void,
  maxAttempts = 4,
): Promise<EvaluateOutcome> {
  // Eşzamanlı grup bitişlerini yay
  await sleep(150 + Math.floor(Math.random() * 900))

  let last: EvaluateOutcome = { ok: false, message: JUDGE_CHASE_LINES[0]! }

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (attempt > 0) {
      onRetry?.(JUDGE_CHASE_LINES[(attempt - 1) % JUDGE_CHASE_LINES.length]!)
      const base = last.reason === 'rate_limit' ? 1600 : 700
      await sleep(base + attempt * 500 + Math.floor(Math.random() * 400))
    }
    last = await evaluateDrawing(payload)
    if (last.ok) return last
    // 404 gibi kalıcı hatalarda boşuna deneme
    if (last.reason === 'server' && last.message.includes('5173')) return last
  }

  return last
}
