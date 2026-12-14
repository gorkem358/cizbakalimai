import { useEffect, useRef, useState } from 'react'
import type { EvaluateResponse } from '../lib/types'
import {
  ShareCancelledError,
  buildShareText,
  buildStoryCardPng,
  downloadBlob,
  nativeShareStory,
} from '../lib/storyCard'
import { publishToGallery } from '../lib/api'

interface ResultCardGeneratorProps {
  prompt: string
  drawingDataUrl: string
  result: EvaluateResponse
  onPlayAgain: () => void
}

type RevealStep = 'thinking' | 'guess' | 'score' | 'roast' | 'done'

function galleryTokenHint(result: EvaluateResponse): string {
  const onViteOnly = window.location.port === '5173'
  if (onViteOnly) {
    return 'Galeri jetonu yok: şu an Vite (5173) çalışıyor, API yok. `npm run dev:netlify` ile 8888’de aç.'
  }
  if (result.score === 0 && result.ai_guess.toLowerCase().includes('boş')) {
    return 'Boş çizimde galeri jetonu üretilmez — bir şeyler çizip tekrar dene.'
  }
  return 'Galeri jetonu gelmedi. netlify dev + .env içinde JWT_SECRET olduğundan emin ol (tırnaksız), sonra hard refresh.'
}

