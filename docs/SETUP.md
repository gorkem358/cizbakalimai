# Kurulum — hangi ürün, hangi key, nereye?

AI motoru: **Google Gemini** (Flash).

Tüm secret’lar proje kökündeki `.env` dosyasına yazılır (`.env.example` kopyala).

```bash
cp .env.example .env
```

Sonra `npm run dev:netlify` → http://localhost:8888

---

## 1) Gemini (zorunlu — AI jüri)

1. https://aistudio.google.com/apikey adresine gir
2. **Create API key** → key’i kopyala
3. `.env` içine yapıştır:

```env
GEMINI_API_KEY=AIza... SeninKey
```

Sadece Netlify Functions kullanır (`VITE_` öneki **koyma**).

---

## 2) JWT secret (zorunlu — galeri jetonu)

Terminalde üret:

```bash
openssl rand -hex 32
```

`.env`:

```env
JWT_SECRET=ürettiğin_uzun_string
```

---

## 3) Supabase (galeri + grup odası Realtime)

1. https://supabase.com → New project
2. **SQL Editor** → `docs/sql/001_public_drawings.sql` içeriğini çalıştır
3. **Storage** → New bucket → ad: `drawings` → **Public** aç
4. **Project Settings → API**:
   - Project URL → hem `VITE_SUPABASE_URL` hem `SUPABASE_URL`
   - `anon` `public` key → `VITE_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (**asla VITE_ yapma**)

```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...
```

---

## 4) Upstash Redis (rate limit — önerilir)

1. https://console.upstash.com → Redis → Create
2. **REST API** sekmesinden URL + TOKEN

```env
UPSTASH_REDIS_REST_URL=https://xxxx.upstash.io
UPSTASH_REDIS_REST_TOKEN=AXxx...
```

Yoksa lokalde rate limit atlanır (fail-open); production’da koy.

---

## 5) Çalıştır ve test et

```bash
npm run dev:netlify
```

- UI + API: http://localhost:8888  
- Solo çiz → gerçek Gemini skor  
- Smoke: `./scripts/test-evaluate.sh`

Sadece UI: `npm run dev` → :5173 (AI yok; muzip “öğle yemeği” mesajı normal).

---

## Netlify Production env (canlıya alınca)

Aynı değişkenleri Netlify → Site settings → Environment variables’a ekle:

`GEMINI_API_KEY`, `JWT_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `UPSTASH_*`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
