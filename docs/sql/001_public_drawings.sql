-- ÇizBakalım AI — galeri şeması (Supabase SQL Editor'de çalıştır)

CREATE TABLE IF NOT EXISTS public_drawings (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    prompt_text TEXT NOT NULL,
    ai_guess TEXT NOT NULL,
    ai_roast TEXT NOT NULL,
    score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),
    image_url TEXT NOT NULL,
    laugh_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_drawings_score_asc ON public_drawings (score ASC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_drawings_laughs ON public_drawings (laugh_count DESC);

-- Storage: Dashboard > Storage > New bucket > name: drawings > Public: ON
-- Örnek RLS (anon okuma; yazma service role ile functions üzerinden):
ALTER TABLE public_drawings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public drawings are readable by everyone"
  ON public_drawings
  FOR SELECT
  USING (true);

CREATE POLICY "Anon can increment laugh_count"
  ON public_drawings
  FOR UPDATE
  USING (true)
  WITH CHECK (true);

-- Insert/delete yalnızca service role (RLS bypass) ile publish-gallery function'dan.