export function ResultCardGenerator({
  prompt,
  drawingDataUrl,
  result,
  onPlayAgain,
}: ResultCardGeneratorProps) {
  const [step, setStep] = useState<RevealStep>('thinking')
  const [displayScore, setDisplayScore] = useState(0)
  const [typedRoast, setTypedRoast] = useState('')
  const [shareBusy, setShareBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [storyUrl, setStoryUrl] = useState<string | null>(null)
  const [storyBlob, setStoryBlob] = useState<Blob | null>(null)
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const scoreDoneRef = useRef(false)
  const roastDoneRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    const roastAt = 1800 + Math.min(700 + result.score * 10, 1400)
    const timers = [
      window.setTimeout(() => {
        if (!cancelled) setStep('guess')
      }, 900),
      window.setTimeout(() => {
        if (!cancelled) setStep('score')
      }, 1800),
      window.setTimeout(() => {
        if (!cancelled) setStep('roast')
      }, roastAt),
    ]

    return () => {
      cancelled = true
      timers.forEach((t) => window.clearTimeout(t))
    }
  }, [result.score])

  useEffect(() => {
    if (step !== 'score') return
    if (scoreDoneRef.current) {
      setDisplayScore(result.score)
      return
    }

    let frame = 0
    let cancelled = false
    const start = performance.now()
    const duration = Math.min(800 + result.score * 10, 1400)

    const tick = (now: number) => {
      if (cancelled) return
      const t = Math.min((now - start) / duration, 1)
      const eased = 1 - (1 - t) ** 3
      setDisplayScore(Math.round(result.score * eased))
      if (t < 1) {
        frame = requestAnimationFrame(tick)
      } else {
        scoreDoneRef.current = true
        setDisplayScore(result.score)
      }
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
    }
  }, [step, result.score])

  useEffect(() => {
    if (step !== 'roast') return
    if (roastDoneRef.current) {
      setTypedRoast(result.roast)
      setStep('done')
      return
    }

    let i = 0
    let cancelled = false
    setTypedRoast('')
    const id = window.setInterval(() => {
      if (cancelled) return
      i += 1
      setTypedRoast(result.roast.slice(0, i))
      if (i >= result.roast.length) {
        window.clearInterval(id)
        roastDoneRef.current = true
        setStep('done')
      }
    }, 16)

    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [step, result.roast])

  useEffect(() => {
    let objectUrl: string | null = null
    let cancelled = false

    void (async () => {
      try {
        const blob = await buildStoryCardPng({
          prompt,
          score: result.score,
          aiGuess: result.ai_guess,
          roast: result.roast,
          drawingDataUrl,
        })
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setStoryBlob(blob)
        setStoryUrl(objectUrl)
      } catch {
        if (!cancelled) setStatusMsg('Story kartı oluşturulamadı.')
      }
    })()

    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [prompt, result.score, result.ai_guess, result.roast, drawingDataUrl])

  const ensureBlob = async (): Promise<Blob> => {
    if (storyBlob) return storyBlob
    const blob = await buildStoryCardPng({
      prompt,
      score: result.score,
      aiGuess: result.ai_guess,
      roast: result.roast,
      drawingDataUrl,
    })
    setStoryBlob(blob)
    return blob
  }

  const shareText = buildShareText({
    prompt,
    score: result.score,
    aiGuess: result.ai_guess,
  })

  const withBusy = async (fn: () => Promise<void>) => {
    setShareBusy(true)
    setStatusMsg(null)
    try {
      await fn()
    } catch (err) {
      if (err instanceof ShareCancelledError) {
        setStatusMsg(null)
        return
      }
      setStatusMsg('Paylaşım tamamlanamadı, tekrar dene.')
    } finally {
      setShareBusy(false)
    }
  }

  const handleDownload = () =>
    withBusy(async () => {
      downloadBlob(await ensureBlob())
      setStatusMsg('Story kartı indirildi. Instagram Story’ye ekleyebilirsin.')
    })

  const handleInstagram = () =>
    withBusy(async () => {
      const blob = await ensureBlob()
      try {
        const shared = await nativeShareStory(blob, shareText)
        if (shared) {
          setStatusMsg('Paylaş menüsünden Instagram’ı seç.')
          return
        }
        setStatusMsg('Paylaş menüsü yok. “Kartı İndir” ile kaydedip Story’ye ekle.')
      } catch (err) {
        if (err instanceof ShareCancelledError) return
        throw err
      }
    })

  const shareCardToApp = (app: 'wa' | 'x' | 'native') =>
    withBusy(async () => {
      const blob = await ensureBlob()
      try {
        const shared = await nativeShareStory(blob, shareText)
        if (shared) {
          setStatusMsg(
            app === 'wa'
              ? 'Paylaş menüsünden WhatsApp’ı seç — çizim kartı gidecek.'
              : app === 'x'
                ? 'Paylaş menüsünden X’i seç — çizim kartı gidecek.'
                : null,
          )
          return
        }
        setStatusMsg('Paylaş menüsü yok. Çizim kartı için “Kartı İndir”e bas.')
      } catch (err) {
        if (err instanceof ShareCancelledError) return
        throw err
      }
    })

  const handleWhatsApp = () => void shareCardToApp('wa')
  const handleX = () => void shareCardToApp('x')
  const handleNativeShare = () => void shareCardToApp('native')

  const handlePublish = async () => {
    if (!result.evaluation_token) {
      setStatusMsg(galleryTokenHint(result))
      return
    }
    if (!result.is_safe) {
      setStatusMsg('Jüri bu çizimi galeri için uygun bulmadı.')
      return
    }
    setStatusMsg('Gönderiliyor…')
    const res = await publishToGallery({
      evaluation_token: result.evaluation_token,
      imageBase64: drawingDataUrl,
    })
    if ('error' in res) {
      setStatusMsg(res.error)
      return
    }
    setStatusMsg('Galeriye düştü. Felaketler arasına hoş geldin.')
  }

  return (
    <section className="result-panel">
      {step === 'thinking' && (
        <p className="thinking" aria-live="polite">
          Jüri senin çizimini yorumluyor<span className="dots">...</span>
        </p>
      )}

      {step !== 'thinking' && (
        <div className="result-layout">
          <div className="result-main">
            <p className="guess-line">
              Jüri bunu şuna benzetti: <strong>{result.ai_guess}</strong>
            </p>

            {(step === 'score' || step === 'roast' || step === 'done') && (
              <p className="score-line">
                <span className="score-num">{displayScore}</span>
                <span className="score-den"> / 100</span>
              </p>
            )}

            {(step === 'roast' || step === 'done') && (
              <p className="roast-line" aria-live="polite">
                {typedRoast}
                {step === 'roast' && <span className="caret" />}
              </p>
            )}

            <div className="result-preview">
              <img src={drawingDataUrl} alt="Çizimin" />
            </div>

            {step === 'done' && (
              <div className="result-actions result-actions--main">
                <button type="button" className="btn btn--ghost" onClick={() => void handlePublish()}>
                  Bu rezaleti galeriye gönder
                </button>
                <button type="button" className="btn btn--accent" onClick={onPlayAgain}>
                  Tekrar Çiz
                </button>
                {statusMsg && <p className="status-msg">{statusMsg}</p>}
              </div>
            )}
          </div>

          {step === 'done' && (
            <aside className="result-share">
              {storyUrl && (
                <div className="story-card-preview">
                  <p className="story-card-label">Paylaşım kartı</p>
                  <div className="story-card-scroll">
                    <img src={storyUrl} alt="Paylaşım kartı önizleme" />
                  </div>
                </div>
              )}

              <div className="share-grid" role="group" aria-label="Sosyal paylaşım">
                <button type="button" className="btn btn--ig" disabled={shareBusy} onClick={() => void handleInstagram()}>
                  Instagram
                </button>
                <button type="button" className="btn btn--wa" disabled={shareBusy} onClick={handleWhatsApp}>
                  WhatsApp
                </button>
                <button type="button" className="btn btn--x" disabled={shareBusy} onClick={handleX}>
                  X
                </button>
                <button type="button" className="btn btn--sky" disabled={shareBusy} onClick={() => void handleDownload()}>
                  Kartı İndir
                </button>
                {canNativeShare && (
                  <button
                    type="button"
                    className="btn btn--ghost share-grid__full"
                    disabled={shareBusy}
                    onClick={() => void handleNativeShare()}
                  >
                    Cihaz Paylaşımı
                  </button>
                )}
              </div>
            </aside>
          )}
        </div>
      )}
    </section>
  )
}
