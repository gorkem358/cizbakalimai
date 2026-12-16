export type GameMode = 'solo' | 'duel'

export interface EvaluateRequest {
  imageBase64: string
  prompt: string
  mode: GameMode
  opponentImageBase64?: string
  /** Çizim süresi (sn) — jüri puanı buna göre ayarlar */
  durationSec?: number
}

export interface EvaluateResponse {
  score: number
  ai_guess: string
  roast: string
  is_safe: boolean
  evaluation_token: string
  winner?: 1 | 2 | 'draw'
}

export interface PublishGalleryRequest {
  evaluation_token: string
  imageBase64: string
}

export interface PublicDrawing {
  id: string
  prompt_text: string
  ai_guess: string
  ai_roast: string
  score: number
  image_url: string
  laugh_count: number
  created_at: string
}

export type GallerySort = 'disasters' | 'artists' | 'laughs'

export type GamePhase = 'idle' | 'drawing' | 'evaluating' | 'result'
