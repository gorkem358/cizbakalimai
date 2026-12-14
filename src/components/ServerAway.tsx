interface ServerAwayProps {
  message: string
  onRetry?: () => void
  onHome?: () => void
}

export function ServerAway({ message, onRetry, onHome }: ServerAwayProps) {
  return (
    <section className="server-away" aria-live="polite">
      <p className="server-away__badge">Jüri meşgul</p>
      <h2 className="server-away__title">{message}</h2>
      <p className="muted">Sahte puan yok — gerçek cevap gelince devam.</p>
      <div className="server-away__actions">
        {onRetry && (
          <button type="button" className="btn btn--primary" onClick={onRetry}>
            Tekrar Dene
          </button>
        )}
        {onHome && (
          <button type="button" className="btn btn--ghost" onClick={onHome}>
            Ana sayfa
          </button>
        )}
      </div>
    </section>
  )
}
