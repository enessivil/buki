# Legal Notice, Privacy (KVKK / GDPR) & Copyright — Buki

> **Disclaimer:** This document outlines Buki's technical privacy-by-design architecture and open-source licensing terms. It is provided for transparency and open-source compliance and does not constitute formal legal advice.

## 1. Gizlilik ve KVKK Aydınlatması (6698 Sayılı Kanun & GDPR)

- **Çerez ve Takipçi Yoktur:** Buki reklam çerezi, analitik takip kodu, kullanıcı hesabı veya üçüncü taraf izleme SDK'sı barındırmaz.
- **Statik Paylaşım Modu (`#b=...`, GitHub Pages):** Buket verileri, notlar, çizimler ve süsler hiçbir sunucuya gönderilmez. İçerik yalnızca kullanıcının tarayıcısında işlenir ve paylaştığı bağlantının URL hash parçasında saklanır. Taslak kaydı yalnızca kullanıcının cihazındaki `localStorage` alanında tutulur ve uygulama içindeki **Yasal & Gizlilik → Yerel Verileri Temizle** düğmesiyle tek tıkla silinebilir.
- **İsteğe Bağlı Sunucu Modu (Cloudflare Pages + D1):** Kötüye kullanım/bot engelleme için yalnızca günlük tuzlanmış SHA-256 IP özeti kullanılır; ham IP adresi saklanmaz ve 24 saatten eski hız limiti kayıtları otomatik olarak silinir.

## 2. Kullanım Koşulları ve Kullanıcı İçeriği Sorumluluğu (5651 / UGC)

- Buki ticari amaç gütmeyen, ücretsiz ve [MIT Lisansı](LICENSE) altında **"olduğu gibi (AS IS)"** sunulan açık kaynaklı bir yazılımdır.
- Gönderici tarafından girilen not, isim, çizim ve harici bağlantılar tamamen kullanıcı sorumluluğundadır. Yürürlükteki mevzuata (TCK, 5651 sayılı Kanun, FSEK vb.), kişilik haklarına veya telif haklarına aykırı içerik oluşturulamaz ve paylaşılamaz.

## 3. Telif Hakları, Açık Kaynak Lisansları ve Üçüncü Taraf Markalar

- **Özgün İçerik:** Buki içindeki tüm 3B nokta-çizgi botanik algoritmaları, hareketli 24×24 piksel çiçekçi karakteri, Web Audio prosedürel ses motoru, SVG ikonları ve arayüz kodu sıfırdan yazılmış özgün eserlerdir.
- **Yazı Tipleri (SIL Open Font License 1.1):**
  - `Sour Gummy`, `Plus Jakarta Sans` ve `Caveat` yazı tipleri açık kaynaklı SIL OFL 1.1 lisansı ile Google Fonts üzerinden kullanılır.
- **Üçüncü Taraf Markalar ve Bağlantılar:**
  - YouTube™, Spotify™, WhatsApp™, GitHub® ve Cloudflare® ilgili şirketlerin tescilli markalarıdır. Buki bu kurumlarla bağlantılı değildir.
  - Buki hiçbir üçüncü taraf ses/video içeriğini indirmez, kopyalamaz veya yeniden dağıtmaz. İsteğe bağlı YouTube/Spotify oynatıcıları yalnızca alıcının açık tıklamasıyla (**click-to-load**) ilgili platformun resmi gömülü oynatıcısı (`youtube-nocookie.com` / `open.spotify.com`) üzerinden yüklenir.

## 4. Hak İhlali ve İçerik Kaldırma (Notice & Takedown)

Telif hakkı, marka veya kişilik hakkı ihlali bildirimleri için depo üzerindeki **Security / Issues** kanalı aracılığıyla bildirimde bulunabilirsiniz; geçerli talepler ivedilikle değerlendirilir.
