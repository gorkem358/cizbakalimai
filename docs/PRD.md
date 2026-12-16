# ÇizBakalım AI — Ürün Gereksinimleri Dokümanı (PRD)

> **Çalışma adı:** ÇizBakalım AI  
> **Slogan:** "10 Saniyede Çiz, Yapay Zeka Tahmin Etsin"  
> **Durum:** Onaylanmış ürün spesifikasyonu  
> **Son güncelleme:** 2026-12-12

---

## 1. Ürün Özeti ve Vizyon

* **Ürün Adı:** ÇizBakalım AI
* **Temel Değer Önerisi:** Kullanıcıların kayıt veya uygulama indirme sürtünmesi yaşamadan tarayıcı üzerinden 10 saniyelik panik anında çizimler yaptığı, çok modlu (multimodal) yapay zeka hakeminin bu çizimleri acımasız/mizahi dille puanladığı ve sonuçların sosyal medyada tek tıkla viral karta dönüştüğü web oyunu.
* **Hedef Kitle:** Sosyal medya kullanıcıları, arkadaş grupları, yayıncılar (Twitch/Kick/YouTube) ve kısa mola eğlencesi arayan mobil/masaüstü internet kullanıcıları.

---

## 2. Özelliklerin Detaylı Açıklaması ve Sistem İşleyişi

### Özellik A: Hızlı Solo Modu (Tek Kişilik Kaos)

Sistemin ana giriş kapısıdır. Kullanıcı ana sayfaya girdiği an hiçbir form doldurmadan oyuna başlar.

* **Kavram Seçim Motoru:** İstemci tarafında düz yerel JSON havuzundan (`src/data/prompts.json`, 1000 benzersiz madde) rastgele bir **basit nesne/eşya/obje** hedefi çekilir (*Örn: "Çatal", "Bisiklet", "Mikroskop"*). Aynı tarayıcı oturumunda çıkan kelimeler `sessionStorage` ile tutulur; tekrar seçilmez (havuz bitince sıfırlanır). Grup odasında odaya çıkan tüm kelimeler ayrıca oda bazlı tutulur; yeni tur bu birleşik listede olmayan kelimeden seçilir. HUD’da kavram metni kısaltılmadan tam görünür.
* **Akıllı Sayaç Tetikleme:** Ekran açıldığında sayaç `10.0` saniyede bekler. Kullanıcı tuvale ilk kez dokunduğu (veya fareye tıkladığı) milisaniyede geri sayım başlar. Bu sayede kavramı okuma süresi oyuncunun çizim süresinden çalmaz.
* **Araç Seti:** Renkler (siyah, gri, beyaz, kahverengi, kırmızı, mavi, sarı, yeşil, turuncu, mor, pembe), 2 fırça kalınlığı (İnce/Kalın), **Doldur** (Paint tarzı flood-fill), Silgi ve Temizle. Geri al (`Ctrl+Z`) yok.
* **Otomatik Kilitleme ve Paketleme:** Sayaç `0.0` olduğunda Canvas dokunmaya kapanır. Çizim arka planda `512x512` piksel boyutunda, beyaz arka plan eklenmiş (şeffaf PNG yerine sıkıştırılmış JPEG) Base64 formatına dönüştürülür.

### Özellik B: Yapay Zeka Hakemliği ve Yorum Motoru

Çizimi sadece "doğru/yanlış" diye ayıran değil, kişiliği olan bir jüri mekanizmasıdır.

