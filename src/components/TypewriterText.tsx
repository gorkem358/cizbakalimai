import { useEffect, useState } from 'react'

interface TypewriterTextProps {
  text: string
  className?: string
  /** Karakter başına ms (solo roast ile aynı varsayılan). */
  charMs?: number
}

export function TypewriterText({ text, className, charMs = 16 }: TypewriterTextProps) {
  const [typed, setTyped] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    let i = 0
    let cancelled = false
    setTyped('')
    setDone(false)

    const id = window.setInterval(() => {
      if (cancelled) return
      i += 1
      setTyped(text.slice(0, i))
      if (i >= text.length) {
        window.clearInterval(id)
        setDone(true)
      }
    }, charMs)

    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [text, charMs])

  return (
    <p className={className} aria-live="polite">
      {typed}
      {!done && <span className="caret" />}
    </p>
  )
}
