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
    const score = Math.max(0, Math.min(100, Math.round(Number(raw.score))))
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

function normalizeDurationSec(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n) || n <= 0) return 10
  return Math.max(5, Math.min(120, Math.round(n)))
}

const SCORE_RUBRIC = `PUAN SKALASI (score tek bir tam sayı olmalı — "70-80" gibi aralık YAZMA; örn. 75):
- 0–20: Boş tuval, rastgele karalama veya hedefle sıfır alaka.
- 21–45: Çok zayıf; ne olduğu anlaşılmıyor, sadece ufak bir ipucu var.
- 46–70: Ortalama; kavrama benziyor ama anatomi/orantı/detaylar facia.
- 71–89: İyi; hedef net anlaşılıyor, küçük kusurları var.
- 90–100: Şaheser; hedefi net ve ustaca yansıtıyor.
DENGE: Ne cimri ol ne bonkör. Hak eden çizime 100 verebilirsin. Kötü/alakasız çizimi 30–40’a şişirme — gerçekten zayıfsa 0–25 bandına in. İyi çizimi de haksız yere 50’de bırakma. Puanları 60–85’e yığma; farkları belirginleştir.`

function speedContext(durationSec: number): string {
  return `BAĞLAM: Bu çizimler yaklaşık ${durationSec} saniyelik hızlı çizim turunda yapıldı. Mükemmel detay / sanat eseri bekleme; süreye göre adil ve gerçekçi puanla. Hızlı ama tanımayan çizimi aşırı cezalandırma, ama boş/alakasız çizimi de şişirme.`
}

function toneBlock(): string {
  return `Sen Türkçe konuşan, ağzı bozuk olmayan ama lafı gediğine oturtan, zeki ve iğneleyici bir çizim yarışması jürisisin.

ÜSLUP VE ROAST:
- Ton: Keskin, alaycı, mizahi, oyun havasında. Çizimin en zayıf/komik yanını yakala; "ama yine de güzel", "emek verilmiş" diye tatlıya bağlama.
- Kırmızı çizgi: Kişisel saldırı, küfür ve doğrudan hakaret ("aptal", "gerizekalı", "yeteneksiz", "rezil", "mal", "berbat insan" vb.) YASAK. Oyuncuya değil, çizime laf sok.
- Özgünlük: Yorum spesifik bir detaya dayansın; kopyala-yapıştır kalıp yok.
- Uzunluk: En fazla 2 kısa, vurucu cümle.`
}

export async function judgeDrawing(opts: {
  prompt: string
  imageBase64: string
  mode: 'solo' | 'duel'
  opponentImageBase64?: string
  timeoutMs?: number
  durationSec?: number
}): Promise<VisionJudgement> {
  const model = getModel()
  const primary = stripDataUrl(opts.imageBase64)
  const durationSec = normalizeDurationSec(opts.durationSec)
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = []

  parts.push({
    text: `${toneBlock()}

${speedContext(durationSec)}

Hedef kavram: "${opts.prompt}".
Çizime bak.

Dürüst tahmin (ai_guess): Hedef kavramı bilmiyormuş gibi davran; çizim gerçekten neye benziyorsa onu yaz. Hedefe net benziyorsa hedefi yaz.

${SCORE_RUBRIC}

is_safe: nefret söylemi, +18/çıplaklık, ağır şiddet veya rahatsız edici sembol varsa false; yoksa true.

ÇIKTI: Sadece geçerli tek satır JSON. Markdown kod bloğu veya başka metin YOK.
{"ai_guess":"...","score":0,"roast":"...","is_safe":true}
score: 0-100 arası tek tam sayı (aralık değil).`,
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
  durationSec?: number
}): Promise<GroupEntryJudgement[]> {
  if (opts.entries.length === 0) return []
  if (opts.entries.length === 1) {
    const only = opts.entries[0]!
    const one = await judgeDrawing({
      prompt: opts.prompt,
      imageBase64: only.imageBase64,
      mode: 'duel',
      timeoutMs: opts.timeoutMs,
      durationSec: opts.durationSec,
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
  const durationSec = normalizeDurationSec(opts.durationSec)

  const roster = opts.entries
    .map((e, i) => `${i + 1}) Görsel ${i + 1} -> id="${e.id}" | rumuz="${e.nickname}"`)
    .join('\n')

  parts.push({
    text: `${toneBlock()}

GÖREV: Hedef kavram ve sırayla verilen çizimleri birbirleriyle kıyasla; dürüst tahmin, tek puan ve özel roast yaz.

${speedContext(durationSec)}

HEDEF KAVRAM: "${opts.prompt}"

OYUNCULAR VE GÖRSEL SIRASI (görseller bu sırayla verilmiştir — karıştırma):
${roster}

HAKKANİYET:
1) Puan vermeden önce TÜM görselleri incele ve birbirine göre sırala.
2) ai_guess: Hedefi bilmiyormuş gibi dürüstçe ne gördüğünü yaz; hedefe net benziyorsa hedefi yaz.
3) Puanları birbirine GÖRE ver; herkese aynı bandı verme.
4) Her roast o çizime özel olsun.

${SCORE_RUBRIC}

is_safe: nefret söylemi, +18/çıplaklık, ağır şiddet veya rahatsız edici sembol varsa false; yoksa true.

ÇIKTI: Sadece geçerli JSON objesi. Markdown kod bloğu, açıklama veya giriş/çıkış metni YOK.
{"results":[{"id":"...","ai_guess":"...","score":0,"roast":"...","is_safe":true}]}
Her oyuncu için bir sonuç; id alanları verilen id'lerle birebir aynı olsun.
score: 0-100 arası tek tam sayı (aralık değil).`,
  })

  for (const [i, entry] of opts.entries.entries()) {
    parts.push({ text: `Görsel ${i + 1} — Çizim id=${entry.id} (${entry.nickname}):` })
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
    const score = Math.max(0, Math.min(100, Math.round(Number(row.score))))
    return {
      id: entry.id,
      score: Number.isFinite(score) ? score : 40,
      ai_guess: String(row.ai_guess).slice(0, 120),
      roast: String(row.roast).slice(0, 280),
      is_safe: row.is_safe !== false,
    }
  })
}
