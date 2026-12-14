import promptsData from '../data/prompts.json'

export type Difficulty = keyof typeof promptsData

export function pickRandomPrompt(difficulty?: Difficulty): { text: string; difficulty: Difficulty } {
  const keys = Object.keys(promptsData) as Difficulty[]
  const selected = difficulty ?? keys[Math.floor(Math.random() * keys.length)]!
  const pool = promptsData[selected]
  const text = pool[Math.floor(Math.random() * pool.length)]!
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
