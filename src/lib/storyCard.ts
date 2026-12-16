import { STORY_HEIGHT, STORY_WIDTH } from './constants'

export interface StoryCardInput {
  prompt: string
  score: number
  aiGuess: string
  roast: string
  drawingDataUrl: string
}

export class ShareCancelledError extends Error {
  override name = 'ShareCancelledError'
  constructor() {
    super('share cancelled')
  }
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
): number {
  const words = text.split(/\s+/)
  let line = ''
  let lineCount = 0
  let cursorY = y

  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY)
      line = word
      cursorY += lineHeight
      lineCount += 1
      if (lineCount >= maxLines - 1) {
        break
      }
    } else {
      line = test
    }
  }

  if (lineCount < maxLines && line) {
    ctx.fillText(line, x, cursorY)
    cursorY += lineHeight
  }

  return cursorY
}

async function waitForFonts(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready
    } catch {
      /* ignore */
    }
  }
}

export async function buildStoryCardPng(input: StoryCardInput): Promise<Blob> {
  await waitForFonts()
  const canvas = document.createElement('canvas')
  canvas.width = STORY_WIDTH
  canvas.height = STORY_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('2d context unavailable')
  }

  const gradient = ctx.createLinearGradient(0, 0, STORY_WIDTH, STORY_HEIGHT)
  gradient.addColorStop(0, '#FFF3A8')
  gradient.addColorStop(0.45, '#FFD36E')
  gradient.addColorStop(1, '#FF9F6B')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT)

  ctx.strokeStyle = '#1C1208'
  ctx.lineWidth = 16
  ctx.strokeRect(40, 40, STORY_WIDTH - 80, STORY_HEIGHT - 80)

  ctx.fillStyle = '#1C1208'
  ctx.font = '700 78px Fredoka, Nunito, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('ÇizBakalım AI', STORY_WIDTH / 2, 180)

  ctx.font = '600 44px Fredoka, Nunito, sans-serif'
  ctx.fillStyle = '#FF3B5C'
  wrapText(ctx, input.prompt, STORY_WIDTH / 2, 270, STORY_WIDTH - 160, 54, 3)

  const img = new Image()
  img.crossOrigin = 'anonymous'
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('drawing load failed'))
    img.src = input.drawingDataUrl
  })

  const frameX = 120
  const frameY = 420
  const frameW = STORY_WIDTH - 240
  const frameH = 900
  ctx.fillStyle = '#FFFDF5'
  ctx.fillRect(frameX - 20, frameY - 20, frameW + 40, frameH + 40)
  ctx.strokeStyle = '#1C1208'
  ctx.lineWidth = 10
  ctx.strokeRect(frameX - 20, frameY - 20, frameW + 40, frameH + 40)
  ctx.drawImage(img, frameX, frameY, frameW, frameH)

  ctx.fillStyle = '#FF3B5C'
  ctx.beginPath()
  ctx.arc(STORY_WIDTH / 2, 1450, 96, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#1C1208'
  ctx.lineWidth = 8
  ctx.stroke()
  ctx.fillStyle = '#FFFFFF'
  ctx.font = '700 68px Fredoka, Nunito, sans-serif'
  ctx.fillText(String(input.score), STORY_WIDTH / 2, 1468)
  ctx.font = '700 28px Nunito, sans-serif'
  ctx.fillText('/ 100', STORY_WIDTH / 2, 1515)

  ctx.fillStyle = '#1C1208'
  ctx.font = '700 36px Fredoka, Nunito, sans-serif'
  ctx.fillText(`Jüri: ${input.aiGuess}`, STORY_WIDTH / 2, 1610)
  ctx.font = '700 32px Nunito, sans-serif'
  wrapText(ctx, input.roast, STORY_WIDTH / 2, 1685, STORY_WIDTH - 160, 42, 4)

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('png export failed'))
        return
      }
      resolve(blob)
    }, 'image/png')
  })
}

export function downloadBlob(blob: Blob, filename = 'cizbakalim-story.png'): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function buildShareText(input: Pick<StoryCardInput, 'prompt' | 'score' | 'aiGuess'>): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://cizbakalim.ai'
  return `ÇizBakalım AI — "${input.prompt}" için ${input.score}/100\nJüri dedi ki: ${input.aiGuess}\n${origin}`
}

/** Görsel paylaşımda URL yok — yoksa WhatsApp/X link/uygulama gibi davranıyor. */
export function buildShareCaption(input: Pick<StoryCardInput, 'prompt' | 'score' | 'aiGuess'>): string {
  return `ÇizBakalım AI — "${input.prompt}" · ${input.score}/100\nJüri: ${input.aiGuess}`
}

export function buildInviteText(code: string, url: string): string {
  return `ÇizBakalım AI grup odası!\nKod: ${code}\nKatıl: ${url}`
}

