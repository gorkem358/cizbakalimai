export const DRAW_DURATION_MS = 10_000
/** Grup odası çizim süreleri (ms) */
export const DRAW_DURATION_OPTIONS_MS = [10_000, 15_000, 20_000, 30_000, 60_000] as const
export type DrawDurationMs = (typeof DRAW_DURATION_OPTIONS_MS)[number]
export const EXPORT_SIZE = 512
export const STORY_WIDTH = 1080
export const STORY_HEIGHT = 1920
/** Büyük tuvalde ince çizgi oranı çok küçük kalır; oran + mutlak piksel birlikte kullanılır. */
export const EMPTY_PIXEL_RATIO = 0.00015
export const EMPTY_MIN_INK_PIXELS = 40
export const MAX_IMAGE_BASE64_BYTES = 150 * 1024
export const VISION_TIMEOUT_MS = 20_000
/** Grup batch istemci abort — Netlify function timeout (26s) ile hizalı */
export const GROUP_VISION_TIMEOUT_MS = 24_000
/** Çizim süresi + bu kadar sonra host eksik teslimlerle jüriye geçer */
export const SUBMIT_GRACE_MS = 12_000
export const DUEL_CODE_LENGTH = 6
/** Supabase Presence 10 kişi rahat; asıl baskı eşzamanlı Gemini çağrıları + rate limit */
export const MAX_ROOM_PLAYERS = 10

export const COLORS = {
  black: '#1A1A1A',
  gray: '#8A8A8A',
  white: '#FFFFFF',
  brown: '#8B5A2B',
  red: '#E63946',
  blue: '#2D6CDF',
  yellow: '#F5C518',
  green: '#2A9D8F',
  orange: '#FF7A00',
  purple: '#7B2CBF',
  pink: '#FF5FA2',
} as const

export type BrushColor = keyof typeof COLORS
export type DrawTool = 'brush' | 'fill' | 'eraser'

export const ROUND_WIN_LINES = [
  'Kazandı!!',
  'Sapladııı!',
  'Döktürdüüü!',
  'Fırçayı yaktı!',
  'Bu eli ezdi!',
] as const

export const COLOR_LABELS: Record<BrushColor, string> = {
  black: 'Siyah',
  gray: 'Gri',
  white: 'Beyaz',
  brown: 'Kahverengi',
  red: 'Kırmızı',
  blue: 'Mavi',
  yellow: 'Sarı',
  green: 'Yeşil',
  orange: 'Turuncu',
  purple: 'Mor',
  pink: 'Pembe',
}

export const BRUSH_SIZES = {
  thin: 3,
  thick: 12,
} as const

export type BrushSizeKey = keyof typeof BRUSH_SIZES

/** Galeri: bu puan ve üstü Ressamlar, altı Felaketler */
export const GALLERY_ARTIST_MIN_SCORE = 60
export const GALLERY_DISASTER_MAX_SCORE = 45

export const SERVER_AWAY_LINES = [
  'Sunucu öğle yemeğine çıkmış, birazdan burada olur.',
  'Jüri kahve kuyruğunda. Biraz sonra döner, söz.',
  'Bağlantı tatildeymiş. Sen çizimine bak, o da döner.',
  'Sunucu “bir saniye” deyip kayboldu. Az sabır.',
] as const