* **Bağımsız Tahmin ve Puanlama:** Sunucu tarafındaki fonksiyon görseli Vision API'ye gönderir. Yapay zekaya önce çizime bakıp ne gördüğünü dürüstçe söylemesi (`ai_guess`), ardından hedef kavramla kıyaslayıp `0-100` arası puan vermesi (`score`) ve en fazla 2 cümlelik **iğneleyici ama hakaretsiz** eleştiri (`roast`) yazması talimatı verilir.
* **Grup jürisi:** Önce tüm çizimler tek `evaluate-group` batch isteğinde **birlikte / hakkaniyetli** karşılaştırılır; timeout/hata olursa çizim başına `evaluate` fallback. Puan baremi + hızlı çizim süresi (`durationSec`) dikkate alınır; her çizim için tek tam sayı skor.
* **Grup skor ve yorum:** El puanları oturum boyunca toplanır; özet satırında `el / toplam` görünür. Host **Oyunu Bitir** ile genel kazananı ilan eder. Reveal’da kısa yorumlar yükselen bulutla paylaşılır; el özetinde tek birincisi varsa kazanan bulutu çıkar.
* **Dramatik Sonuç Akışı:** Kullanıcıya sonuç tek seferde gösterilmez. Önce *"Yapay Zeka Düşünüyor..."* animasyonu döner, ardından sırasıyla:
  1. *"AI bunu şuna benzetti: **Bacağı kırık örümcek**"*
  2. Puan sayacı animasyonla hedefine ulaşır (**24 / 100**)
  3. AI yorumu daktilo efektiyle ekrana düşer (*"Gözlükleri çizmeyi başarmışsın ama kedinin kendisi nükleer sızıntıdan kaçmış gibi duruyor."*).

### Özellik C: 1v1 Canlı Düello Odası

Arkadaş gruplarının birbirine meydan okumasını sağlayan çok oyunculu moddur.

* **Oda Oluşturma:** "Arkadaşına Meydan Oku" butonuna basıldığında sistem 6 haneli benzersiz bir oda kodu (`cizbakalim.app/duel/X9K2P`) üretir ve **Supabase Realtime** kanalını açar. Kullanıcı adı cihaz özelinde `localStorage` ile saklanır; sonraki girişlerde input önceden doldurulur ama onay ekranı yine gösterilir.
* **Senkronize Başlangıç:** İkinci oyuncu linke tıklayıp odaya girdiğinde her iki ekran aynı anda `3-2-1` geri sayımına girer ve aynı kavramı çizer. Host çizim süresini **10 / 15 / 20 / 30 / 60 sn** arasından seçer. Sayaç wall-clock ile biter; teslim sonrası kilitli tuval yerine “diğerleri bekleniyor” ekranı gösterilir. Host, süre + grace sonunda eksik teslimlerle jüriye geçer (donma kilidi yok).
* **Tur Sonu:** Reveal’ın son adımında Oyun Sahibi **Özet & Paylaş** yanında doğrudan **Tekrar Oyna** ile yeni tura geçebilir (paylaşım ekranına girmeden).
* **Karşılaştırmalı Hakemlik:** Süre dolduğunda çizimler önce toplu Vision isteğine gider; başarısızsa tek tek.

### Özellik D: Viral Paylaşım Kartı Üreticisi (Büyüme Motoru)

Oyunun Instagram Story, WhatsApp ve X üzerinde organik yayılmasını sağlayan mekanizmadır.

* **Offscreen Canvas Birleştirme:** Oyun bittiğinde tarayıcı arka planda `1080x1920` (9:16 Story formatı) boyutunda sanal bir tuval oluşturur.
* **Kart Yerleşimi:** Üstte oyun logosu ve hedef kavram, ortada çerçeve içinde kullanıcının çizimi, altında puan rozeti ve AI yorumu yer alır.
* **Tek Tıkla Paylaşım:** Mobil tarayıcılarda **Web Share API** (`navigator.share`) tetiklenerek doğrudan Instagram/WhatsApp paylaşım menüsü açılır; masaüstünde ise PNG olarak bilgisayara indirilir.

### Özellik E: "Günün Felaketleri" (Herkese Açık Galeri)

Kullanıcıların siteye tekrar gelmesini ve vakit geçirmesini sağlayan topluluk alanıdır.

* **Opt-in Yayınlama:** Kullanıcı sonuç ekranında *"Bu rezaleti galeriye gönder"* butonuna basarsa çizim **Supabase Storage**'a yüklenir.
* **Otomatik Moderasyon:** Galeriye gönderim isteği sırasında Vision API'nin döndürdüğü `is_safe: boolean` bayrağı kontrol edilir. Uygunsuz sembol veya küfür içeren çizimler galeriye kabul edilmez.
* **Sıralama Sekmeleri:** Galeride "Günün En Düşük Puanlıları (Felaketler)", "En Yüksek Puanlılar (Ressamlar)" ve "En Çok Gülme Emojisi Alanlar" filtreleri bulunur.

---

## 3. Teknik PRD (Gereksinimler, Veri Modeli ve API Sözleşmesi)

