# ÇizBakalım AI

10 saniyede çiz, yapay zeka tahmin etsin.

Ürün spesifikasyonu: [docs/PRD.md](docs/PRD.md) · Değişiklikler: [docs/CHANGELOG.md](docs/CHANGELOG.md)

## Geliştirme

```bash
cp .env.example .env
npm install
```

### Sadece arayüz (günlük UI işi)

```bash
npm run dev
```

→ http://localhost:5173  

Bu **normal ve önerilen** yol. Çizim, sayaç, sonuç animasyonu, story kartları çalışır. AI endpoint olmadığı için skor yedek roast olur; galeri jetonu gelmez.

### Arayüz + API (AI jüri / galeri)

```bash
npm run dev:netlify
```

→ http://localhost:8888  

`netlify-cli` lokal `devDependency`. Global `npx netlify` şart değil.

`.env` içinde en azından `GEMINI_API_KEY` ve `JWT_SECRET` olmalı. Galeri publish için Supabase değerleri de gerekir.

> Not: Eski `netlify.toml` SPA catch-all’ı 8888’de boş/eski `dist` gösterebiliyordu; düzeltilidi. Hâlâ bozuksa 5173’teki Vite’ı kapatıp yalnızca `npm run dev:netlify` çalıştır.

## Bulut kurulum (kısa)

1. Supabase: `docs/sql/001_public_drawings.sql` çalıştır, `drawings` public bucket aç.
2. Upstash Redis REST bilgilerini al.
3. Google AI Studio’dan Gemini API key al.
4. Netlify env: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `UPSTASH_*`, `GEMINI_API_KEY`, `JWT_SECRET` + Vite `VITE_SUPABASE_*`.

## Scripts

| Komut | Açıklama |
|-------|----------|
| `npm run dev` | Yalnızca Vite → :5173 |
| `npm run dev:netlify` | Vite + Functions → :8888 |
| `npm run build` | Typecheck + production build |
| `npm run typecheck` | `tsc -b` |
| `npm run lint` | ESLint |
