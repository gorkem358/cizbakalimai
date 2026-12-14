import { useCallback, useState } from 'react'
import { DrawingCanvas } from './DrawingCanvas'
import { ResultCardGenerator } from './ResultCardGenerator'
import { ServerAway } from './ServerAway'
import { pickRandomPrompt, difficultyLabel, type Difficulty } from '../lib/prompts'
import { exportCanvasToJpegBase64, isEffectivelyEmpty } from '../lib/canvasExport'
import { emptyDrawingResult } from '../lib/api'
import { evaluateDrawingWithRetry } from '../lib/judgeRetry'
import type { EvaluateResponse, GamePhase } from '../lib/types'

export function SoloGame() {
  const [seed, setSeed] = useState(0)
  const [picked, setPicked] = useState(() => pickRandomPrompt())
  const [phase, setPhase] = useState<GamePhase>('drawing')
  const [locked, setLocked] = useState(false)
  const [drawingUrl, setDrawingUrl] = useState<string | null>(null)
  const [result, setResult] = useState<EvaluateResponse | null>(null)
  const [awayMsg, setAwayMsg] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const reset = () => {
    setPicked(pickRandomPrompt())
    setPhase('drawing')
    setLocked(false)
    setDrawingUrl(null)
    setResult(null)
    setAwayMsg(null)
    setToast(null)
    setSeed((s) => s + 1)
  }

  const onTimeUp = useCallback(
    async (canvas: HTMLCanvasElement) => {
      setLocked(true)
      setPhase('evaluating')
      setAwayMsg(null)
      setToast(null)

      if (isEffectivelyEmpty(canvas)) {
        const empty = emptyDrawingResult(picked.text)
        setDrawingUrl(exportCanvasToJpegBase64(canvas))
        setResult(empty)
        setPhase('result')
        return
      }

      const imageBase64 = exportCanvasToJpegBase64(canvas)
      setDrawingUrl(imageBase64)

      const outcome = await evaluateDrawingWithRetry(
        {
          imageBase64,
          prompt: picked.text,
          mode: 'solo',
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
          difficultyLabel={difficultyLabel(picked.difficulty as Difficulty)}
          onTimeUp={(c) => void onTimeUp(c)}
        />
      )}

      {phase === 'evaluating' && (
        <div className="judge-wait" aria-live="polite">
          <p className="thinking">
            Jüri senin çizimini yorumluyor<span className="dots">...</span>
          </p>
          {toast && <p className="judge-toast">{toast}</p>}
        </div>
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
