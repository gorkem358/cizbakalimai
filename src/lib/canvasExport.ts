import { EMPTY_MIN_INK_PIXELS, EMPTY_PIXEL_RATIO, EXPORT_SIZE } from './constants'

export type InkBounds = {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

type Rgb = { r: number; g: number; b: number }

const BG_TOLERANCE = 32

function nearColor(r: number, g: number, b: number, bg: Rgb, tol: number): boolean {
  return Math.abs(r - bg.r) <= tol && Math.abs(g - bg.g) <= tol && Math.abs(b - bg.b) <= tol
}

function pixelRgb(data: Uint8ClampedArray, idx: number): Rgb {
  const i = idx * 4
  return { r: data[i]!, g: data[i + 1]!, b: data[i + 2]! }
}

/**
 * Kenara değen tüm bölgeler zemin sayılır (beyaz + doldurulmuş renkli alan).
 * Ortadaki kapalı dolu şekil kenara değmiyorsa içerik kalır.
 */
function markEdgeConnectedBackground(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  tol: number,
): Uint8Array {
  const mask = new Uint8Array(width * height)
  const stack: number[] = []

  const floodFrom = (sx: number, sy: number) => {
    const startIdx = sy * width + sx
    if (mask[startIdx]) return
    const startI = startIdx * 4
    if (data[startI + 3]! < 10) return
    const target = pixelRgb(data, startIdx)

    stack.push(sx, sy)
    while (stack.length > 0) {
      const y = stack.pop()!
      const x = stack.pop()!
      if (x < 0 || y < 0 || x >= width || y >= height) continue
      const idx = y * width + x
      if (mask[idx]) continue
      const i = idx * 4
      if (data[i + 3]! < 10) continue
      if (!nearColor(data[i]!, data[i + 1]!, data[i + 2]!, target, tol)) continue

      mask[idx] = 1
      stack.push(x - 1, y)
      stack.push(x + 1, y)
      stack.push(x, y - 1)
      stack.push(x, y + 1)
    }
  }

  for (let x = 0; x < width; x += 1) {
    floodFrom(x, 0)
    floodFrom(x, height - 1)
  }
  for (let y = 0; y < height; y += 1) {
    floodFrom(0, y)
    floodFrom(width - 1, y)
  }

  return mask
}

/** Çizim içeriğinin sınır kutusu. Kenara bağlı zemin (beyaz/renkli) hariç. Boşsa null. */
export function getInkBounds(canvas: HTMLCanvasElement): InkBounds | null {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null

  const { width, height } = canvas
  if (width === 0 || height === 0) return null

  const { data } = ctx.getImageData(0, 0, width, height)
  const bgMask = markEdgeConnectedBackground(data, width, height, BG_TOLERANCE)

  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  let content = 0

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = y * width + x
      if (bgMask[idx]) continue
      const i = idx * 4
      if (data[i + 3]! < 10) continue
      content += 1
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
  }

  if (maxX < 0 || maxY < 0 || content < EMPTY_MIN_INK_PIXELS) return null

  // Neredeyse tüm tuval içerikse (kenara değmeyen dev dolgu) kırpmayı abartma
  if (content / (width * height) > 0.92) {
    return { minX: 0, minY: 0, maxX: width - 1, maxY: height - 1 }
  }

  return { minX, minY, maxX, maxY }
}

/**
 * Mürekkep kutusuna padding ekleyip kare kırpım alanı üretir.
 * Küçük çizimler büyütülerek export’a gider; fazla zemin kırpılır.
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

/** Tek tarama + JPEG — kenara bağlı zemini (beyaz veya renkli doldurma) kırpar. */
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

  const { data } = ctx.getImageData(0, 0, width, height)
  const bgMask = markEdgeConnectedBackground(data, width, height, BG_TOLERANCE)
  let ink = 0

  for (let idx = 0; idx < width * height; idx += 1) {
    if (bgMask[idx]) continue
    if (data[idx * 4 + 3]! < 10) continue
    ink += 1
  }

  const total = width * height
  return {
    ink,
    total,
    ratio: total === 0 ? 0 : ink / total,
  }
}

/** Neredeyse boş tuval — gerçekten bir şey çizilmediyse true. */
export function isEffectivelyEmpty(canvas: HTMLCanvasElement): boolean {
  const { ink, ratio } = countInkPixels(canvas)
  return ink < EMPTY_MIN_INK_PIXELS && ratio < EMPTY_PIXEL_RATIO
}
