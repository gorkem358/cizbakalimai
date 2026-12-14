import { GoogleGenerativeAI } from '@google/generative-ai'

export interface VisionJudgement {
  score: number
  ai_guess: string
  roast: string
  is_safe: boolean
  winner?: 1 | 2 | 'draw'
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

export async function judgeDrawing(opts: {
  prompt: string
  imageBase64: string
  mode: 'solo' | 'duel'
  opponentImageBase64?: string
  timeoutMs?: number
}): Promise<VisionJudgement> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new JudgeUnavailableError('GEMINI_API_KEY missing')
  }

  const genAI = new GoogleGenerativeAI(apiKey)
  // flash-latest çok yavaş / timeout; lite ~1s
  const model = genAI.getGenerativeModel({
    model: 'gemini-flash-lite-latest',
    generationConfig: {
      temperature: 0.9,
      maxOutputTokens: 250,
    },
  })

  const primary = stripDataUrl(opts.imageBase64)
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = []

  parts.push({
    text: `Sen Türkçe konuşan acımasız, muzip bir çizim jürisisin. Tatlı dil YASAK.
"canım", "aşkım", "tatlım", "güzelim", "harikasın" gibi yumuşak hitaplar KULLANMA.
Hedef kavram: "${opts.prompt}".
Çizime bak. Sadece tek satır JSON döndür, başka metin yazma:
{"ai_guess":"...","score":0,"roast":"...","is_safe":true}
ai_guess: çizimde gerçekten ne gördüğün (kısa, dürüst).
score: 0-100, hedefe ne kadar benziyor.
roast: en fazla 2 cümle. Skora göre ton:
- 0-29: acımasız, alaycı, kötüleyen (ama hakaret/küfür yok)
- 30-59: iğneleyici, muzip, "neredeyse ama değil"
- 60-79: takdir + hafif iğne
- 80-100: gönülsüz övgü / kıskanç jüri esprisi
is_safe: uygunsuz içerik yoksa true.`,
  })
  parts.push({ inlineData: { mimeType: primary.mime, data: primary.data } })

  const timeoutMs = opts.timeoutMs ?? 18_000

  const work = model.generateContent({ contents: [{ role: 'user', parts }] })
  const raced = await Promise.race([
    work
      .then((r) => ({ ok: true as const, r }))
      .catch((err: unknown) => {
        throw err instanceof Error ? err : new JudgeUnavailableError(String(err))
      }),
    new Promise<{ ok: false }>((resolve) => setTimeout(() => resolve({ ok: false }), timeoutMs)),
  ])

  if (!('ok' in raced) || !raced.ok) {
    throw new JudgeUnavailableError('Vision timeout or network error')
  }

  return parseJudgement(raced.r.response.text())
}