### 3.1. Fonksiyonel Gereksinimler

* **FR-01:** Sistem, mobil cihazlarda parmakla çizim sırasında sayfanın aşağı/yukarı kaymasını (`touch-action: none`) tamamen engellemelidir.
* **FR-02:** Boş tuval veya toplam piksel değişimi %1'in altında olan çizimler API'ye gönderilmeden istemci tarafında yakalanıp `0` puan verilmelidir.
* **FR-03:** Vision API yanıt süresi 4 saniyeyi aşarsa kullanıcıya zaman aşımı hatası yerine yedek mizahi mesaj gösterilmeli ve hak yenmemelidir.

### 3.2. Veritabanı Şeması (Supabase PostgreSQL)

```sql
CREATE TABLE public_drawings (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    prompt_text TEXT NOT NULL,           -- Çizilmesi istenen kavram
    ai_guess TEXT NOT NULL,              -- Yapay zekanın tahmini
    ai_roast TEXT NOT NULL,              -- Yapay zekanın esprili yorumu
    score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),
    image_url TEXT NOT NULL,             -- Supabase Storage public URL
    laugh_count INTEGER DEFAULT 0,       -- Galeri emoji tepki sayacı
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Galeri sıralama performansı için indeksler
CREATE INDEX idx_drawings_score_asc ON public_drawings (score ASC, created_at DESC);
CREATE INDEX idx_drawings_laughs ON public_drawings (laugh_count DESC);
```

### 3.3. Serverless API Sözleşmesi (`POST /api/evaluate`)

**İstek (Request Payload):**

```json
{
  "imageBase64": "data:image/jpeg;base64,/9j/4AAQSkZJRg...",
  "prompt": "Güneş gözlüklü kedi",
  "mode": "solo"
}
```

**Yanıt (Response Payload - 200 OK):**

```json
{
  "score": 42,
  "ai_guess": "Gözlük takmış bir patates",
  "roast": "Gözlükler gayet havalı ama kediyi çizmeyi unutup yerine geometrik bir kriz bırakmışsın.",
  "is_safe": true,
  "evaluation_token": "eyJhbGciOiJIUzI1NiIs..."
}
```

