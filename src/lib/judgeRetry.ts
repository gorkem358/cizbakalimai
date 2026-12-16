import {
  evaluateDrawing,
  evaluateGroupDrawings,
  type EvaluateOutcome,
  type GroupJudgeEntry,
  type GroupJudgeResult,
} from './api'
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

async function evaluateEntriesOneByOne(
  prompt: string,
  entries: GroupJudgeEntry[],
  onStatus?: (message: string) => void,
  durationSec = 10,
): Promise<GroupJudgeResult[]> {
  const total = entries.length
  let done = 0

  const settled = await Promise.all(
    entries.map(async (entry) => {
      const outcome = await evaluateDrawingWithRetry(
        {
          prompt,
          imageBase64: entry.imageBase64,
          mode: 'duel',
          durationSec,
        },
        (msg) => onStatus?.(`${msg} (${entry.nickname})`),
      )
      done += 1
      onStatus?.(`Jüri çizimleri tek tek yorumluyor (${done}/${total})…`)

      if (outcome.ok) {
        return { id: entry.id, ...outcome.data }
      }
      return {
        id: entry.id,
        score: 0,
        ai_guess: 'Jüri yetişemedi',
        roast: 'Bağlantı araya girdi; bir sonraki turda yakalarız.',
        is_safe: true,
        evaluation_token: '',
      } satisfies GroupJudgeResult
    }),
  )

  return settled
}

/**
 * Öncelik: tüm çizimleri tek batch’te değerlendir.
 * Timeout / hata → çizim başına retry’lı evaluate (fallback).
 */
export async function evaluateGroupWithFallback(
  prompt: string,
  entries: GroupJudgeEntry[],
  onStatus?: (message: string) => void,
  durationSec = 10,
): Promise<GroupJudgeResult[]> {
  if (entries.length === 0) return []

  if (entries.length === 1) {
    onStatus?.('Jüri çizimi inceliyor…')
    return evaluateEntriesOneByOne(prompt, entries, onStatus, durationSec)
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) {
      onStatus?.(JUDGE_CHASE_LINES[(attempt - 1) % JUDGE_CHASE_LINES.length]!)
      await sleep(600 + attempt * 350)
    } else {
      onStatus?.(`Jüri ${entries.length} çizimi birlikte puanlıyor…`)
    }

    const batch = await evaluateGroupDrawings({ prompt, entries, durationSec })
    if (batch.ok) return batch.results
  }

  onStatus?.('Toplu jüri yetişmedi, çizimleri tek tek bakıyorum…')
  return evaluateEntriesOneByOne(prompt, entries, onStatus, durationSec)
}
