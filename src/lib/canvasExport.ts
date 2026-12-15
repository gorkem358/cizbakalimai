import { EMPTY_MIN_INK_PIXELS, EMPTY_PIXEL_RATIO, EXPORT_SIZE } from './constants'

export type InkBounds = {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

function isInkPixel(r: number, g: number, b: number, a: number): boolean {
  if (a < 10) return false
  return r < 248 || g < 248 || b < 248
}

/** Çizimin (beyaz olmayan piksellerin) sınır kutusu. Boşsa null. */
export function getInkBounds(canvas: HTMLCanvasElement): InkBounds | null {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null

  const { width, height } = canvas
  if (width === 0 || height === 0) return null

  const step = width * height > 1_200_000 ? 2 : 1
  const { data } = ctx.getImageData(0, 0, width, height)

  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4
      if (!isInkPixel(data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!)) continue
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
  }

  if (maxX < 0 || maxY < 0) return null

  // step>1 iken kenarı biraz genişlet
  const expand = step > 1 ? step : 0
  return {
    minX: Math.max(0, minX - expand),
    minY: Math.max(0, minY - expand),
    maxX: Math.min(width - 1, maxX + expand),
    maxY: Math.min(height - 1, maxY + expand),
  }
}

/**
 * Mürekkep kutusuna padding ekleyip kare kırpım alanı üretir.
 * Küçük çizimler büyütülerek export’a gider; fazla beyaz kırpılır.
 */
export function paddedCropRect(
  bounds: InkBounds,
  canvasW: number,
  canvasH: number,
): { sx: number; sy: number; sw: number; sh: number } {
  const bw = bounds.maxX - bounds.minX + 1
  const bh = bounds.maxY - bounds.minY + 1
  const pad = Math.max(16, Math.round(Math.max(bw, bh) * 0.14))

  let sx = bounds.minX - pad
  let sy = bounds.minY - pad
  let sw = bw + pad * 2
  let sh = bh + pad * 2

  // Kare çerçeve: kısa kenarı uzat
  if (sw > sh) {
    const extra = sw - sh
    sy -= Math.floor(extra / 2)
    sh = sw
  } else if (sh > sw) {
    const extra = sh - sw
    sx -= Math.floor(extra / 2)
    sw = sh
  }

  // Tuval dışına taşarsa kaydır
  if (sx < 0) sx = 0
  if (sy < 0) sy = 0
  if (sx + sw > canvasW) sx = Math.max(0, canvasW - sw)
  if (sy + sh > canvasH) sy = Math.max(0, canvasH - sh)
  sw = Math.min(sw, canvasW - sx)
  sh = Math.min(sh, canvasH - sy)

  return { sx, sy, sw, sh }
}

export function exportCanvasToJpegBase64(
  source: HTMLCanvasElement,
  size = EXPORT_SIZE,
  quality = 0.82,
): string {
  return exportCanvasPacket(source, size, quality).imageBase64
}

/** Tek mürekkep taraması + JPEG — teslim anında çift getImageData maliyetini önler. */
export function exportCanvasPacket(
  source: HTMLCanvasElement,
  size = EXPORT_SIZE,
  quality = 0.82,
): { imageBase64: string; isEmpty: boolean } {
  const out = document.createElement('canvas')
  out.width = size
  out.height = size
  const ctx = out.getContext('2d')
  if (!ctx) {
    throw new Error('2d context unavailable')
  }

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, size, size)

  const bounds = getInkBounds(source)
  // bounds yoksa mürekkep yok; ikinci getImageData taramasına gerek yok
  const isEmpty = bounds === null

  if (bounds) {
    const { sx, sy, sw, sh } = paddedCropRect(bounds, source.width, source.height)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, size, size)
  }

  return { imageBase64: out.toDataURL('image/jpeg', quality), isEmpty }
}

export function countInkPixels(canvas: HTMLCanvasElement): { ink: number; total: number; ratio: number } {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return { ink: 0, total: 0, ratio: 0 }

  const { width, height } = canvas
  if (width === 0 || height === 0) return { ink: 0, total: 0, ratio: 0 }

  // DPR buffer büyük olabilir; örnekleyerek hızlandır
  const step = width * height > 1_200_000 ? 2 : 1
  const { data } = ctx.getImageData(0, 0, width, height)
  let ink = 0
  let sampled = 0

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4
      sampled += 1
      if (isInkPixel(data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!)) {
        ink += 1
      }
    }
  }

  const scale = step * step
  return {
    ink: ink * scale,
    total: width * height,
    ratio: sampled === 0 ? 0 : ink / sampled,
  }
}

/** Neredeyse boş tuval — gerçekten bir şey çizilmediyse true. */
export function isEffectivelyEmpty(canvas: HTMLCanvasElement): boolean {
  const { ink, ratio } = countInkPixels(canvas)
  return ink < EMPTY_MIN_INK_PIXELS && ratio < EMPTY_PIXEL_RATIO
}
