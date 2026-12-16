import type { Handler } from '@netlify/functions'
import { corsHeaders, json } from './_shared/cors'
import { JudgeUnavailableError, judgeDrawing } from './_shared/gemini'
import { signEvaluationToken } from './_shared/jwt'
import { assertRateLimit, clientIp } from './_shared/rateLimit'

const MAX_IMAGE_CHARS = 150 * 1024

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
    imageBase64?: string
    prompt?: string
    mode?: 'solo' | 'duel'
    opponentImageBase64?: string
    durationSec?: number
  }

  try {
    body = JSON.parse(event.body || '{}') as typeof body
  } catch {
    return json(400, { error: 'Invalid JSON' })
  }

  const prompt = body.prompt?.trim()
  const imageBase64 = body.imageBase64
  const mode = body.mode === 'duel' ? 'duel' : 'solo'

  if (!prompt || !imageBase64) {
    return json(400, { error: 'prompt and imageBase64 required' })
  }

  if (imageBase64.length > MAX_IMAGE_CHARS) {
    return json(413, { error: 'imageBase64 too large (max 150KB)' })
  }

  if (body.opponentImageBase64 && body.opponentImageBase64.length > MAX_IMAGE_CHARS) {
    return json(413, { error: 'opponentImageBase64 too large (max 150KB)' })
  }

  let judgement
  try {
    judgement = await judgeDrawing({
      prompt,
      imageBase64,
      mode,
      opponentImageBase64: body.opponentImageBase64,
      durationSec: body.durationSec,
      timeoutMs: 22_000,
    })
  } catch (err) {
    const unavailable = err instanceof JudgeUnavailableError
    return json(unavailable ? 503 : 500, {
      error: unavailable ? 'judge_unavailable' : 'internal_error',
    })
  }

  let evaluation_token = ''
  try {
    evaluation_token = await signEvaluationToken({
      prompt,
      score: judgement.score,
      ai_guess: judgement.ai_guess,
      roast: judgement.roast,
      is_safe: judgement.is_safe,
    })
  } catch {
    // JWT_SECRET yoksa token boş
  }

  return json(200, {
    score: judgement.score,
    ai_guess: judgement.ai_guess,
    roast: judgement.roast,
    is_safe: judgement.is_safe,
    evaluation_token,
    ...(judgement.winner !== undefined ? { winner: judgement.winner } : {}),
  })
}
