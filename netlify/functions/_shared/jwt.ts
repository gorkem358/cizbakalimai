import { SignJWT, jwtVerify } from 'jose'

export interface EvaluationClaims {
  prompt: string
  score: number
  ai_guess: string
  roast: string
  is_safe: boolean
}

function secretKey() {
  // .env'de tırnaklı değerler (JWT_SECRET="...") imzayı bozmasın
  const secret = process.env.JWT_SECRET?.trim().replace(/^["']|["']$/g, '')
  if (!secret) {
    throw new Error('JWT_SECRET missing')
  }
  return new TextEncoder().encode(secret)
}

export async function signEvaluationToken(claims: EvaluationClaims): Promise<string> {
  return new SignJWT({ ...claims })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('15m')
    .sign(secretKey())
}

export async function verifyEvaluationToken(token: string): Promise<EvaluationClaims> {
  const { payload } = await jwtVerify(token, secretKey())
  return {
    prompt: String(payload.prompt ?? ''),
    score: Number(payload.score),
    ai_guess: String(payload.ai_guess ?? ''),
    roast: String(payload.roast ?? ''),
    is_safe: Boolean(payload.is_safe),
  }
}
