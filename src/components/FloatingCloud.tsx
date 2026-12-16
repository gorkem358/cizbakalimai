import { useEffect, useState, type ReactNode } from 'react'

export type CloudTone = 'comment' | 'win' | 'game'

interface FloatingCloudProps {
  id: string
  text: string
  subtitle?: string
  tone?: CloudTone
  /** ms sonra DOM’dan kalkar */
  lifetimeMs?: number
  onDone?: (id: string) => void
}

export function FloatingCloud({
  id,
  text,
  subtitle,
  tone = 'comment',
  lifetimeMs = 4200,
  onDone,
}: FloatingCloudProps) {
  const [phase, setPhase] = useState<'in' | 'out'>('in')

  useEffect(() => {
    const outAt = window.setTimeout(() => setPhase('out'), Math.max(lifetimeMs - 700, 800))
    const doneAt = window.setTimeout(() => onDone?.(id), lifetimeMs)
    return () => {
      window.clearTimeout(outAt)
      window.clearTimeout(doneAt)
    }
  }, [id, lifetimeMs, onDone])

  return (
    <div
      className={`float-cloud float-cloud--${tone} float-cloud--${phase}`}
      role="status"
      aria-live="polite"
    >
      <p className="float-cloud__text">{text}</p>
      {subtitle ? <p className="float-cloud__sub">{subtitle}</p> : null}
    </div>
  )
}

interface FloatingCloudLayerProps {
  children: ReactNode
}

export function FloatingCloudLayer({ children }: FloatingCloudLayerProps) {
  return <div className="float-cloud-layer">{children}</div>
}
