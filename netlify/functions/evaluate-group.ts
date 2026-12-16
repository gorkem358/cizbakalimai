import type { Handler } from '@netlify/functions'
import { corsHeaders, json } from './_shared/cors'
import { JudgeUnavailableError, judgeGroupDrawings } from './_shared/gemini'
import { signEvaluationToken } from './_shared/jwt'
import { assertRateLimit, clientIp } from './_shared/rateLimit'

const MAX_IMAGE_CHARS = 150 * 1024
const MAX_ENTRIES = 10

export const handler: Handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders, body: '' }
  }

  if (event.httpMethod !== 'POST') {
    return json(405, { error: 'Method not allowed' })
  }

  const ip = clientIp(event.headers as Record<string, string | undefined>)
  const limited = await assertRateLimit(ip)
  if (!limited.ok) {
    return {
      ...json(429, { error: 'Too Many Requests' }),
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json',
        'Retry-After': String(limited.retryAfter),
      },
    }
  }

  let body: {
    prompt?: string
    durationSec?: number
    entries?: Array<{ id?: string; nickname?: string; imageBase64?: string }>
  }

  try {
    body = JSON.parse(event.body || '{}') as typeof body
  } catch {
    return json(400, { error: 'Invalid JSON' })
  }

  const prompt = body.prompt?.trim()
  const rawEntries = Array.isArray(body.entries) ? body.entries : []

  if (!prompt || rawEntries.length === 0) {
    return json(400, { error: 'prompt and entries required' })
  }
  if (rawEntries.length > MAX_ENTRIES) {
    return json(400, { error: `max ${MAX_ENTRIES} entries` })
  }

  const entries: Array<{ id: string; nickname: string; imageBase64: string }> = []
  for (const row of rawEntries) {
    const id = String(row.id ?? '').trim()
    const nickname = String(row.nickname ?? '').trim() || 'Oyuncu'
    const imageBase64 = row.imageBase64
    if (!id || !imageBase64) {
      return json(400, { error: 'each entry needs id and imageBase64' })
    }
    if (imageBase64.length > MAX_IMAGE_CHARS) {
      return json(413, { error: 'imageBase64 too large (max 150KB)' })
    }
    entries.push({ id, nickname, imageBase64 })
  }

  let judgements
  try {
    judgements = await judgeGroupDrawings({
      prompt,
      entries,
      durationSec: body.durationSec,
      timeoutMs: Math.min(22_000, 12_000 + entries.length * 1_500),
    })
  } catch (err) {
    const unavailable = err instanceof JudgeUnavailableError
    return json(unavailable ? 503 : 500, {
      error: unavailable ? 'judge_unavailable' : 'internal_error',
    })
  }

  const results = []
  for (const j of judgements) {
    let evaluation_token = ''
    try {
      evaluation_token = await signEvaluationToken({
        prompt,
        score: j.score,
        ai_guess: j.ai_guess,
        roast: j.roast,
        is_safe: j.is_safe,
      })
    } catch {
      // JWT yoksa boş
    }
    results.push({
      id: j.id,
      score: j.score,
      ai_guess: j.ai_guess,
      roast: j.roast,
      is_safe: j.is_safe,
      evaluation_token,
    })
  }

  return json(200, { results })
}
