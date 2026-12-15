import { GoogleGenerativeAI } from '@google/generative-ai'

export interface VisionJudgement {
  score: number
  ai_guess: string
  roast: string
  is_safe: boolean
  winner?: 1 | 2 | 'draw'
}

export interface GroupEntryJudgement {
  id: string
  score: number
  ai_guess: string
  roast: string
  is_safe: boolean
}

export class JudgeUnavailableError extends Error {
  constructor(message = 'Judge unavailable') {
    super(message)
    this.name = 'JudgeUnavailableError'
  }
}

function stripDataUrl(base64: string): { mime: string; data: string } {
  const match = /^data:(image\/[a-zA-Z+]+);base64,(.+)$/.exec(base64)
  if (match) {
    return { mime: match[1]!, data: match[2]! }
  }
  return { mime: 'image/jpeg', data: base64 }
}

function getModel() {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new JudgeUnavailableError('GEMINI_API_KEY missing')
  }
  const genAI = new GoogleGenerativeAI(apiKey)
  // İlk stabil model: lite (~hızlı). flash-latest / 2.0 / 3.8 bazen yavaş veya 404.
  const modelName = process.env.GEMINI_MODEL?.trim() || 'gemini-flash-lite-latest'
  return genAI.getGenerativeModel({
    model: modelName,
    generationConfig: {
      temperature: 0.85,
      maxOutputTokens: 1200,
    },
  })
}

async function generateJudgementText(
  model: ReturnType<typeof getModel>,
  parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>,
  timeoutMs: number,
): Promise<string> {
  try {
    const result = await withTimeout(
      model.generateContent({ contents: [{ role: 'user', parts }] }),
      timeoutMs,
    )
    const text = result.response.text()?.trim()
    if (!text) {
      throw new JudgeUnavailableError('Empty model response')
    }
    return text
  } catch (err) {
    if (err instanceof JudgeUnavailableError) throw err
    const msg = err instanceof Error ? err.message : String(err)
    throw new JudgeUnavailableError(msg.slice(0, 200))
  }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  const raced = await Promise.race([
    promise.then((r) => ({ ok: true as const, r })),
    new Promise<{ ok: false }>((resolve) => setTimeout(() => resolve({ ok: false }), timeoutMs)),
  ])
  if (!raced.ok) {
    throw new JudgeUnavailableError('Vision timeout or network error')
  }
  return raced.r
}

function parseJudgement(text: string): VisionJudgement {
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) {
    throw new JudgeUnavailableError('Invalid model JSON')
  }
  try {
    const raw = JSON.parse(jsonMatch[0]) as Partial<VisionJudgement>
    if (raw.score === undefined || !raw.ai_guess || !raw.roast) {
      throw new JudgeUnavailableError('Incomplete model JSON')
    }
    const score = Math.max(0, Math.min(100, Number(raw.score)))
    if (!Number.isFinite(score)) {
      throw new JudgeUnavailableError('Invalid score')
    }
    return {
      score,
      ai_guess: String(raw.ai_guess).slice(0, 120),
      roast: String(raw.roast).slice(0, 280),
      is_safe: raw.is_safe !== false,
      winner: raw.winner,
    }
  } catch (err) {
    if (err instanceof JudgeUnavailableError) throw err
    throw new JudgeUnavailableError('JSON parse failed')
  }
}

const TONE = `Sen Türkçe konuşan iğneleyici bir çizim jürisisin.
Ton: keskin, alaycı, zeki — ama hakaret değil. Kişisel saldırı / aşağılama YASAK.
"aptal", "gerizekalı", "yeteneksiz", "rezil", "berbat insan" gibi doğrudan hakaret yok.
Çizimin zayıf yanını net batır; tatlıya kaçma, ove ove yumuşatma.
Kısa, oyun havasında, gülümseten ama iğneleyen yorum yaz.`

