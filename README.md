# Buki — Solmayan 3B Dijital Çiçek Atölyesi

> **0 çiçek koparıldı · 0 gr ambalaj harcandı · 0 TL sunucu maliyeti**
>
> **Canlı Site:** https://enessivil.github.io/buki/

**Buki**, harici 3B grafik kütüphanesi kullanmadan tamamen saf TypeScript ve HTML5 2D Canvas üzerine kurulu prosedürel **3B nokta-çizgi (*point-line*) botanik motoru**, **hareketli orijinal 24×24 pixel-art çiçekçi karakteri**, **Liquid Glass** kapsül arayüzü, sıfır dosyalı **Web Audio sentezleyicisi** ve **GitHub Pages + Cloudflare Pages/D1 hibrit paylaşım** mimarisini birleştiren açık kaynaklı bir dijital buket deneyimidir.

---

## Öne Çıkan Özellikler

- **Prosedürel 3B Nokta-Çizgi Çiçek Motoru (`src/engine/`):**
  - 10 parametrik 3B botanik tür: **Lale, Gül, Papatya, Lavanta, Zambak, Ayçiçeği, Orkide, Şakayık** + dolgu/yeşillik olarak **Cipso** ve **Okaliptüs**.
  - 4 buket sarım stili (*Işık Tülü, Kâğıt Külah, Yıldız Tülü, Saf Demet*), ipek kurdele fiyongu + kurdele etiketi, 4 tema (*AMOLED Gece, Sıcak Kâğıt, Kuzey Mavisi, Gül Kurusu*) ve 5 parçacık atmosferi.
  - Canlı büyüme animasyonu, çok frekanslı rüzgâr fiziği, 3B döndürme, mobil adaptif FPS koruması ve yüksek çözünürlüklü **9:16 Story / 1:1 Kare PNG** hatıra kartı indirme.
- **Hareketli Pixel-Art Çiçekçi & Diyalog Durum Makinesi (`src/ui/pixelFlorist.ts`, `src/dialogue/`):**
  - 100% özgün 24×24 piksel çiçekçi karakteri: daktiloya senkronize ağız hareketi, göz kırpma, el sallama, tezgâhta salınan piksel çiçekler, kalp/parıltı parçacıkları ve **Samimi Tezgâh** ↔ **Kibar Butik** kostüm geçişi.
  - 5 tek tıkla **Hazır Çiçekçi Tarifi** ve otomatik **Çiçeklerin Dili (Floriografi)** anlam kartı.
- **Buket Üstü Işıklı Çizim, 3B Süsler & Yazı Etiketleri:**
  - Parmakla/fareyle çizilen desenler parlayan nokta-çizgi kaligrafiye dönüşür ve alıcıda çiçekler açtıktan sonra sırasıyla canlanır.
  - Sürüklenebilir 3B süsler (**Kalp, Kelebek, Yıldız, Hilal, Sonsuzluk, Nota**) ve yazı etiketleri.
- **Liquid Glass Arayüz & Cinematic Motion:**
  - İmleç takipli speküler cam yansımalı **Liquid Glass** butonlar, 3B cam ikonu küreleri, SIL OFL lisanslı renkli **Sour Gummy** başlık tipografisi ve `prefers-reduced-motion` uyumlu yaylı mikro-animasyonlar.
- **Kırılmayan Müzik Katmanı (`src/audio/`):**
  - 0 KB harici dosyalı 4 prosedürel Web Audio bestesi + algoritmik reverb + dokunmatik pentatonik tını kıvılcımları.
  - Doğrulamalı **YouTube / YouTube Music / Spotify** bağlantısı (yalnızca kullanıcının tıklamasıyla yüklenen *click-to-load* gizlilik odaklı oynatıcı).

---

## Mimari Dizin Yapısı

```text
buki/
├── src/
│   ├── engine/         # 3B projeksiyon, 10 botanik tür, fizik, çizim/süsler & PNG ihracı
│   ├── dialogue/       # JSON kural tabanlı çiçekçi durum makinesi (sokak.json, butik.json)
│   ├── audio/          # Web Audio API prosedürel sentezleyici, reverb & pentatonik tını
│   ├── storage/        # Hibrit API istemcisi & zip-bomb korumalı deflate-raw URL codec
│   ├── shared/         # İstemci & Edge Functions ortak strict şema ve doğrulama
│   ├── styles/         # Liquid Glass, renkli Sour Gummy tipografi & responsive CSS
│   └── ui/             # Hareketli piksel çiçekçi, Tezgâh, Sürpriz & Yasal/KVKK ekranları
├── functions/          # İsteğe bağlı Cloudflare Pages Functions (D1, rate-limit, OG rewriter)
├── migrations/         # Cloudflare D1 SQL şeması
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
- **Saldırı & Şişme Korumaları:** Sıfır `innerHTML`, sıkı CSP (`index.html` + `public/_headers`), 32 KB zip-bomb tavanlı sıkıştırma çözücü, same-origin doğrulaması, honeypot tuzağı, hashli IP hız limiti ve 24 saatlik otomatik D1 kayıt temizliği.
- **Telif Temizliği:** Tüm görsel/botanik/piksel/ses üretimleri %100 özgün koddur; yazı tipleri SIL Open Font License (OFL 1.1) kapsamındadır.

## Lisans

[MIT](LICENSE)