/** Yeni sekme spam’i olmadan WhatsApp’ı aç (mobilde uygulamaya düşer). */
export function openWhatsAppShare(text: string): void {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`
  const a = document.createElement('a')
  a.href = url
  a.rel = 'noopener noreferrer'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export function openXShare(text: string): void {
  const url = `https://x.com/intent/post?text=${encodeURIComponent(text)}`
  const a = document.createElement('a')
  a.href = url
  a.rel = 'noopener noreferrer'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export interface GroupRecapEntry {
  nickname: string
  score: number
  imageDataUrl: string
  roast?: string
}

/** Dengeli satırlar: 1 | 1-1 | 2-1 | 2-2 | 3-2 | 3-3 | 4-3 … */
function groupRecapRowSizes(count: number): number[] {
  if (count <= 0) return [0]
  if (count === 1) return [1]
  const top = Math.ceil(count / 2)
  const bottom = Math.floor(count / 2)
  return bottom > 0 ? [top, bottom] : [top]
}

export async function buildGroupRecapPng(
  prompt: string,
  entries: GroupRecapEntry[],
): Promise<Blob> {
  await waitForFonts()
  const sorted = [...entries].sort((a, b) => b.score - a.score)
  const rowSizes = groupRecapRowSizes(sorted.length)
  const cols = Math.max(...rowSizes, 1)
  const rows = rowSizes.length
  const cell = 420
  const pad = 28
  const headerH = 220
  const width = cols * cell + pad * 2
  const height = headerH + rows * (cell + 90) + pad

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2d context unavailable')

  const g = ctx.createLinearGradient(0, 0, width, height)
  g.addColorStop(0, '#FFF3A8')
  g.addColorStop(0.5, '#FFB347')
  g.addColorStop(1, '#7EC8FF')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, width, height)

  ctx.strokeStyle = '#1C1208'
  ctx.lineWidth = 10
  ctx.strokeRect(16, 16, width - 32, height - 32)

  ctx.fillStyle = '#1C1208'
  ctx.font = '700 54px Fredoka, Nunito, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('ÇizBakalım AI · Grup', width / 2, 90)
  ctx.fillStyle = '#FF3B5C'
  ctx.font = '700 36px Fredoka, Nunito, sans-serif'
  ctx.fillText(prompt, width / 2, 150)

  let index = 0
  for (let row = 0; row < rowSizes.length; row += 1) {
    const rowCount = rowSizes[row]!
    const rowOffsetX = pad + ((cols - rowCount) * cell) / 2
    const y = headerH + row * (cell + 90)

    for (let col = 0; col < rowCount; col += 1) {
      const entry = sorted[index]!
      index += 1
      const x = rowOffsetX + col * cell

      const img = new Image()
      img.crossOrigin = 'anonymous'
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = () => reject(new Error('img'))
        img.src = entry.imageDataUrl
      })

      ctx.fillStyle = '#FFFDF5'
      ctx.fillRect(x, y, cell - 16, cell - 16)
      ctx.strokeStyle = '#1C1208'
      ctx.lineWidth = 5
      ctx.strokeRect(x, y, cell - 16, cell - 16)
      ctx.drawImage(img, x + 8, y + 8, cell - 32, cell - 32)

      ctx.fillStyle = '#1C1208'
      ctx.font = '700 26px Fredoka, Nunito, sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText(`${entry.nickname} · ${entry.score}`, x + 4, y + cell + 20)
    }
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error('png failed'))
      else resolve(blob)
    }, 'image/png')
  })
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (typeof err === 'object' &&
      err !== null &&
      'name' in err &&
      (err as { name: string }).name === 'AbortError')
  )
}

/** WhatsApp/iOS text+url ile dosyayı düşürüyor; paylaşımda yalnız JPEG dosya kullan. */
async function toJpegShareFile(blob: Blob): Promise<File> {
  if (blob.type === 'image/jpeg' || blob.type === 'image/jpg') {
    return new File([blob], 'cizbakalim.jpg', { type: 'image/jpeg' })
  }

  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    return new File([blob], 'cizbakalim.png', { type: blob.type || 'image/png' })
  }
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()

  const jpeg = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('jpeg failed'))), 'image/jpeg', 0.92)
  })
  return new File([jpeg], 'cizbakalim.jpg', { type: 'image/jpeg' })
}

/**
 * Sadece görsel dosyası paylaşır — text/title/url YOK.
 * (iOS WhatsApp text+file’da görseli atıp link/metin gönderebiliyor.)
 */
export async function nativeShareStory(blob: Blob): Promise<boolean> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false
  }

  const file = await toJpegShareFile(blob)
  const data: ShareData = { files: [file] }
  if (!navigator.canShare?.(data)) {
    return false
  }

  try {
    await navigator.share(data)
    return true
  } catch (err) {
    if (isAbortError(err)) {
      throw new ShareCancelledError()
    }
    throw err
  }
}

export type ImageShareTarget = 'wa' | 'x' | 'ig' | 'native'

/**
 * WhatsApp / X / IG: yalnızca görsel Web Share.
 * Destek yoksa kartı indirir — wa.me / x intent ile link açılmaz.
 */
export async function shareDrawingImage(
  blob: Blob,
): Promise<'shared' | 'downloaded-fallback' | 'cancelled'> {
  try {
    const shared = await nativeShareStory(blob)
    if (shared) return 'shared'
  } catch (err) {
    if (err instanceof ShareCancelledError) return 'cancelled'
  }

  downloadBlob(blob, 'cizbakalim.jpg')
  return 'downloaded-fallback'
}
