# Buki — Solmayan 3B Dijital Çiçek Atölyesi

> **0 çiçek koparıldı · 0 gr ambalaj harcandı · 0 TL sunucu maliyeti**
>
> **Canlı Demo:** https://enessivil.github.io/buki/

**Buki**, harici 3B grafik kütüphanesi kullanmadan tamamen saf TypeScript ve HTML5 2D Canvas üzerine kurulu prosedürel **3B nokta-çizgi (*point-line*) & kadife yaprak botanik motoru**, **hareketli orijinal 24×24 pixel-art çiçekçi karakteri**, **Liquid Glass Dynamic Island** arayüzü, sıfır dosyalı **Web Audio sentezleyicisi** ve **GitHub Pages + Cloudflare Pages/D1 hibrit paylaşım** mimarisini birleştiren açık kaynaklı bir dijital buket deneyimidir.

---

## Öne Çıkan Özellikler

- **Prosedürel 3B Botanik Motoru (`src/engine/`):**
  - 10 parametrik 3B tür: **Lale, Gül, Papatya, Lavanta, Zambak, Ayçiçeği, Orkide, Şakayık** + dolgu/yeşillik olarak **Cipso** ve **Okaliptüs**.
  - 128 kovada derinlik sıralı (*depth-sorted*) kadife taç yapraklar + nokta-çizgi doku, 4 buket sarım stili (*Işık Tülü, Kâğıt Külah, Yıldız Tülü, Saf Demet*), ipek kurdeleye bağlı **düzenlenebilir kart notu**, paralaks tepkili 4 sera arka plan teması (*Gece Serası, Sıcak Kâğıt, Kuzey Mavisi, Gül Kurusu*) ve 5 parçacık atmosferi.
  - Canlı büyüme animasyonu, çok frekanslı rüzgâr fiziği, 3B döndürme & iki parmakla yakınlaştırma (*pinch-to-zoom*), mobil adaptif FPS koruması.
- **Canlı Video & Hatıra Kartı İhracı:**
  - Tarayıcı içinde 0 sunucu maliyetiyle **9:16 canlı Story Videosu** (`MediaRecorder` + `captureStream`) ve yüksek çözünürlüklü **9:16 Story / 1:1 Kare PNG** hatıra kartı indirme.
- **10 Saniyelik Buket Sihirbazı, Tarifler & Pixel-Art Çiçekçi (`src/shared/wizard.ts`, `src/dialogue/`, `src/ui/pixelFlorist.ts`):**
  - Alıcı, neden ve atmosfere göre çiçeklerin diline uygun buket + not + müzik kuran **Buket Sihirbazı**, 5 hazır tarif ve göndericiye özel **Çiçeklerin Dili (Floriografi)** rehberi.
  - %100 özgün 24×24 piksel **Usta Çiçekçi**: daktiloya senkronize ağız hareketi, göz kırpma, el sallama, tezgâhta salınan piksel çiçekler ve kalp/parıltı parçacıkları.
- **Sürpriz Zarfı, Kilitler, Dilek Yağmuru & Karşılık Döngüsü (`src/ui/surpriseView.ts`):**
  - Özelleştirilebilir balmumu mühür, isteğe bağlı **Geri Sayım (Zaman Kapsülü)** veya **Gizli Soru** sürpriz kilidi, **Su Ver** sayacı, **Dilek Tut** yıldız/yaprak yağmuru ve alıcının tek tıkla cevap buketi hazırlayabildiği **Karşılık Gönder** akışı.
- **Buket Üstü Işıklı Çizim, 3B Süsler & Yazı Etiketleri:**
  - Parmakla/fareyle çizilen desenler parlayan nokta-çizgi kaligrafiye dönüşür ve alıcıda çiçekler açtıktan sonra sırasıyla canlanır.
  - Sürüklenebilir 3B süsler (**Kalp, Kelebek, Yıldız, Hilal, Sonsuzluk, Nota**) ve yazı etiketleri.
- **Kırılmayan Müzik Katmanı (`src/audio/`):**
  - 0 KB harici dosyalı 4 prosedürel Web Audio bestesi + algoritmik reverb + dokunmatik pentatonik tını kıvılcımları ve arp glissando.
  - Doğrulamalı **YouTube / YouTube Music / Spotify** bağlantısı (yalnızca alıcının tıklamasıyla yüklenen *click-to-load* gizlilik odaklı oynatıcı).
- **PWA & Zengin Link Önizlemesi:**
  - Network-first Service Worker (`public/sw.js`), Web App Manifest ve WhatsApp/Telegram/LinkedIn uyumlu PNG Open Graph kartı.

---

## Mimari Dizin Yapısı

```text
buki/
├── src/
│   ├── engine/         # 3B projeksiyon, 10 botanik tür, paralaks sera, fizik, PNG & 9:16 video ihracı
│   ├── dialogue/       # JSON kural tabanlı çiçekçi durum makinesi (sokak.json)
│   ├── audio/          # Web Audio API prosedürel sentezleyici, reverb & pentatonik tını
│   ├── storage/        # Hibrit API istemcisi & zip-bomb korumalı deflate-raw URL codec
│   ├── shared/         # İstemci & Edge Functions ortak strict şema, doğrulama & buket sihirbazı
│   ├── styles/         # Liquid Glass Dynamic Island, Sour Gummy tipografi & responsive CSS
│   └── ui/             # Hareketli piksel çiçekçi, Tezgâh, Sürpriz & Yasal/KVKK ekranları
├── functions/          # İsteğe bağlı Cloudflare Pages Functions (D1, rate-limit, OG HTMLRewriter)
├── migrations/         # Cloudflare D1 SQL şeması
├── public/             # PWA manifest, Service Worker, OG/icon görselleri & güvenlik başlıkları
├── tests/              # Vitest birim testleri
├── SECURITY.md         # Güvenlik mimarisi ve açık bildirim politikası
├── LEGAL.md            # KVKK, 5651, telif hakları ve üçüncü taraf marka açıklamaları
└── CONTRIBUTING.md     # Katkı rehberi
```

---

## Yerel Geliştirme

```bash
npm install
npm run dev
```

Doğrulama komutları:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

---

## Güvenlik ve Yasal Uyumluluk

- **Sıfır Takip / KVKK Dostu:** Reklam çerezi, kullanıcı hesabı veya analitik takipçi yoktur; statik paylaşım modunda veriler yalnızca tarayıcıda işlenir. Ayrıntılar: [LEGAL.md](LEGAL.md) ve [SECURITY.md](SECURITY.md).
- **Saldırı & Şişme Korumaları:** Sıfır `innerHTML`, sıkı CSP (`index.html` + `public/_headers`), 32 KB zip-bomb tavanlı sıkıştırma çözücü, akış byte sınırı korumalı API, same-origin doğrulaması, honeypot tuzağı, günlük tuzlu SHA-256 IP hız limiti ve 24 saatlik otomatik D1 kayıt temizliği.
- **Telif Temizliği:** Tüm görsel/botanik/piksel/ses üretimleri %100 özgün koddur; yazı tipleri SIL Open Font License (OFL 1.1) kapsamındadır.

## Lisans

[MIT](LICENSE)
