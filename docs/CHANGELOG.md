# Changelog — ÇizBakalım AI

Bu dosya ürün/talep geçmişini tutar. Her kayıt: tarih, talep özeti, etkilenen dokümanlar ve durum.

Format: Keep a Changelog benzeri; semantik sürümler uygulama kodu başladığında uygulanır.

---

## [Unreleased]

### Talepler

#### 2026-12-16 — Grup paylaşım kartı: dengeli grid (2-2, 3-2…)

* 4 kişide 3-1 yerine 2-2; genel kural `ceil(n/2)` / `floor(n/2)`, kısa satır ortalanır.
* **Durum:** Yapıldı

#### 2026-12-16 — Fix: grup toplam puan çift sayımı

* Jüri sonrası totals hem merge hem payload ile iki kez ekleniyordu (örn. 70 → 140). Artık host toplamı tek kaynak.
* **Durum:** Yapıldı

#### 2026-12-16 — Export: kenara bağlı zemin flood-fill kırpma

* Renkli arka planda kalan beyaz kenar/benekler çizim sanılıp kutuyu şişiriyordu.
* Artık kenardan flood-fill: beyaz + kenara değen renkli dolgu zemin; sadece içteki çizim kırpılır.
* **Durum:** Yapıldı

#### 2026-12-16 — Jüri prompt: barem + hızlı çizim süresi + tek skor

* Geliştirilmiş jüri prompt’u (rubrik, ai_guess körleme, görsel sıra kilidi, markdown yasağı).
* `durationSec` ile süreye göre adil puan; `score` tek tam sayı (aralık değil).
* Denge: hak edene 100; kötüyü 30–40’a şişirme; ne cimri ne bonkör.
* **Durum:** Yapıldı

#### 2026-12-16 — Renkler, doldur, yorum bulutu, toplam puan, adil jüri

* Kahverengi / beyaz / gri (+siyah) swatch; Paint tarzı **Doldur** (flood-fill).
* Reveal: Yorum yap → popup → yükselen bulut (kullanıcı adı altta); ekranı kaplamaz.
* El puanları birikir (`el / toplam`); Oyunu Bitir → genel kazanan; el özetinde tek birincisi varsa Kazandı/Sapladı/Döktürdü bulutu.
* Grup jüri prompt’u karşılaştırmalı hakkaniyet kurallarıyla güçlendirildi.
* **Durum:** Yapıldı

#### 2026-12-16 — Grup çizim süreleri: 10–15–20–30–60 sn

* Ön tanımlı süre seçenekleri 10 / 15 / 20 / 30 / 60 saniye.
* **Durum:** Yapıldı

#### 2026-12-16 — Kullanıcı adı: input her zaman görünsün

* Hafızadaki isim input’u atlatmasın; yalnızca önceden dolu gelsin. Onay (Katıl) sonrası oda session’ında kalsın.
* **Durum:** Yapıldı

#### 2026-12-16 — Teslim donması, batch jüri önceliği, iğneleyici ton

* **Donma:** Süre bitince kilitli tuvalde kalma; teslim sonrası bekleme UI; wall-clock sayaç; export tek tarama; host grace ile eksik teslimlerde ilerleme.
* **Batch:** >4’te tek teke düşme kaldırıldı — her grupta önce toplu evaluate-group, fail olursa tek tek.
* **Ton:** Jüri prompt’u daha iğneleyici (hakaret yok).
* Not: 5eae30f (kelime/rumuz) AI isteklerine dokunmamıştı; batch/timeout e4a392b’deydi.
* **Durum:** Yapıldı

#### 2026-12-15 — Grup reveal: roast daktilo efekti

* Solo’daki gibi grup reveal’da jüri yorumu karakter karakter yazılıyor.
* **Durum:** Yapıldı

#### 2026-12-15 — Label: Rumuz → Kullanıcı Adı

* Grup lobby / oda girişinde label ve ilgili kopya “Kullanıcı Adı” oldu.
* **Durum:** Yapıldı

#### 2026-12-15 — Kelime tekrarı, rumuz, yeni havuz, tekrar oyna