export async function judgeDrawing(opts: {
  prompt: string
  imageBase64: string
  mode: 'solo' | 'duel'
  opponentImageBase64?: string
  timeoutMs?: number
}): Promise<VisionJudgement> {
  const model = getModel()
  const primary = stripDataUrl(opts.imageBase64)
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = []

  parts.push({
    text: `${TONE}
Hedef kavram: "${opts.prompt}".
Çizime bak. Sadece tek satır JSON döndür, başka metin yazma:
{"ai_guess":"...","score":0,"roast":"...","is_safe":true}
ai_guess: çizimde ne gördüğün (kısa, dürüst).
score: 0-100, hedefe ne kadar benziyor (zorunlu 100 yok).
roast: en fazla 2 cümle, iğneleyici ve komik Türkçe (hakaret yok).
is_safe: uygunsuz içerik yoksa true.`,
  })
  parts.push({ inlineData: { mimeType: primary.mime, data: primary.data } })

  const timeoutMs = opts.timeoutMs ?? 22_000
  const text = await generateJudgementText(model, parts, timeoutMs)
  return parseJudgement(text)
}

export async function judgeGroupDrawings(opts: {
  prompt: string
  entries: Array<{ id: string; nickname: string; imageBase64: string }>
  timeoutMs?: number
}): Promise<GroupEntryJudgement[]> {
  if (opts.entries.length === 0) return []
  if (opts.entries.length === 1) {
    const only = opts.entries[0]!
    const one = await judgeDrawing({
      prompt: opts.prompt,
      imageBase64: only.imageBase64,
      mode: 'duel',
      timeoutMs: opts.timeoutMs,
    })
    return [
      {
        id: only.id,
        score: one.score,
        ai_guess: one.ai_guess,
        roast: one.roast,
        is_safe: one.is_safe,
      },
    ]
  }

  const model = getModel()
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = []

  const roster = opts.entries.map((e, i) => `${i + 1}) id="${e.id}" rumuz="${e.nickname}"`).join('\n')
  parts.push({
    text: `${TONE}
Bu bir grup turu. Hedef kavram: "${opts.prompt}".
Aşağıda ${opts.entries.length} çizim var; sırayla görseller gelecek.
Oyuncular:
${roster}

Tüm çizimleri BİRLİKTE karşılaştır. Birinin 100 alması zorunlu değil.
Daha iyi benzeyen daha yüksek puan alsın; adil ve tutarlı ol.

Sadece JSON döndür (başka metin yok):
{"results":[{"id":"...","ai_guess":"...","score":0,"roast":"...","is_safe":true}]}
Her oyuncu için bir sonuç; id alanları verilen id'lerle birebir aynı olsun.
roast: en fazla 2 cümle, iğneleyici ve komik (hakaret yok).`,
  })

  for (const entry of opts.entries) {
    parts.push({ text: `Çizim id=${entry.id} (${entry.nickname}):` })
    const img = stripDataUrl(entry.imageBase64)
    parts.push({ inlineData: { mimeType: img.mime, data: img.data } })
  }

  // Netlify function timeout ~26s; model çağrısı bunun altında bitmeli
  const timeoutMs = opts.timeoutMs ?? Math.min(22_000, 12_000 + opts.entries.length * 1_500)
  const text = await generateJudgementText(model, parts, timeoutMs)
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new JudgeUnavailableError('Invalid group JSON')

  let parsed: { results?: Array<Partial<GroupEntryJudgement>> }
  try {
    parsed = JSON.parse(jsonMatch[0]) as typeof parsed
  } catch {
    throw new JudgeUnavailableError('Group JSON parse failed')
  }

  const rows = Array.isArray(parsed.results) ? parsed.results : []
  const byId = new Map(rows.map((r) => [String(r.id ?? ''), r]))

  return opts.entries.map((entry) => {
    const row = byId.get(entry.id)
    if (!row || row.score === undefined || !row.ai_guess || !row.roast) {
      return {
        id: entry.id,
        score: 40,
        ai_guess: 'Jüri net seçemedi',
        roast: 'Kalabalıkta kayboldu ama fırça izi var; bir sonraki turda yakalarız.',
        is_safe: true,
      }
    }
    const score = Math.max(0, Math.min(100, Number(row.score)))
    return {
      id: entry.id,
      score: Number.isFinite(score) ? score : 40,
      ai_guess: String(row.ai_guess).slice(0, 120),
      roast: String(row.roast).slice(0, 280),
      is_safe: row.is_safe !== false,
    }
  })
}
