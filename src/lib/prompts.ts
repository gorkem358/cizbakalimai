import promptsData from '../data/prompts.json'
import { normalizePromptKey } from './devicePrefs'

/** Düz Türkçe nesne/eşya havuzu (≥1000 madde). */
const PROMPTS: string[] = promptsData

export type PickPromptOptions = {
  /** Bu oturumda / odada daha önce çıkan kelimeler */
  exclude?: Iterable<string>
}

export function pickRandomPrompt(options: PickPromptOptions = {}): { text: string } {
  const excluded = new Set(
    [...(options.exclude ?? [])].map(normalizePromptKey).filter((key) => key.length > 0),
  )

  let pool = PROMPTS.filter((text) => !excluded.has(normalizePromptKey(text)))
  if (pool.length === 0) {
    pool = [...PROMPTS]
  }

  const text = pool[Math.floor(Math.random() * pool.length)]!
  return { text }
}

export function promptStats(): { total: number } {
  return { total: PROMPTS.length }
}
