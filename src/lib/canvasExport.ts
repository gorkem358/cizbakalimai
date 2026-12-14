import { EMPTY_MIN_INK_PIXELS, EMPTY_PIXEL_RATIO, EXPORT_SIZE } from './constants'

export function exportCanvasToJpegBase64(
  source: HTMLCanvasElement,
  size = EXPORT_SIZE,
  quality = 0.82,
): string {
  const out = document.createElement('canvas')
  out.width = size
  out.height = size
  const ctx = out.getContext('2d')
  if (!ctx) {
    throw new Error('2d context unavailable')
  }

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, size, size)

  const scale = Math.min(size / source.width, size / source.height)
  const w = source.width * scale
  const h = source.height * scale
  const x = (size - w) / 2
  const y = (size - h) / 2
  ctx.drawImage(source, x, y, w, h)

  return out.toDataURL('image/jpeg', quality)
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
      const r = data[i]!
      const g = data[i + 1]!
      const b = data[i + 2]!
      const a = data[i + 3]!
      if (a < 10) continue
      if (r < 248 || g < 248 || b < 248) {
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
