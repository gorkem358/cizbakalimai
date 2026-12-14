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

/** Başarısız olursa birkaç kez dener; her denemede toast metni verir. */
export async function evaluateDrawingWithRetry(
  payload: EvaluateRequest,
  onRetry?: (message: string) => void,
  maxAttempts = 4,
): Promise<EvaluateOutcome> {
  let last: EvaluateOutcome = { ok: false, message: JUDGE_CHASE_LINES[0]! }

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (attempt > 0) {
      onRetry?.(JUDGE_CHASE_LINES[(attempt - 1) % JUDGE_CHASE_LINES.length]!)
      await sleep(700 + attempt * 350)
    }
    last = await evaluateDrawing(payload)
    if (last.ok) return last
  }

  return last
}
