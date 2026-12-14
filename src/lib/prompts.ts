import promptsData from '../data/prompts.json'

/**
 * Kelime havuzu:
 * - Alfabetik eşya isimleri (alfabetik.net.tr)
 * - Google Quick, Draw! + önceki kısa çizilebilir kelimeler
 */
export type Difficulty = keyof typeof promptsData

const BAD_PROMPT_PREFIX =
  /^(Seramik|Cam|Metal|Ahşap|Parlak|Mat|Yeni|Eski|Büyük|Küçük|Uzun|Kısa|Kırmızı|Yeşil|Pembe|Gri|Mavi|Turuncu|Beyaz|Sarı|Mor|Siyah)\b/i

function isDrawablePrompt(text: string): boolean {
  return !BAD_PROMPT_PREFIX.test(text.trim())
}

export function pickRandomPrompt(difficulty?: Difficulty): { text: string; difficulty: Difficulty } {
  const keys = Object.keys(promptsData) as Difficulty[]
  const selected = difficulty ?? keys[Math.floor(Math.random() * keys.length)]!
  const pool = promptsData[selected].filter(isDrawablePrompt)
  const list = pool.length > 0 ? pool : promptsData[selected]
  const text = list[Math.floor(Math.random() * list.length)]!
  return { text, difficulty: selected }
}

export function difficultyLabel(difficulty: Difficulty): string {
  switch (difficulty) {
    case 'easy':
      return 'Kolay'
    case 'medium':
      return 'Orta'
    case 'hard':
      return 'Zor'
  }
}

export function promptStats(): Record<Difficulty, number> & { total: number } {
  const easy = promptsData.easy.length
  const medium = promptsData.medium.length
  const hard = promptsData.hard.length
  return { easy, medium, hard, total: easy + medium + hard }
}
