# Buki — Solmayan 3B Dijital Çiçek Atölyesi

> **0 çiçek koparıldı · 0 gr ambalaj harcandı · 0 TL sunucu maliyeti**
>
> **Canlı Demo:** https://enessivil.github.io/buki/

**Buki**, harici ağır 3B kütüphane kullanmadan tamamen saf TypeScript ve HTML5 2D Canvas üzerine kurulu prosedürel **3B nokta-çizgi (*point-line*) botanik motoru**, diyalog tabanlı **Türkçe çiçekçi simülasyonu**, sıfır dosyalı **Web Audio sentezleyicisi** ve **Cloudflare Pages + D1 + Stateless URL-Hash hibrit paylaşım** mimarisini birleştiren açık kaynaklı bir dijital buket deneyimidir.

---

## Öne Çıkan Özellikler

- **Prosedürel 3B Nokta-Çizgi Çiçek Motoru (`src/engine/`):**
  - 10 farklı parametrik 3B tür: **Lale, Gül, Papatya, Lavanta, Zambak, Ayçiçeği, Orkide, Şakayık** + dolgu/yeşillik olarak **Cipso** ve **Okaliptüs**.
  - 4 buket sarım stili (*Işık Tülü, Kâğıt Külah, Yıldız Tülü, Saf Demet*), ipek kurdele fiyongu ve kurdele üstü özel etiket.
  - 4 görsel tema (*AMOLED Gece, Sıcak Kâğıt, Kuzey Mavisi, Gül Kurusu*) ve 5 parçacık atmosferi.
  - Canlı büyüme animasyonu, çok frekanslı rüzgâr fiziği, 3B yörünge döndürme ve mobil uyumlu adaptif FPS koruması.
- **Buket Üstü Işıklı Çizim, 3B Süsler & Yazı Etiketleri:**
  - Parmakla veya fareyle buket üzerine çizilen şekiller parlayan nokta-çizgi kaligrafiye dönüşür, Ramer-Douglas-Peucker ile sıkıştırılır ve alıcı ekranında çiçekler açtıktan sonra canlı olarak çizilir.
  - Sürüklenebilir 3B süsler (**Kalp, Kanat Çırpan Kelebek, Yıldız, Hilal, Sonsuzluk, Nota**) ve buket üstü yazı etiketleri.
- **Diyalog Durum Makinesi (`src/dialogue/`):**
  - JSON tabanlı, öncelikli ve bekleme süreli çiçekçi karakter motoru; tek tıkla **"Samimi Tezgâh"** ↔ **"Kibar Butik"** ton geçişi.
  - Tek tıkla uygulanabilen 5 **Hazır Çiçekçi Tarifi** ve seçilen çiçeklerden otomatik üretilen **Çiçeklerin Dili (Floriografi)** kartı.
- **Kırılmayan Müzik Katmanı (`src/audio/`):**
  - **1. Katman (Dahili — 0 KB):** Web Audio API ile bellekte üretilen 4 felt-piano/ambient bestesi + algoritmik reverb + dokunmatik pentatonik tını kıvılcımları.
  - **2. Katman (Opsiyonel):** Doğrulamalı **YouTube / YouTube Music / Spotify** parça bağlantısı ve alıcı ekranında Web Audio ile koordineli gömülü oynatıcı.
- **Mühürlü Sürpriz Açılışı & 9:16 Story PNG Dışa Aktarma:**
  - Kişisel balmumu mühür (*Kalp, Çiçek, Yıldız, Hilal* veya *2 harfli monogram*) ile dramatik açılış.
  - Tek tıkla yüksek çözünürlüklü **1080×1920 (9:16 Story)** veya **1080×1080 (Kare)** hatıra kartı indirme.
- **Hibrit 0 TL Mimari (`functions/`, `migrations/`, `src/storage/`):**
  - **Birincil:** Cloudflare Pages + Cloudflare D1 kısa link (`/b/:id`), canlı kurtarılan çiçek sayacı ve WhatsApp/Instagram botları için `HTMLRewriter` dinamik Open Graph sürpriz önizlemesi.
  - **Otomatik Yedek:** Veritabanı olmadan yerel geliştirme veya statik barındırmada `CompressionStream('deflate-raw')` ile sıkıştırılmış `/#b=...` paylaşım linki.

---

## Mimari Dizin Yapısı

```text
buki/
├── src/
│   ├── engine/         # Sıfır bağımlılıklı 3B projeksiyon, 10 botanik tür, fizik & PNG ihracı
│   ├── dialogue/       # JSON kural tabanlı çiçekçi durum makinesi (sokak.json, butik.json)
│   ├── audio/          # Web Audio API prosedürel sentezleyici, reverb & pentatonik tını
│   ├── storage/        # Hibrit D1 istemcisi & deflate-raw URL-hash codec
│   ├── shared/         # İstemci ve Edge Functions arası ortak strict tipler & doğrulama
│   └── ui/             # Tezgâh & Sürpriz ekranları (sıfır innerHTML, yalnızca textContent)
├── functions/          # Cloudflare Pages Functions (/api/bouquet, /api/stats, /b/[id] OG)
├── migrations/         # Cloudflare D1 SQL şeması (bouquets, global_stats, rate_limits)
├── tests/              # Vitest birim testleri
└── .github/workflows/  # CI: typecheck, lint, test, build
```

---

## Yerel Geliştirme

```bash
# Bağımlılıkları yükle
npm install

# Vite geliştirme sunucusunu başlat (stateless #b= linkleri anında çalışır)
npm run dev

# Tip kontrolü, lint, birim testler ve üretim derlemesi
npm run typecheck
npm run lint
npm test
npm run build
```

---

## 0 TL Cloudflare Pages + D1 Kurulumu

1. Cloudflare hesabında yeni bir D1 veritabanı oluştur:
   ```bash
   npx wrangler d1 create buki-db
   ```
2. Çıkan `database_id` değerini `wrangler.jsonc` dosyasına yaz.
3. D1 şemasını uygula:
   ```bash
   npm run cf:migrate:local   # Yerel test için
   npm run cf:migrate:remote  # Üretim veritabanı için
   ```
4. Yerelde tam stack (Pages Functions + D1 + dinamik OG) test et:
   ```bash
   npm run build
   npm run cf:dev
   ```
5. GitHub deposunu **Cloudflare Pages**'e bağla (`Build command: npm run build`, `Output directory: dist`) ve Settings → Functions → D1 database bindings altından `DB` bağlamını `buki-db` olarak seç.
   - *(Opsiyonel)* Spam koruması için `TURNSTILE_SECRET_KEY` ve `IP_HASH_SALT` ortam değişkenlerini Cloudflare Pages Secrets olarak ekleyebilirsin.

---

## Güvenlik ve Gizlilik

- Kullanıcı girdileri istemcide asla `innerHTML` ile basılmaz; tüm metinler `textContent` ile render edilir.
- Edge OG etiketleri sıkı HTML kaçışından geçirilir; CSP başlıkları (`public/_headers`) yalnızca `youtube-nocookie.com` ve `open.spotify.com` oynatıcı çerçevelerine izin verir.
- Rate limiting mekanizması ham IP adresi saklamaz; günlük tuzlanmış SHA-256 özeti kullanır.

## Lisans

[MIT](LICENSE)
