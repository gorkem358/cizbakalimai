import type { Handler } from '@netlify/functions'
import { createClient } from '@supabase/supabase-js'
import { corsHeaders, json } from './_shared/cors'
import { verifyEvaluationToken } from './_shared/jwt'

const MAX_IMAGE_CHARS = 150 * 1024

function stripDataUrl(base64: string): { mime: string; data: string; ext: string } {
  const match = /^data:(image\/[a-zA-Z+]+);base64,(.+)$/.exec(base64)
  if (match) {
    const mime = match[1]!
    const ext = mime.includes('png') ? 'png' : 'jpg'
    return { mime, data: match[2]!, ext }
  }
  return { mime: 'image/jpeg', data: base64, ext: 'jpg' }
}

export const handler: Handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders, body: '' }
  }

  if (event.httpMethod !== 'POST') {
    return json(405, { error: 'Method not allowed' })
  }

  const url = process.env.SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) {
    return json(503, { error: 'Supabase sunucu yapılandırması eksik' })
  }

  let body: { evaluation_token?: string; imageBase64?: string }
  try {
    body = JSON.parse(event.body || '{}') as typeof body
  } catch {
    return json(400, { error: 'Invalid JSON' })
  }

  if (!body.evaluation_token || !body.imageBase64) {
    return json(400, { error: 'evaluation_token and imageBase64 required' })
  }

  if (body.imageBase64.length > MAX_IMAGE_CHARS) {
    return json(413, { error: 'imageBase64 too large (max 150KB)' })
  }

  let claims
  try {
    claims = await verifyEvaluationToken(body.evaluation_token)
  } catch {
    return json(401, { error: 'Geçersiz veya süresi dolmuş token' })
  }

  if (!claims.is_safe) {
    return json(403, { error: 'Çizim moderasyondan geçmedi' })
  }

  if (!Number.isFinite(claims.score) || claims.score < 0 || claims.score > 100) {
    return json(400, { error: 'Geçersiz skor' })
  }

  const supabase = createClient(url, serviceKey)
  const file = stripDataUrl(body.imageBase64)
  const path = `${crypto.randomUUID()}.${file.ext}`
  const bytes = Buffer.from(file.data, 'base64')

  const { error: uploadError } = await supabase.storage.from('drawings').upload(path, bytes, {
    contentType: file.mime,
    upsert: false,
  })

  if (uploadError) {
    return json(500, { error: `Storage: ${uploadError.message}` })
  }

  const { data: publicUrl } = supabase.storage.from('drawings').getPublicUrl(path)

  const { data, error: insertError } = await supabase
    .from('public_drawings')
    .insert({
      prompt_text: claims.prompt,
      ai_guess: claims.ai_guess,
      ai_roast: claims.roast,
      score: claims.score,
      image_url: publicUrl.publicUrl,
    })
    .select('id')
    .single()

  if (insertError) {
    return json(500, { error: `DB: ${insertError.message}` })
  }

  return json(200, { id: data.id })
}
