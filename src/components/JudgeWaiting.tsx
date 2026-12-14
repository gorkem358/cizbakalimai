interface JudgeWaitingProps {
  title?: string
  toast?: string | null
  progressLabel?: string | null
  drawingDataUrl?: string | null
  showDrawing: boolean
  onToggleDrawing: () => void
}

export function JudgeWaiting({
  title = 'Jüri yorumluyor',
  toast,
  progressLabel,
  drawingDataUrl,
  showDrawing,
  onToggleDrawing,
}: JudgeWaitingProps) {
  return (
    <div className="judge-wait-panel" aria-live="polite">
      <p className="thinking">
        {title}
        <span className="dots">...</span>
      </p>
      {progressLabel && <p className="judge-progress">{progressLabel}</p>}
      {toast && <p className="judge-toast">{toast}</p>}

      {drawingDataUrl && (
        <button type="button" className="btn btn--ghost" onClick={onToggleDrawing}>
          {showDrawing ? 'Çizimi gizle' : 'Çizimi gör'}
        </button>
      )}

      {showDrawing && drawingDataUrl && (
        <div className="result-preview result-preview--wait">
          <img src={drawingDataUrl} alt="Senin çizimin" />
        </div>
      )}
    </div>
  )
}
