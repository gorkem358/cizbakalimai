# Canlıya alma — Netlify (ücretsiz)

## Önkoşullar
- Lokal `.env` dolu ve `npm run dev:netlify` ile çalışıyor
- GitHub hesabı
- Netlify hesabı (https://app.netlify.com)

## Adımlar

### 1) GitHub’a gönder
```bash
cd /Users/gorkemsimsek/projects/drawwithme
git init   # henüz yoksa
git add .
git commit -m "feat: cizbakalim ai mvp yayina hazir"
# GitHub’da boş repo oluştur, sonra:
git remote add origin git@github.com:KULLANICI/drawwithme.git
git push -u origin main
```
`.env` commit edilmez (`.gitignore`).

### 2) Netlify site bağla
1. https://app.netlify.com → **Add new site** → **Import an existing project**
2. GitHub → `drawwithme` reposunu seç
3. Build ayarları:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
   - **Functions directory:** `netlify/functions` (netlify.toml zaten tanımlı)
4. Deploy

### 3) Environment variables
Site → **Site configuration** → **Environment variables** → Add:

| Key | Not |
|-----|-----|
| `GEMINI_API_KEY` | AI Studio |
| `JWT_SECRET` | uzun random |
| `SUPABASE_URL` | `https://xxx.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | secret |
| `VITE_SUPABASE_URL` | aynı URL |
| `VITE_SUPABASE_ANON_KEY` | anon |
| `UPSTASH_REDIS_REST_URL` | Upstash REST |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash token |

`VITE_*` değişkenleri **build** sırasında gömülür → ekledikten sonra **Trigger deploy / Clear cache and deploy site**.

### 4) Smoke test (canlı URL)
- Ana sayfa 3 buton
- Solo çiz → jüri skor
- Story kart paylaş / indir
- Galeriye gönder (Supabase)
- Grup odası (Realtime)

### 5) (Opsiyonel) özel domain
Netlify → Domain management → Add custom domain.
