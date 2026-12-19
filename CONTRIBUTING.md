# Contributing to Buki

Katkıların için teşekkürler! Buki açık kaynaklı, sıfır bağımlılıklı bir TypeScript + HTML5 Canvas projesidir.

## Geliştirme Akışı

1. Depoyu forkla ve yeni bir dal oluştur (`git checkout -b feat/yeni-cicek`).
2. Bağımlılıkları yükle ve yerel sunucuyu başlat:
   ```bash
   npm install
   npm run dev
   ```
3. Pull Request açmadan önce tüm doğrulama adımlarının geçtiğinden emin ol:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

## Kod & Güvenlik İlkeleri

- Kullanıcı girdileri için asla `innerHTML` kullanma; `src/ui/dom.ts` yardımcılarını (`el`, `textContent`) kullan.
- Telifli görsel, ses veya ticari font ekleme; yalnızca özgün prosedürel kod veya açık lisanslı (MIT / OFL) kaynaklar kabul edilir.
- Hiçbir API anahtarı, `.dev.vars` dosyası veya hesap kimliğini repoya ekleme.
