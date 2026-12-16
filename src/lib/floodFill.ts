/** Klasik Paint tarzı flood fill — kapalı alan dolar; boşluk varsa taşar. */

export function hexToRgba(hex: string): [number, number, number, number] {
  const raw = hex.replace('#', '')
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw
  const n = Number.parseInt(full, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255]
}

function colorMatch(
  data: Uint8ClampedArray,
  i: number,
  r: number,
  g: number,
  b: number,
  a: number,
  tolerance: number,
): boolean {
  return (
    Math.abs(data[i]! - r) <= tolerance &&
    Math.abs(data[i + 1]! - g) <= tolerance &&
    Math.abs(data[i + 2]! - b) <= tolerance &&
    Math.abs(data[i + 3]! - a) <= tolerance
  )
}

/**
 * startX/startY: buffer (device) piksel koordinatları.
 * tolerance: anti-alias kenarlar için (Paint benzeri “çatlaklardan taşma” hissi).
 */
export function floodFill(
  imageData: ImageData,
  startX: number,
  startY: number,
  fill: [number, number, number, number],
  tolerance = 28,
): boolean {
  const { width, height, data } = imageData
  const x0 = Math.floor(startX)
  const y0 = Math.floor(startY)
  if (x0 < 0 || y0 < 0 || x0 >= width || y0 >= height) return false

  const start = (y0 * width + x0) * 4
  const tr = data[start]!
  const tg = data[start + 1]!
  const tb = data[start + 2]!
  const ta = data[start + 3]!
  const [fr, fg, fb, fa] = fill

  if (colorMatch(data, start, fr, fg, fb, fa, 0)) return false

  const stack: number[] = [x0, y0]
  const seen = new Uint8Array(width * height)

  while (stack.length > 0) {
    const y = stack.pop()!
    const x = stack.pop()!
    const idx = y * width + x
    if (seen[idx]) continue
    seen[idx] = 1

    const i = idx * 4
    if (!colorMatch(data, i, tr, tg, tb, ta, tolerance)) continue

    data[i] = fr
    data[i + 1] = fg
    data[i + 2] = fb
    data[i + 3] = fa

    if (x > 0) stack.push(x - 1, y)
    if (x + 1 < width) stack.push(x + 1, y)
    if (y > 0) stack.push(x, y - 1)
    if (y + 1 < height) stack.push(x, y + 1)
  }

  return true
}
