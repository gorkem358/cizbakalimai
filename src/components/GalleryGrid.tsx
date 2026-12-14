import { useCallback, useEffect, useState } from 'react'
import { getSupabase, isSupabaseConfigured } from '../lib/supabase'
import type { GallerySort, PublicDrawing } from '../lib/types'

const TABS: { id: GallerySort; label: string }[] = [
  { id: 'disasters', label: 'Felaketler' },
  { id: 'artists', label: 'Ressamlar' },
  { id: 'laughs', label: 'En Çok Gülünenler' },
]

export function GalleryGrid() {
  const [sort, setSort] = useState<GallerySort>('disasters')
  const [items, setItems] = useState<PublicDrawing[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setError('Supabase yapılandırılmadı. .env dosyasını doldur.')
      return
    }
    const supabase = getSupabase()
    if (!supabase) return

    setLoading(true)
    setError(null)

    let query = supabase.from('public_drawings').select('*').limit(24)
    if (sort === 'disasters') {
      query = query.order('score', { ascending: true }).order('created_at', { ascending: false })
    } else if (sort === 'artists') {
      query = query.order('score', { ascending: false }).order('created_at', { ascending: false })
    } else {
      query = query.order('laugh_count', { ascending: false })
    }

    const { data, error: qErr } = await query
    setLoading(false)
    if (qErr) {
      setError(qErr.message)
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

  return (
    <section className="gallery" id="gallery">
      <header className="section-head">
        <h2>Günün Felaketleri</h2>
        <p>
          Sonuç ekranından “galeriye gönder” diyenler burada. En düşük / en yüksek / en çok gülünenler.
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
            onClick={() => setSort(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading && <p className="muted">Yükleniyor…</p>}
      {error && <p className="status-msg">{error}</p>}
      {!loading && !error && items.length === 0 && (
        <p className="muted">
          Galeri şu an boş — lokalde de normal. Solo bitince “Bu rezaleti galeriye gönder” ile ilk kaydı at.
        </p>
      )}

      <div className="gallery-grid">
        {items.map((item) => (
          <article key={item.id} className="gallery-item">
            <img src={item.image_url} alt={item.prompt_text} loading="lazy" />
            <div className="gallery-meta">
              <strong>{item.prompt_text}</strong>
              <span>{item.score}/100 · AI: {item.ai_guess}</span>
              <p>{item.ai_roast}</p>
              <button type="button" className="laugh-btn" onClick={() => void laugh(item.id)}>
                😂 {item.laugh_count}
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
