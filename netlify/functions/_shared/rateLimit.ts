import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'

let minuteLimiter: Ratelimit | null = null
let hourLimiter: Ratelimit | null = null

function getLimiters() {
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  if (!url || !token) {
    return null
  }

  if (!minuteLimiter || !hourLimiter) {
    const redis = new Redis({ url, token })
    // Grup turunda aynı Wi‑Fi’den 10 kişi aynı anda evaluate eder
    minuteLimiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(30, '1 m'),
      prefix: 'cizbakalim:eval:m',
    })
    hourLimiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(200, '1 h'),
      prefix: 'cizbakalim:eval:h',
    })
  }

  return { minuteLimiter, hourLimiter }
}

export async function assertRateLimit(ip: string): Promise<{ ok: true } | { ok: false; retryAfter: number }> {
  const limiters = getLimiters()
  if (!limiters) {
    // Local/dev without Upstash: allow
    return { ok: true }
  }

  try {
    const minute = await limiters.minuteLimiter.limit(ip)
    if (!minute.success) {
      return { ok: false, retryAfter: Math.max(1, Math.ceil((minute.reset - Date.now()) / 1000)) }
    }

    const hour = await limiters.hourLimiter.limit(ip)
    if (!hour.success) {
      return { ok: false, retryAfter: Math.max(1, Math.ceil((hour.reset - Date.now()) / 1000)) }
    }

    return { ok: true }
  } catch {
    // Upstash erişilemezse (yerel ağ/DNS) isteği bloklama
    return { ok: true }
  }
}

export function clientIp(headers: Record<string, string | undefined>): string {
  const forwarded = headers['x-forwarded-for'] ?? headers['X-Forwarded-For']
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || 'unknown'
  }
  return headers['client-ip'] ?? headers['x-nf-client-connection-ip'] ?? 'unknown'
}
