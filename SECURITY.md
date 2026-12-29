# Security Policy / Güvenlik Politikası

## Supported Versions / Desteklenen Sürümler

| Version | Supported |
| ------- | --------- |
| `main`  | ✅        |

## Security Architecture Highlights

Buki is engineered with defense-in-depth across both static (GitHub Pages) and edge (Cloudflare Pages + D1) deployments:

- **XSS Prevention:** Zero `innerHTML` usage for user-controlled input; all text renders strictly via `textContent`. Edge Open Graph tags are auto-escaped via Cloudflare `HTMLRewriter`.
- **Strict Content Security Policy (CSP):** Enforced both in `index.html` (`<meta http-equiv="Content-Security-Policy">`) and `public/_headers`.
- **Decompression Bomb Protection:** Stateless `#b=z1...` URL tokens enforce strict encoded length (`<= 12,000` chars) and streaming decompressed byte ceilings (`<= 32 KB`) before JSON parsing.
- **Allowlisted External Media:** Only verified YouTube (`youtube.com`, `youtu.be`, `music.youtube.com`) and Spotify track URLs are accepted; embedded players load strictly on click-to-load consent (`youtube-nocookie.com`).
- **Edge Anti-Bot & Anti-Bloat:** Same-origin validation, honeypot trap, optional Cloudflare Turnstile verification, per-endpoint hourly rate limits (daily-salted SHA-256 IP hashes — raw IPs are never stored), and automatic 24h rate-limit table pruning.

## Reporting a Vulnerability / Güvenlik Açığı Bildirimi

Please **do not** open a public issue for security vulnerabilities.
Instead, use GitHub's **Private Vulnerability Reporting** tab under **Security → Advisories → Report a vulnerability** on this repository.

Bir güvenlik açığı fark ederseniz lütfen herkese açık Issue açmak yerine depo üzerindeki **Security → Report a vulnerability** kanalından özel bildirim gönderin.