* Session bazlı çıkan kelimeler cihazda tutulur; solo’da tekrar seçilmez.
* Grup odasında odaya çıkan kelimeler toplanır; yeni tur bu listede + oturum geçmişinde olmayan kelimeden seçilir.
* Rumuz `localStorage` ile cihaz özelinde saklanır.
* Kelime listesi yeni düz JSON ile değiştirildi (1000 madde → `src/data/prompts.json`); HUD’da kavram tam görünür.
* Grup reveal sonunda Özet & Paylaş yanında doğrudan Tekrar Oyna.
* **Durum:** Yapıldı
* **Etkilenen:** `src/lib/prompts.ts`, `src/lib/devicePrefs.ts`, `src/data/prompts.json`, `SoloGame`, `DuelRoom`, `App.css`, `docs/PRD.md`

#### 2026-12-14 — Jüri: flash-lite + batch→tek tek fallback

* Model: `gemini-flash-lite-latest` (ilk stabil).
* Grup: ≤4 çizimde önce tek batch; fail/timeout veya >4 → çizim başına retry (eski yol).
* Netlify `GEMINI_MODEL` varsa lite yap veya sil.
* **Durum:** Yapıldı — push/deploy bekleniyor

#### 2026-12-14 — Tuval/HUD, grup reveal+paylaşım, X, stil, galeri metni

* Tuval daha geniş; Baloo/Sniglet + renkli arka plan
* X → `x.com/intent/post`; JWT tırnak strip; galeri jeton mesajı netleşti
* Grup: senkron reveal + oklar + grup kartı paylaşımı
* Lobby rumuz|kod yan yana; galeri boş state açıklaması

#### 2026-12-13 — Sonuç UI glitch + layout + deploy planı

* Skor/yorum bir kez gelip sıfırdan başlama glitch’i düzeltildi (step re-run)
* Metin: “Jüri senin çizimini yorumluyor”
* Layout: sol puan/yorum/çizim, sağ paylaşım kartı; responsive
* `docs/DEPLOY.md` + Netlify deploy todo’ları

#### 2026-12-13 — Gemini model/timeout düzeltmesi

* **Sorun:** `judge_unavailable` / “öğle yemeği” — `gemini-2.0-flash` 404 + 4sn timeout yetersiz.
* **Fix:** model `gemini-flash-latest`; function timeout 20s; client abort ~22s.
* **Durum:** Tamamlandı

#### 2026-12-13 — Muzip API hatası + grup odası (max 5) + setup

* **Talep:** Başarısız istekte sahte skor yok, muzip mesaj; düello link kopyala+paylaş; 1v1 yerine max 5’li grup (rumuz, liste, host başlat, sıralı reveal); bağlanacak ürünler todo/setup.
* **Yapılanlar:**
  * Client `EvaluateOutcome` + `ServerAway`; server Gemini fail → 503 (sahte 200 yok)
  * Grup odası: rumuz, roster, host start, submission + sıralı reveal + özet
  * Invite link tıklayınca kopyala + Paylaş butonu
  * `docs/SETUP.md` (Gemini → JWT → Supabase → Upstash)
* **Durum:** Tamamlandı

#### 2026-12-13 — netlify dev 8888 patlaması

* **Talep:** `npx netlify-cli dev` 8888’de proje bozuk; `npm run dev` çalışıyor — normal mi?
* **Yanıt:** `npm run dev` (5173) UI için normal. 8888, SPA redirect + CLI eksikliği yüzünden bozuluyordu.
* **Yapılanlar:**
  * `netlify-cli` lokal devDependency; `npm run dev:netlify`
  * `framework = "vite"`, SPA catch-all toml’dan çıkarıldı (`public/_redirects` prod için)
  * Gemini `fetch failed` artık 500 yerine yedek JSON (+ token mümkünse)
* **Durum:** Tamamlandı

#### 2026-12-13 — Sosyal paylaşım kartları + galeri jetonu açıklaması

* **Talep:** Paylaş butonu mobil mi / doğrudan sosyal kartlar mı? Galeriye kaydederken sürekli jeton yok mesajı normal mi?
* **Yapılanlar:**
  * Sonuçta story kart önizlemesi + Instagram / WhatsApp / X / Kartı İndir (+ cihaz paylaşımı)
  * Galeri jetonu mesajı: Vite-only veya API/JWT eksikliği için açık yönlendirme
* **Not:** Jeton ancak başarılı `/api/evaluate` + `JWT_SECRET` ile gelir; `npm run dev` (5173) yedek sonuçta jeton olmaz — normal.
* **Durum:** Tamamlandı

#### 2026-12-13 — Karikatür landing + rota ayrımı

