import { useCallback, useState } from 'react'
import { DrawingCanvas } from './DrawingCanvas'
import { ResultCardGenerator } from './ResultCardGenerator'
import { JudgeWaiting } from './JudgeWaiting'
import { ServerAway } from './ServerAway'
import { pickRandomPrompt } from '../lib/prompts'
import { getSessionUsedPrompts, rememberSessionPrompt } from '../lib/devicePrefs'
import { exportCanvasPacket } from '../lib/canvasExport'
import { emptyDrawingResult } from '../lib/api'
import { evaluateDrawingWithRetry } from '../lib/judgeRetry'
import type { EvaluateResponse, GamePhase } from '../lib/types'

function nextSoloPrompt(): { text: string } {
  const picked = pickRandomPrompt({ exclude: getSessionUsedPrompts() })
  rememberSessionPrompt(picked.text)
  return picked
}

export function SoloGame() {
  const [seed, setSeed] = useState(0)
  const [picked, setPicked] = useState(() => nextSoloPrompt())
  const [phase, setPhase] = useState<GamePhase>('drawing')
  const [locked, setLocked] = useState(false)
  const [drawingUrl, setDrawingUrl] = useState<string | null>(null)
  const [result, setResult] = useState<EvaluateResponse | null>(null)
  const [awayMsg, setAwayMsg] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [showDrawing, setShowDrawing] = useState(false)

  const reset = () => {
    setPicked(nextSoloPrompt())
    setPhase('drawing')
    setLocked(false)
    setDrawingUrl(null)
    setResult(null)
    setAwayMsg(null)
    setToast(null)
    setShowDrawing(false)
    setSeed((s) => s + 1)
  }

  const onTimeUp = useCallback(
    async (canvas: HTMLCanvasElement) => {
      setLocked(true)
      setPhase('evaluating')
      setAwayMsg(null)
      setToast(null)
      setShowDrawing(false)

      let imageBase64: string
      let isEmpty = false
      try {
        const packet = exportCanvasPacket(canvas)
        imageBase64 = packet.imageBase64
        isEmpty = packet.isEmpty
      } catch {
        setAwayMsg('Çizim paketlenemedi — tekrar dene.')
        setPhase('result')
        return
      }
      setDrawingUrl(imageBase64)

      if (isEmpty) {
        setResult(emptyDrawingResult(picked.text))
        setPhase('result')
        return
      }

      const outcome = await evaluateDrawingWithRetry(
        {
          imageBase64,
          prompt: picked.text,
          mode: 'solo',
          durationSec: 10,
        },
        (msg) => setToast(msg),
      )

      setToast(null)

      if (!outcome.ok) {
        setAwayMsg(outcome.message)
        setPhase('result')
        return
      }

      setResult(outcome.data)
      setPhase('result')
    },
    [picked.text],
  )

  return (
    <section className={`solo ${phase === 'drawing' ? 'solo--stage' : ''}`}>
      {phase === 'drawing' && (
        <DrawingCanvas
          key={seed}
          locked={locked}
          promptText={picked.text}
          onTimeUp={(c) => void onTimeUp(c)}
        />
      )}

      {phase === 'evaluating' && (
        <JudgeWaiting
          title="Jüri yorumluyor"
          toast={toast}
          progressLabel={`Konu: ${picked.text}`}
          drawingDataUrl={drawingUrl}
          showDrawing={showDrawing}
          onToggleDrawing={() => setShowDrawing((v) => !v)}
        />
      )}

      {phase === 'result' && awayMsg && <ServerAway message={awayMsg} onRetry={reset} />}

      {phase === 'result' && result && drawingUrl && !awayMsg && (
        <ResultCardGenerator
          prompt={picked.text}
          drawingDataUrl={drawingUrl}
          result={result}
          onPlayAgain={reset}
        />
      )}
    </section>
  )
}