*(Not: `evaluation_token`, kullanıcının istemci tarafında puanı manipüle ederek galeriye sahte yüksek/düşük skor kaydetmesini önleyen kısa ömürlü imzalı JWT'dir.)*

### 3.4. Maliyet ve Güvenlik Koruması (Rate Limiting)

* **Upstash Redis Kuralı:** Her IP adresi için kayan pencere (Sliding Window) algoritmasıyla **dakikada en fazla 6 değerlendirme**, **saatte en fazla 40 değerlendirme** limiti uygulanır. Limit aşımında `429 Too Many Requests` dönülür.
* **Görsel Boyut Limiti:** Serverless fonksiyon girişinde `imageBase64` boyutu `150 KB` üzerinde ise istek reddedilir.

---

## 4. Teknoloji Yığını ve Klasör Mimarisi

```text
cizbakalim-ai/
├── .github/
│   └── workflows/
│       └── ci.yml                  # PR ve Push kontrolleri (Typecheck, Lint, Build)
├── netlify/
│   └── functions/
│       ├── evaluate.ts             # Vision API + Upstash Rate Limit + Token imzalama
│       └── publish-gallery.ts      # Token doğrulama + Supabase Storage & DB kaydı
├── src/
│   ├── components/
│   │   ├── DrawingCanvas.tsx       # HTML5 Canvas çizim motoru ve sayaç
│   │   ├── DuelRoom.tsx            # Supabase Realtime 1v1 oda yöneticisi
│   │   ├── ResultCardGenerator.tsx # Offscreen Canvas viral story üretici
│   │   └── GalleryGrid.tsx         # Günün Felaketleri listesi ve oylama
│   ├── data/
│   │   └── prompts.json            # Düz Türkçe kavram havuzu (1000 madde)
│   ├── lib/
│   │   ├── devicePrefs.ts          # Rumuz + oturum/oda kelime geçmişi
│   │   └── supabase.ts             # İstemci tarafı Supabase bağlantısı
│   └── App.tsx
├── netlify.toml                    # Netlify derleme ve yönlendirme konfigürasyonu
├── package.json
└── tsconfig.json
```

**Yığın özeti:**

| Katman | Teknoloji |
|--------|-----------|
| Frontend | Vite + React + TypeScript |
| Canvas | HTML5 Canvas / OffscreenCanvas |
| Backend | Netlify Functions (serverless) |
| DB / Auth / Realtime / Storage | Supabase (PostgreSQL, Realtime, Storage) |
| Rate Limiting | Upstash Redis (Sliding Window) |
| Vision AI | Google Gemini Flash (Google AI Studio) |
| Hosting / CI | Netlify + GitHub Actions |
| Token güvenliği | Kısa ömürlü imzalı JWT (`evaluation_token`) |

---

## 5. Uçtan Uca Deployment ve Yayına Alma Planı

Projenin sıfırdan canlı ortama alınması 4 aşamalı bir planla gerçekleştirilir:

### Aşama 1: Bulut Servislerinin Kurulumu (Gün 1)

1. **Supabase:** Proje oluşturulur, yukarıdaki SQL şeması çalıştırılır. `Storage` sekmesinden `drawings` adında herkese açık (Public Read) bir bucket açılır.
2. **Upstash:** Ücretsiz katmanda bir Redis veritabanı oluşturulup REST API bilgileri alınır.
3. **Google AI Studio:** Gemini Flash modeli için API anahtarı üretilir (düşük gecikme ve yüksek ücretsiz kota avantajı nedeniyle).

### Aşama 2: Yerel Geliştirme Ortamı (Gün 2-4)

1. Vite + React + TypeScript projesi oluşturulur (`npm create vite@latest`).
2. **Netlify CLI** (`npm install -g netlify-cli`) kurulur. Yerelde `netlify dev` komutu çalıştırılarak hem React ön yüzü hem de `netlify/functions/*` uç noktaları tek bir yerel port (`localhost:8888`) altında test edilir.
3. Çizim motoru, yapay zeka prompt ayarları ve mobil dokunmatik hassasiyeti test edilir.

### Aşama 3: CI/CD Hattının Bağlanması (Gün 5)

1. Kodlar GitHub deposuna gönderilir.
2. GitHub Actions (`ci.yml`) aktif edilerek her kod gönderiminde otomatik derleme ve tip kontrolü sağlanır.
3. Netlify panelinden GitHub deposu seçilir. `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `GEMINI_API_KEY` ve `JWT_SECRET` değişkenleri Netlify ortam değişkenlerine tanımlanır.

### Aşama 4: Canlıya Geçiş ve Hype Kontrolü (Gün 6)

1. `main` dalına merge atılarak ilk canlı sürüm (`production`) yayınlanır.
2. **Yük ve Kota İzleme:** İlk 24 saat boyunca Upstash panelinden istek hızları ve Google AI Studio panelinden token tüketimi izlenir.
3. **Viral Tetikleme:** Geliştiricinin kendi çizdiği en komik 3-4 sonuç kartı sosyal medyada paylaşılarak ilk organik trafik dalgası başlatılır.

---

## 6. Ortam Değişkenleri

| Değişken | Kullanım yeri | Açıklama |
|----------|---------------|----------|
| `SUPABASE_URL` | Client + Functions | Supabase proje URL |
| `SUPABASE_ANON_KEY` | Client | İstemci tarafı anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Functions only | Storage/DB yazma (asla istemciye sızdırma) |
| `UPSTASH_REDIS_REST_URL` | Functions | Rate limit Redis URL |
| `UPSTASH_REDIS_REST_TOKEN` | Functions | Rate limit Redis token |
| `GEMINI_API_KEY` | Functions | Google Gemini Vision API |
| `JWT_SECRET` | Functions | `evaluation_token` imzalama/doğrulama |

---

## 7. Başarı Metrikleri (Önerilen)

* Solo oyun tamamlama oranı (çizim → sonuç ekranı)
* Viral kart paylaşım oranı (sonuç → share/download)
* Galeri opt-in oranı
* Düello oda oluşturma → 2. oyuncu katılım oranı
* Ortalama Vision API gecikmesi (< 4 sn hedefi; FR-03 yedek yolu)
* Rate limit 429 oranı (kötüye kullanım / kota baskısı göstergesi)