* **Talep:** Site karikatüristik olsun (font/renk/tasarım). Ana sayfada yalnızca Hemen Çiz, Arkadaşına Meydan Oku, Felaketler; çizim ana sayfada olmasın.
* **Yapılanlar:**
  * Ana sayfa yalnızca 3 CTA; solo `/play`, galeri `/gallery`, düello `/duel`
  * Fredoka + Nunito, kalın kontur, offset gölge, sarı/coral/mavi cartoon palet
* **Durum:** Tamamlandı
* **Etkilenen:** `src/App.tsx`, `src/App.css`, `src/index.css`, `index.html`, `public/favicon.svg`

#### 2026-12-13 — Basit nesne prompt havuzu (1000+)

* **Talep:** Tahmin hedefleri daha basit olsun (nesne/eşya/obje); en az 1000 farklı madde. Lokal playtest nasıl yapılır.
* **Yapılanlar:**
  * `src/data/prompts.json` yeniden üretildi: **1100** benzersiz Türkçe nesne
  * Zorluk anahtarları: `easy` / `medium` / `hard` (Kolay / Orta / Zor) — absürt kavramlar kaldırıldı
  * `src/lib/prompts.ts` etiketleri güncellendi
* **Durum:** Tamamlandı
* **Lokal playtest:** `npm run dev` → http://localhost:5173 (UI); API için `npx netlify dev` → http://localhost:8888 + `.env` (`GEMINI_API_KEY`)

#### 2026-12-12 — Uygulama geliştirme (MVP)

* **Talep:** PRD’ye göre projenin geliştirilmesi.
* **Yapılanlar:**
  * Vite + React + TypeScript iskeleti, Netlify yönlendirme/CI
  * Solo çizim motoru (akıllı sayaç, 4 renk, FR-01/02)
  * `POST /api/evaluate` + `POST /api/publish-gallery` (Gemini, Upstash, JWT)
  * Dramatik sonuç akışı + viral story kartı (Web Share / indirme)
  * Galeri grid (Supabase) + 1v1 düello odası (Realtime)
  * `docs/sql/001_public_drawings.sql`, `.env.example`, README
* **Durum:** Kod tamamlandı; bulut env (Supabase/Upstash/Gemini/Netlify) kullanıcı tarafında bağlanmalı.
* **Etkilenen:** `src/**`, `netlify/functions/**`, `docs/sql/**`, `.github/workflows/ci.yml`

#### 2026-12-12 — İlk PRD ve proje dokümantasyon iskeleti

* **Talep:** "10 Saniyede Çiz, Yapay Zeka Tahmin Etsin" (ÇizBakalım AI) kapsamlı ürün gereksinimleri, sistem mimarisi, özellik tanımları ve uçtan uca deployment planının PRD olarak kabul edilmesi; `docs/` altına MD olarak saklanması.
* **Talep:** Changelog oluşturulması; bundan sonraki taleplerin burada tutulması.
* **Talep:** `.cursorrules` içeriğinin Laravel yığınından çıkarılarak projedeki teknolojilerin (Vite, React, TypeScript, Netlify Functions, Supabase, Upstash, Gemini) best practice'lerine göre yeniden yazılması.
* **Kapsam (PRD'den):**
  * Özellik A — Hızlı Solo Modu (kavram motoru, akıllı sayaç, kısıtlı araç seti, JPEG paketleme)
  * Özellik B — AI Hakemliği (guess / score / roast + dramatik sonuç akışı)
  * Özellik C — 1v1 Canlı Düello (Supabase Realtime, senkron başlangıç, karşılaştırmalı hakemlik)
  * Özellik D — Viral Paylaşım Kartı (1080×1920 OffscreenCanvas, Web Share API)
  * Özellik E — Günün Felaketleri galerisi (opt-in, `is_safe` moderasyon, sıralama sekmeleri)
  * FR-01 / FR-02 / FR-03 fonksiyonel gereksinimler
  * `public_drawings` şeması + `POST /api/evaluate` sözleşmesi
  * Upstash sliding window rate limit + 150 KB görsel limiti
  * 4 aşamalı deployment planı
* **Etkilenen dosyalar:**
  * `docs/PRD.md` — oluşturuldu
  * `docs/CHANGELOG.md` — oluşturuldu
  * `.cursorrules` — React/Vite/Netlify/Supabase yığınına göre yeniden yazıldı
* **Durum:** Tamamlandı (dokümantasyon + kurallar). Uygulama kodu henüz başlamadı.

---

## Sürüm geçmişi

Uygulama ilk yayınlandığında buraya `## [0.1.0] - YYYY-MM-DD` altında Added / Changed / Fixed bölümleri eklenecek.
