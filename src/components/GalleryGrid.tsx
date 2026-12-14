import { useCallback, useEffect, useState } from 'react'
import {
  GALLERY_ARTIST_MIN_SCORE,
  GALLERY_DISASTER_MAX_SCORE,
} from '../lib/constants'
import { getSupabase, isSupabaseConfigured } from '../lib/supabase'
import type { GallerySort, PublicDrawing } from '../lib/types'

const TABS: { id: GallerySort; label: string; hint: string }[] = [
  { id: 'laughs', label: 'En Çok Gülünenler', hint: 'En çok 😂' },
  {
    id: 'disasters',
    label: 'Felaketler',
    hint: `${GALLERY_DISASTER_MAX_SCORE} puan ve altı`,
  },
  {
    id: 'artists',
    label: 'Ressamlar',
    hint: `${GALLERY_ARTIST_MIN_SCORE}+ puan`,
  },
]

const LOADING_LINES = [
  'Fotolar çekiliyor…',
  'Galerici makinesi ısınıyor…',
  'Gülünenler sıralanıyor…',
  'Yükleniyor, az sabır…',
] as const

export function GalleryGrid() {
  const [sort, setSort] = useState<GallerySort>('laughs')
  const [items, setItems] = useState<PublicDrawing[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingLine, setLoadingLine] = useState<string>(LOADING_LINES[0])
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setError('Supabase yapılandırılmadı. .env dosyasını doldur.')
      setLoading(false)
      setItems([])
      return
    }
    const supabase = getSupabase()
    if (!supabase) return

    setLoading(true)
    setItems([])
    setError(null)
    setLoadingLine(LOADING_LINES[Math.floor(Math.random() * LOADING_LINES.length)]!)

    let query = supabase.from('public_drawings').select('*').limit(24)
    if (sort === 'disasters') {
      query = query
        .lte('score', GALLERY_DISASTER_MAX_SCORE)
        .order('score', { ascending: true })
        .order('created_at', { ascending: false })
    } else if (sort === 'artists') {
      query = query
        .gte('score', GALLERY_ARTIST_MIN_SCORE)
        .order('score', { ascending: false })
        .order('created_at', { ascending: false })
    } else {
      query = query.order('laugh_count', { ascending: false })
    }

    const { data, error: qErr } = await query
    setLoading(false)
    if (qErr) {
      setError(qErr.message)
      setItems([])
      return
    }
    setItems((data ?? []) as PublicDrawing[])
  }, [sort])

  useEffect(() => {
    void load()
  }, [load])

  const laugh = async (id: string) => {
    const supabase = getSupabase()
    if (!supabase) return
    const current = items.find((i) => i.id === id)
    if (!current) return

    const next = current.laugh_count + 1
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, laugh_count: next } : i)))
    await supabase.from('public_drawings').update({ laugh_count: next }).eq('id', id)
  }

  const activeHint = TABS.find((t) => t.id === sort)?.hint

  return (
    <section className="gallery" id="gallery">
      <header className="section-head">
        <h2>Galeri</h2>
        <p>
          Sonuç ekranından “galeriye gönder” diyenler burada. En çok gülünenler, felaketler, ressamlar.
        </p>
      </header>

      <div className="tabs" role="tablist">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={sort === tab.id}
            className={`tab ${sort === tab.id ? 'is-active' : ''}`}
            onClick={() => {
              if (tab.id === sort) return
              setSort(tab.id)
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {activeHint && <p className="muted gallery-filter-hint">{activeHint}</p>}

      {loading && (
        <p className="muted gallery-loading" aria-live="polite">
          {loadingLine}
        </p>
      )}
      {error && <p className="status-msg">{error}</p>}
      {!loading && !error && items.length === 0 && (
        <p className="muted">
          Bu rafta henüz kimse yok. Solo bitince “Bu rezaleti galeriye gönder” ile ilk kaydı at.
        </p>
      )}

      {!loading && items.length > 0 && (
        <div className="gallery-grid">
          {items.map((item) => (
            <article key={item.id} className="gallery-item">
              <img src={item.image_url} alt={item.prompt_text} loading="lazy" />
              <div className="gallery-meta">
                <strong>{item.prompt_text}</strong>
                <span>
                  {item.score}/100 · Jüri: {item.ai_guess}
                </span>
                <p>{item.ai_roast}</p>
                <button type="button" className="laugh-btn" onClick={() => void laugh(item.id)}>
                  😂 {item.laugh_count}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
