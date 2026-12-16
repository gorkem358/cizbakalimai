import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import {
  BRUSH_SIZES,
  COLORS,
  COLOR_LABELS,
  DRAW_DURATION_MS,
  type BrushColor,
  type BrushSizeKey,
  type DrawTool,
} from '../lib/constants'
import { floodFill, hexToRgba } from '../lib/floodFill'

interface DrawingCanvasProps {
  locked?: boolean
  onFirstStroke?: () => void
  onTimeUp?: (canvas: HTMLCanvasElement) => void
  autoStartTimer?: boolean
  durationMs?: number
  promptText?: string
  difficultyLabel?: string
  hint?: string
}

export function DrawingCanvas({
  locked = false,
  onFirstStroke,
  onTimeUp,
  autoStartTimer = false,
  durationMs = DRAW_DURATION_MS,
  promptText,
  difficultyLabel,
  hint = 'İlk dokunuşta sayaç başlar · 10 sn · geri al yok',
}: DrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const shellRef = useRef<HTMLDivElement>(null)
  const drawingRef = useRef(false)
  const startedRef = useRef(false)
  const dprRef = useRef(1)
  const colorRef = useRef<BrushColor>('black')
  const sizeRef = useRef<BrushSizeKey>('thin')
  const toolRef = useRef<DrawTool>('brush')
  const [color, setColor] = useState<BrushColor>('black')
  const [size, setSize] = useState<BrushSizeKey>('thin')
  const [tool, setTool] = useState<DrawTool>('brush')
  const [remainingMs, setRemainingMs] = useState(durationMs)
  const [timerRunning, setTimerRunning] = useState(autoStartTimer)
  const onTimeUpRef = useRef(onTimeUp)
  const onFirstStrokeRef = useRef(onFirstStroke)

  useEffect(() => {
    onTimeUpRef.current = onTimeUp
    onFirstStrokeRef.current = onFirstStroke
  }, [onTimeUp, onFirstStroke])

  useEffect(() => {
    colorRef.current = color
  }, [color])

  useEffect(() => {
    sizeRef.current = size
  }, [size])

  useEffect(() => {
    toolRef.current = tool
  }, [tool])

  useEffect(() => {
    const canvas = canvasRef.current
    const shell = shellRef.current
    if (!canvas || !shell) return

    const resize = () => {
      const rect = shell.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      dprRef.current = dpr
      const cssW = Math.max(Math.floor(rect.width), 280)
      const cssH = Math.max(Math.floor(rect.height), 280)
      const prev = canvas.toDataURL()
      canvas.width = Math.floor(cssW * dpr)
      canvas.height = Math.floor(cssH * dpr)
      canvas.style.width = `${cssW}px`
      canvas.style.height = `${cssH}px`
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, cssW, cssH)

      const img = new Image()
      img.onload = () => {
        ctx.drawImage(img, 0, 0, cssW, cssH)
      }
      img.src = prev
    }

    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(shell)
    window.addEventListener('resize', resize)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', resize)
    }
  }, [])

  useEffect(() => {
    if (!timerRunning || locked) return

    const endsAt = Date.now() + durationMs
    setRemainingMs(durationMs)
    let fired = false

    const fireTimeUp = () => {
      if (fired) return
      fired = true
      setTimerRunning(false)
      setRemainingMs(0)
      const canvas = canvasRef.current
      if (canvas) {
        onTimeUpRef.current?.(canvas)
      }
    }

    const tick = () => {
      const left = Math.max(endsAt - Date.now(), 0)
      setRemainingMs(left)
      if (left <= 0) fireTimeUp()
    }

    tick()
    const intervalId = window.setInterval(tick, 100)
    const timeoutId = window.setTimeout(fireTimeUp, durationMs + 50)

    return () => {
      window.clearInterval(intervalId)
      window.clearTimeout(timeoutId)
    }
  }, [timerRunning, locked, durationMs])

  const startTimerOnce = () => {
    if (startedRef.current || locked) return
    startedRef.current = true
    setTimerRunning(true)
    onFirstStrokeRef.current?.()
  }

  const pointerPos = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    }
  }

  const applyFloodFill = (cssX: number, cssY: number) => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d', { willReadFrequently: true })
    if (!canvas || !ctx) return

    const dpr = dprRef.current
    const bx = Math.floor(cssX * dpr)
    const by = Math.floor(cssY * dpr)
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const fillColor =
      toolRef.current === 'eraser' || colorRef.current === 'white'
        ? hexToRgba(COLORS.white)
        : hexToRgba(COLORS[colorRef.current])

    // getImageData transform'suz buffer; setTransform'u geçici sıfırla
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const changed = floodFill(imageData, bx, by, fillColor)
    if (changed) {
      ctx.putImageData(imageData, 0, 0)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (locked) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    startTimerOnce()
    const { x, y } = pointerPos(e)

    if (toolRef.current === 'fill') {
      applyFloodFill(x, y)
      return
    }

    drawingRef.current = true
    canvas.setPointerCapture(e.pointerId)
    ctx.beginPath()
    ctx.moveTo(x, y)
    paintDot(ctx, x, y)
  }

  const paintDot = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
    const brush = colorRef.current
    const radius = BRUSH_SIZES[sizeRef.current] / 2
    if (toolRef.current === 'eraser') {
      ctx.fillStyle = '#FFFFFF'
    } else {
      ctx.fillStyle = COLORS[brush]
    }
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || locked || toolRef.current === 'fill') return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const { x, y } = pointerPos(e)
    const brush = colorRef.current
    ctx.lineWidth = BRUSH_SIZES[sizeRef.current]
    if (toolRef.current === 'eraser') {
      ctx.strokeStyle = '#FFFFFF'
    } else {
      ctx.strokeStyle = COLORS[brush]
    }
    ctx.lineTo(x, y)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(x, y)
  }

  const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    drawingRef.current = false
    canvasRef.current?.releasePointerCapture(e.pointerId)
  }

  const clearAll = () => {
    if (locked) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const rect = canvas.getBoundingClientRect()
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, rect.width, rect.height)
  }

  const selectColor = (key: BrushColor) => {
    setColor(key)
    if (tool === 'eraser') setTool('brush')
  }

  const seconds = (remainingMs / 1000).toFixed(1)
  const urgent = remainingMs <= 3000 && timerRunning

  return (
    <div className="draw-panel">
      <div ref={shellRef} className="canvas-shell">
        <div className="canvas-hud" aria-live="polite">
          <div className="canvas-hud__prompt">
            {difficultyLabel && <span className="diff-pill diff-pill--hud">{difficultyLabel}</span>}
            {promptText && (
              <p className="canvas-hud__title">
                Çiz: <em>{promptText}</em>
              </p>
            )}
            {hint && <p className="canvas-hud__hint">{hint}</p>}
          </div>
          <div className={`timer timer--hud ${urgent ? 'timer--urgent' : ''}`}>{seconds}s</div>
        </div>

        <canvas
          ref={canvasRef}
          className={`draw-canvas ${tool === 'fill' ? 'draw-canvas--fill' : ''}`}
          aria-label="Çizim tuvali"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />

        <div className="toolbar toolbar--hud" role="toolbar" aria-label="Çizim araçları">
          <div className="toolbar__swatches" role="group" aria-label="Renkler">
            {(Object.keys(COLORS) as BrushColor[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`swatch ${key === 'white' ? 'swatch--light' : ''} ${color === key && tool !== 'eraser' ? 'is-active' : ''}`}
                style={{ background: COLORS[key] }}
                aria-label={COLOR_LABELS[key]}
                aria-pressed={color === key && tool !== 'eraser'}
                disabled={locked}
                onClick={() => selectColor(key)}
              />
            ))}
          </div>
          <button
            type="button"
            className={`tool ${tool === 'fill' ? 'is-active' : ''}`}
            disabled={locked}
            aria-pressed={tool === 'fill'}
            title="Kapalı alanı doldur"
            onClick={() => setTool('fill')}
          >
            Doldur
          </button>
          <button
            type="button"
            className={`tool ${tool === 'eraser' ? 'is-active' : ''}`}
            disabled={locked}
            aria-pressed={tool === 'eraser'}
            onClick={() => setTool('eraser')}
          >
            Silgi
          </button>
          <button
            type="button"
            className={`tool tool--brush ${tool === 'brush' && size === 'thin' ? 'is-active' : ''}`}
            disabled={locked}
            aria-label="İnce fırça"
            aria-pressed={tool === 'brush' && size === 'thin'}
            title="İnce"
            onClick={() => {
              setTool('brush')
              setSize('thin')
            }}
          >
            <span className="brush-line brush-line--thin" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`tool tool--brush ${tool === 'brush' && size === 'thick' ? 'is-active' : ''}`}
            disabled={locked}
            aria-label="Kalın fırça"
            aria-pressed={tool === 'brush' && size === 'thick'}
            title="Kalın"
            onClick={() => {
              setTool('brush')
              setSize('thick')
            }}
          >
            <span className="brush-line brush-line--thick" aria-hidden="true" />
          </button>
          <button type="button" className="tool tool--danger" disabled={locked} onClick={clearAll}>
            Temizle
          </button>
        </div>
      </div>
    </div>
  )
}
